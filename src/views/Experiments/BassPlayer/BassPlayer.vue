<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import * as THREE from 'three'
import { getModel } from '@webgamekit/threejs'
import type { LoadProgress } from '@webgamekit/threejs'
import { createTimelineManager } from '@webgamekit/animation'
import { loadDefaultStrudelPlayback } from '@webgamekit/strudel-editor'
import { STRUDEL_SONGS } from '@webgamekit/strudel-editor/helpers'
import type { StrudelPlayback } from '@webgamekit/strudel-editor'
import {
  createReactiveConfig,
  registerViewConfig,
  unregisterViewConfig,
  updateViewSchema
} from '@/stores/viewConfig'
import { useSceneViewStore } from '@/stores/sceneView'
import LoadingOverlay from '@/components/LoadingOverlay.vue'
import { drumPieceOfSound, readDrumHits } from './drumHits'
import { createDrummerRig } from './drummerRig'
import { createRestTime } from './restTime'
import { accentWeights, readAudioAccent, readSoundingNotes } from './fretboard'
import { buildStageLamps } from './stageLamps'
import { buildStringedInstrument } from './stringedInstrument'
import { createStringPlayerRig } from './stringPlayerRig'
import type { StringPlayerRig } from './stringPlayerRig'
import { loadCharacter } from './loadCharacter'
import type { BandMember, BandSong } from './types'
import {
  AUTOPLAY_BY_DEFAULT,
  AUTOPLAY_QUERY,
  BAND_MEMBERS,
  BAND_MEMBER_LABELS,
  BAND_QUERY,
  BAND_SONGS,
  BASS_SPEC,
  BUILT_IN_CHARACTER,
  CHARACTER_FILE_TYPE,
  CHARACTER_MODEL_PATH,
  CHARACTER_SCALE,
  DEFAULT_SONG_ID,
  DRUMMER_POSITION,
  GUITAR_BODY_COLORS,
  GUITAR_SPEC,
  NOD_STYLES,
  REPO_CHARACTERS,
  SETUP_CONFIG,
  SONG_QUERY,
  STAGE_FADE,
  STRING_PLAYER_LINEUPS,
  VIEW_TARGET,
  WAITING_SIGNAL_PREFERENCE
} from './config'

const canvas = ref<HTMLCanvasElement | null>(null)
const route = useRoute()
const router = useRouter()
const store = useSceneViewStore()
const stageLamps = buildStageLamps()

const loadingVisible = ref(true)
const loadingStage = ref('Loading…')
const loadingDetail = ref<string | undefined>(undefined)
const handleProgress = (progress: LoadProgress): void => {
  loadingVisible.value = !progress.done
  loadingStage.value = progress.stage
  loadingDetail.value = progress.detail
}

const playableSongs = BAND_SONGS.flatMap((bandSong) => {
  const song = STRUDEL_SONGS.find((candidate) => candidate.id === bandSong.id)
  return song ? [{ ...bandSong, label: song.label, code: song.code }] : []
})

const GUITAR_PART: Partial<Record<BandMember, number>> = { guitar1: 0, guitar2: 1 }

/**
 * The sounds a member plays in a song; none when the song has no part for them.
 * @param song - The song
 * @param member - The band member
 * @returns The sounds of that member's part
 */
const soundsOf = (song: BandSong, member: BandMember): readonly string[] => {
  if (member === 'bass') return [song.bassSound]
  if (member === 'drums') return []
  return song.guitarSounds[GUITAR_PART[member] ?? 0] ?? []
}

/**
 * The members a song has a part for: a guitarist per guitar part, the bassist, the drummer
 * when it has drums.
 * @param song - The song
 * @returns The members it can put on stage, in the controls' order
 */
const membersOf = (song: BandSong): BandMember[] =>
  BAND_MEMBERS.filter((member) =>
    member === 'drums' ? song.hasDrums : soundsOf(song, member).length > 0
  )

const queriedSong = route.query[SONG_QUERY]
const initialSongId = playableSongs.some(({ id }) => id === queriedSong)
  ? String(queriedSong)
  : DEFAULT_SONG_ID
const shouldAutoplay =
  route.query[AUTOPLAY_QUERY] === undefined
    ? AUTOPLAY_BY_DEFAULT
    : route.query[AUTOPLAY_QUERY] === 'true'

const queriedBand = route.query[BAND_QUERY]
const initialBand = typeof queriedBand === 'string' ? queriedBand.split(',') : [...BAND_MEMBERS]
const reactiveConfig = createReactiveConfig({
  song: initialSongId,
  guitar1: initialBand.includes('guitar1'),
  bass: initialBand.includes('bass'),
  guitar2: initialBand.includes('guitar2'),
  drums: initialBand.includes('drums'),
  character: BUILT_IN_CHARACTER,
  characterFile: '',
  /** Every file of a picked folder, object URL by name. */
  characterFolder: {} as Record<string, string>
})
let seenFile = ''
let seenFolder = ''

/** Written by Strudel's drawer every frame and read by the animation loop, so kept out of Vue. */
let activeHaps: unknown[] = []
let isPlaying = false
/** From asking for a song until its first sounds arrive, the character holds its waiting pose. */
let isLoadingSong = false
let playback: StrudelPlayback | null = null
let playbackLoading: Promise<StrudelPlayback> | null = null

const currentSong = () =>
  playableSongs.find((song) => song.id === reactiveConfig.value.song) ?? playableSongs[0]

/**
 * Whether a member is on stage: picked in the controls, and given a part by the song.
 * @param member - The band member
 * @returns True when they play
 */
const isOnStage = (member: BandMember): boolean => {
  const song = currentSong()
  return Boolean(song && reactiveConfig.value[member] && membersOf(song).includes(member))
}

/**
 * The one player who signals to wait while the song loads: the first on stage in the order of
 * preference.
 * @returns The member, or nothing when no string player is on stage
 */
const signalingMember = (): BandMember | undefined => WAITING_SIGNAL_PREFERENCE.find(isOnStage)

/**
 * The controls: the song, a checkbox for every member the song has a part for, play and stop.
 * @param song - The song chosen
 * @returns The schema the config panel draws
 */
const buildSchema = (song: BandSong | undefined) => ({
  song: {
    label: 'Song',
    component: 'ButtonSelector',
    options: playableSongs.map(({ id, label }) => ({ value: id, label }))
  },
  ...Object.fromEntries(
    (song ? membersOf(song) : []).map((member) => [
      member,
      { label: BAND_MEMBER_LABELS[member], boolean: true }
    ])
  ),
  play: { label: 'Play', callback: 'play' },
  stop: { label: 'Stop', callback: 'stop' },
  character: {
    label: 'Bass character',
    options: [
      { value: BUILT_IN_CHARACTER, label: 'Built-in' },
      ...REPO_CHARACTERS,
      ...loadedCharacters
    ],
    sectionStart: true
  },
  characterFile: { label: 'Load VRM, GLB or FBX', file: CHARACTER_FILE_TYPE },
  characterFolder: { label: 'Load FBX folder', file: '', folder: true }
})

/**
 * Loads Strudel once. The promise is what is kept, not its result, so a second Play pressed while
 * the first is still loading waits for the same engine instead of starting another beside it.
 * @returns The one playback handle
 */
const loadPlayback = (): Promise<StrudelPlayback> => {
  playbackLoading ??= loadDefaultStrudelPlayback({
    onEvaluated: () => undefined,
    onFrame: (haps) => {
      activeHaps = haps
      if (haps.length > 0) isLoadingSong = false
    },
    onStopped: () => {
      activeHaps = []
    },
    getDrawContext: () => null
  })
    .then((loaded) => {
      playback = loaded
      return loaded
    })
    .catch((error: unknown) => {
      // A failed load is tried again on the next Play rather than kept failing.
      playbackLoading = null
      throw error
    })
  return playbackLoading
}

const play = async (): Promise<void> => {
  const song = currentSong()
  if (!song) return
  isLoadingSong = true
  const strudel = await loadPlayback()
  const result = await strudel.evaluateCode(song.code)
  isPlaying = result.success
  if (!result.success) isLoadingSong = false
}

const stop = async (): Promise<void> => {
  isPlaying = false
  isLoadingSong = false
  activeHaps = []
  await playback?.stopPlayback()
}

/**
 * A phone only lets a page start sound inside a tap. Autoplay asks for the song before any tap,
 * so while it is still waiting the first tap anywhere asks again, inside that tap, which lets
 * Strudel unlock the audio there. A tap that lands before Strudel has even loaded is not wasted
 * either: loading starts inside it.
 */
const TAP_EVENTS = ['pointerup', 'touchend', 'click', 'keydown'] as const

const stopWaitingForTap = (): void =>
  TAP_EVENTS.forEach((eventName) => window.removeEventListener(eventName, playOnTap, true))

function playOnTap(): void {
  stopWaitingForTap()
  if (!isPlaying || isLoadingSong) void play()
}

type Bassist = { character: THREE.Object3D; strings: StringPlayerRig }

/** Every character that can hold the bass, by the Character control's value; one is shown. */
const bassists = new Map<string, Bassist>()
const loadedCharacters: { value: string; label: string }[] = []
let addCharacter: ((url: string, textures: Record<string, string>) => Promise<void>) | null = null
/** The bassist on stage: the chosen one, once it has loaded. */
let shownCharacter = BUILT_IN_CHARACTER
/** Characters on their way, so a second pick of one waits for the first. */
const arriving = new Map<string, Promise<void>>()

const showCharacter = (): void => {
  const { character } = reactiveConfig.value
  if (bassists.has(character)) shownCharacter = character
}

/**
 * Brings a chosen character on stage, loading it the first time, while the one before plays on.
 * @param url - The model's address, or a picked file's object URL
 * @param textures - The object URL of each texture picked with it, by file name
 */
const showPickedCharacter = async (
  url: string,
  textures: Record<string, string> = {}
): Promise<void> => {
  if (!addCharacter) return
  reactiveConfig.value.character = url
  if (!bassists.has(url)) {
    const arrival = arriving.get(url) ?? addCharacter(url, textures)
    arriving.set(url, arrival)
    await arrival.finally(() => arriving.delete(url))
  }
  showCharacter()
}

const pickCharacter = (url: string, textures: Record<string, string> = {}): void => {
  void showPickedCharacter(url, textures).catch((error: unknown) => {
    reactiveConfig.value.character = shownCharacter
    window.alert(error instanceof Error ? error.message : 'The character could not be loaded')
  })
}

/** Loads whatever the character controls now ask for. */
const followCharacterControls = (): void => {
  const { character, characterFile, characterFolder } = reactiveConfig.value
  showCharacter()
  if (REPO_CHARACTERS.some(({ value }) => value === character) && !bassists.has(character)) {
    pickCharacter(character)
  }
  // An FBX folder may hold the same character as a VRM too: the FBX is what the folder is for.
  const folderNames = Object.keys(characterFolder)
  const folderModel =
    folderNames.find((name) => /\.fbx$/i.test(name)) ??
    folderNames.find((name) => /\.(glb|vrm)$/i.test(name))
  const folderUrl = folderModel ? characterFolder[folderModel] : ''
  if (characterFile && characterFile !== seenFile) pickCharacter(characterFile)
  if (folderUrl && folderUrl !== seenFolder) pickCharacter(folderUrl, characterFolder)
  seenFile = characterFile
  seenFolder = folderUrl
}

let shownSongId = initialSongId

/**
 * A new song takes over at once when one is already playing and offers its own band; the link
 * keeps the song and who is on stage.
 */
const handleConfigChange = (): void => {
  followCharacterControls()
  const songId = String(reactiveConfig.value.song)
  void router.replace({
    query: {
      ...route.query,
      [SONG_QUERY]: songId,
      [BAND_QUERY]: BAND_MEMBERS.filter((member) => reactiveConfig.value[member]).join(',')
    }
  })
  if (songId === shownSongId) return
  shownSongId = songId
  updateViewSchema(route.name as string, buildSchema(currentSong()))
  if (isPlaying) void play()
}

onMounted(async () => {
  if (!canvas.value) return
  // Listening from the start, so a tap while the scene is still loading starts the sound too.
  if (shouldAutoplay)
    TAP_EVENTS.forEach((eventName) => window.addEventListener(eventName, playOnTap, true))
  registerViewConfig(
    route.name as string,
    reactiveConfig,
    buildSchema(currentSong()),
    handleConfigChange,
    { play: () => void play(), stop: () => void stop() }
  )

  const setupConfig = {
    ...SETUP_CONFIG,
    orbit: { target: new THREE.Vector3(...VIEW_TARGET) }
  }

  await store.init(canvas.value, setupConfig, {
    viewPanels: { showConfig: true },
    onProgress: handleProgress,
    defineSetup: async ({ scene, world, getDelta, animate }) => {
      scene.fog = new THREE.Fog(STAGE_FADE.color, STAGE_FADE.near, STAGE_FADE.far)
      scene.add(stageLamps.group)
      const loadBandModel = (member: BandMember) =>
        getModel(scene, world, CHARACTER_MODEL_PATH, {
          name: `${member}-player`,
          position: member === 'drums' ? DRUMMER_POSITION : STRING_PLAYER_LINEUPS[2][0],
          scale: [CHARACTER_SCALE, CHARACTER_SCALE, CHARACTER_SCALE],
          type: 'fixed',
          hasGravity: false,
          castShadow: true,
          material: 'MeshLambertMaterial',
          onProgress: handleProgress
        })
      // One at a time: the model is cached after the first load, and each clone is cheap.
      const characters = await BAND_MEMBERS.reduce<
        Promise<{ member: BandMember; character: Awaited<ReturnType<typeof loadBandModel>> }[]>
      >(
        async (loaded, member) => [
          ...(await loaded),
          { member, character: await loadBandModel(member) }
        ],
        Promise.resolve([])
      )
      // Read before a rig poses any hand: what a loaded skeleton is turned to match. Taken from
      // where the character stands, so a loaded one is measured as if both stood at the middle.
      const builtInBassist = characters.find(({ member }) => member === 'bass')!.character
      builtInBassist.updateMatrixWorld(true)
      const restBones = new Map(
        builtInBassist.getObjectsByProperty('isBone', true).map((bone) => [
          bone.name,
          {
            position: bone.getWorldPosition(new THREE.Vector3()).sub(builtInBassist.position),
            orientation: bone.getWorldQuaternion(new THREE.Quaternion())
          }
        ])
      )
      const createBassRig = (model: THREE.Object3D) =>
        createStringPlayerRig(
          model,
          buildStringedInstrument(BASS_SPEC, BASS_SPEC.colors.body),
          BASS_SPEC,
          NOD_STYLES.bass
        )
      const players = characters.map(({ member, character }, turn) => {
        const restTime = createRestTime(turn)
        if (member === 'drums') {
          const drummer = createDrummerRig(character, NOD_STYLES.drums)
          return {
            member,
            character,
            extras: [drummer.kit.group],
            drummer,
            strings: null,
            restTime
          }
        }
        const strings =
          member === 'bass'
            ? createBassRig(character)
            : createStringPlayerRig(
                character,
                buildStringedInstrument(GUITAR_SPEC, GUITAR_BODY_COLORS[member]),
                GUITAR_SPEC,
                NOD_STYLES[member]
              )
        return { member, character, extras: [], drummer: null, strings, restTime }
      })
      players.forEach(({ member, character, strings }) => {
        if (member === 'bass' && strings) {
          bassists.set(BUILT_IN_CHARACTER, { character, strings })
        }
      })
      addCharacter = async (url, textures) => {
        const loaded = await loadCharacter(url, textures, restBones)
        const { model, title = `Character ${loadedCharacters.length + 1}` } = loaded
        scene.add(model)
        model.visible = false
        bassists.set(url, { character: model, strings: createBassRig(model) })
        if (REPO_CHARACTERS.some(({ value }) => value === url)) return
        loadedCharacters.push({ value: url, label: title })
        updateViewSchema(route.name as string, buildSchema(currentSong()))
      }
      const timelineManager = createTimelineManager()
      // Each player nods to their own mix: their part, then the kick, then the rest.
      const accentsCountedUntil = new Map<BandMember, number>()
      let drumsCountedUntil = 0
      timelineManager.addAction({
        name: 'Play the band',
        category: 'animation',
        action: () => {
          const song = currentSong()
          const cycle = isPlaying && playback ? playback.readPosition().cycle : 0
          const haps = isPlaying ? activeHaps : []
          const drums = readDrumHits(haps, Math.min(drumsCountedUntil, cycle), cycle)
          drumsCountedUntil = drums.countedUntil
          const delta = getDelta()
          const signaler = signalingMember()
          stageLamps.update(delta)
          const standing = BAND_MEMBERS.filter((member) => member !== 'drums' && isOnStage(member))
          const lineup = STRING_PLAYER_LINEUPS[standing.length - 1]
          bassists.forEach(({ character }, id) => {
            if (id !== shownCharacter) character.visible = false
          })
          players.forEach((player) => {
            const { member, extras, drummer, restTime } = player
            const { character, strings } =
              (member === 'bass' && bassists.get(shownCharacter)) || player
            const onStage = isOnStage(member)
            character.visible = onStage
            extras.forEach((extra) => (extra.visible = onStage))
            if (!onStage || !song) return
            if (member !== 'drums') character.position.set(...lineup[standing.indexOf(member)])
            const ownSounds = soundsOf(song, member)
            const { accent, countedUntil } = readAudioAccent(
              haps,
              Math.min(accentsCountedUntil.get(member) ?? 0, cycle),
              cycle,
              accentWeights(NOD_STYLES[member], (sound) =>
                member === 'drums' ? drumPieceOfSound(sound) !== null : ownSounds.includes(sound)
              )
            )
            accentsCountedUntil.set(member, countedUntil)
            const notes = strings ? readSoundingNotes(haps, cycle, ownSounds) : []
            const rest = restTime(
              strings ? notes.length > 0 : drums.hits.length > 0,
              isPlaying && !isLoadingSong,
              cycle,
              delta
            )
            drummer?.update(drums.hits, accent, delta, rest)
            strings?.update(notes, {
              accent,
              delta,
              isWaiting: isLoadingSong && member === signaler,
              isSlap: Boolean(song.isSlap),
              rest
            })
          })
        }
      })
      animate({ timeline: timelineManager })
    }
  })
  // A browser that has not seen the visitor interact keeps the audio suspended until a tap.
  if (shouldAutoplay) void play()
  store.setLightTransitionEnabled(false)
})

onUnmounted(() => {
  stopWaitingForTap()
  void stop()
  store.cleanup()
  stageLamps.dispose()
  loadedCharacters.forEach(({ value }) => URL.revokeObjectURL(value))
  unregisterViewConfig(route.name as string)
})
</script>

<template>
  <canvas ref="canvas"></canvas>
  <LoadingOverlay :visible="loadingVisible" :stage="loadingStage" :detail="loadingDetail" />
</template>
