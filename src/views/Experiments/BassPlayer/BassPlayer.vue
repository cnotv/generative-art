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
import type { ControlOption } from '@/stores/viewConfig'
import { useSceneViewStore } from '@/stores/sceneView'
import LoadingOverlay from '@/components/LoadingOverlay.vue'
import { drumPieceOfSound, readDrumHits } from './drumHits'
import { createDrummerRig } from './drummerRig'
import type { DrummerRig } from './drummerRig'
import { createRestTime } from './restTime'
import { accentWeights, readAudioAccent, readSoundingNotes } from './fretboard'
import { buildStageLamps } from './stageLamps'
import { buildStringedInstrument } from './stringedInstrument'
import { createStringPlayerRig } from './stringPlayerRig'
import type { StringPlayerRig } from './stringPlayerRig'
import { loadCharacter } from './loadCharacter'
import { createBandCast } from './bandCast'
import { createTransport } from './transport'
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
  DEFAULT_CHARACTERS,
  MINIPLAYER_BUTTONS,
  PAUSE_BUTTON,
  PLAY_BUTTON,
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
  guitar1Character: DEFAULT_CHARACTERS.guitar1,
  bassCharacter: DEFAULT_CHARACTERS.bass,
  guitar2Character: DEFAULT_CHARACTERS.guitar2,
  drumsCharacter: DEFAULT_CHARACTERS.drums,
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

const loadedCharacters: ControlOption[] = []

/**
 * The controls: the song and its player, then for every member the song has a part for a checkbox
 * and what they wear.
 * @param song - The song chosen
 * @returns The schema the config panel draws
 */
const buildSchema = (song: BandSong | undefined) => {
  const characters = [
    { value: BUILT_IN_CHARACTER, label: 'Built-in' },
    ...REPO_CHARACTERS,
    ...loadedCharacters
  ]
  return {
    song: { label: 'Song', options: playableSongs.map(({ id, label }) => ({ value: id, label })) },
    miniplayer: {
      buttons: MINIPLAYER_BUTTONS.map((button) =>
        button === PLAY_BUTTON && isPlaying ? PAUSE_BUTTON : button
      )
    },
    ...Object.fromEntries(
      (song ? membersOf(song) : []).map((member, turn) => [
        `${member}Character`,
        {
          label: BAND_MEMBER_LABELS[member],
          toggle: member,
          options: characters,
          sectionStart: turn === 0
        }
      ])
    ),
    characterFile: {
      label: 'Load VRM, GLB or FBX',
      file: CHARACTER_FILE_TYPE,
      icon: 'upload' as const,
      sectionStart: true
    },
    characterFolder: { label: 'Load FBX folder', file: '', folder: true, icon: 'folder' as const }
  }
}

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

const transport = createTransport({
  load: loadPlayback,
  code: () => currentSong()?.code,
  onChange: (state) => {
    isPlaying = state === 'playing'
    isLoadingSong = state === 'loading' || (state === 'playing' && isLoadingSong)
    if (!isPlaying) activeHaps = []
    updateViewSchema(route.name as string, buildSchema(currentSong()))
  }
})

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
  if (!isPlaying || isLoadingSong) void transport.start()
}

type Player = {
  character: THREE.Object3D
  extras: THREE.Object3D[]
  drummer: DrummerRig | null
  strings: StringPlayerRig | null
}

/** The object URL of each texture picked along with a model, by the model's own URL. */
const pickedTextures = new Map<string, Record<string, string>>()
/** Set once the scene can take a loaded model. */
let buildLoadedPlayer: ((member: BandMember, url: string) => Promise<Player>) | null = null

const cast = createBandCast<Player>({
  load: (member, url) =>
    buildLoadedPlayer
      ? buildLoadedPlayer(member, url)
      : Promise.reject(new Error('The stage is not ready yet')),
  onError: (member, stillWorn, error) => {
    reactiveConfig.value[`${member}Character`] = stillWorn ?? BUILT_IN_CHARACTER
    window.alert(error instanceof Error ? error.message : 'The character could not be loaded')
  }
})

/**
 * Dresses every member as their dropdown says.
 * @returns Settled once they all wear it, or have kept what they had
 */
const dressBand = (): Promise<void[]> =>
  Promise.all(
    BAND_MEMBERS.map((member) => cast.wear(member, reactiveConfig.value[`${member}Character`]))
  )

/** Loads whatever the character controls now ask for; a picked model goes to the bassist. */
const followCharacterControls = (): void => {
  const { characterFile, characterFolder } = reactiveConfig.value
  // An FBX folder may hold the same character as a VRM too: the FBX is what the folder is for.
  const folderNames = Object.keys(characterFolder)
  const folderModel =
    folderNames.find((name) => /\.fbx$/i.test(name)) ??
    folderNames.find((name) => /\.(glb|vrm)$/i.test(name))
  const folderUrl = folderModel ? characterFolder[folderModel] : ''
  if (characterFile && characterFile !== seenFile) {
    reactiveConfig.value.bassCharacter = characterFile
  }
  if (folderUrl && folderUrl !== seenFolder) {
    pickedTextures.set(folderUrl, characterFolder)
    reactiveConfig.value.bassCharacter = folderUrl
  }
  seenFile = characterFile
  seenFolder = folderUrl
  if (buildLoadedPlayer) void dressBand()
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
  void transport.changeSong()
}

/**
 * Moves along the song list, round from either end.
 * @param step - 1 for the next song, -1 for the one before
 */
const skipSong = (step: number): void => {
  const turn = playableSongs.findIndex(({ id }) => id === reactiveConfig.value.song)
  const song = playableSongs[(turn + step + playableSongs.length) % playableSongs.length]
  if (!song) return
  reactiveConfig.value.song = song.id
  handleConfigChange()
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
    {
      play: () => void transport.toggle(),
      stop: () => void transport.stop(),
      previous: () => skipSong(-1),
      next: () => skipSong(1)
    }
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
      /**
       * Rigs a character already on the stage as one of the band.
       * @param member - Who they play
       * @param character - The character, at its place
       * @returns The player
       */
      const rigPlayer = (member: BandMember, character: THREE.Object3D): Player => {
        if (member === 'drums') {
          const drummer = createDrummerRig(character, NOD_STYLES.drums)
          return { character, extras: [drummer.kit.group], drummer, strings: null }
        }
        const spec = member === 'bass' ? BASS_SPEC : GUITAR_SPEC
        const instrument = buildStringedInstrument(
          spec,
          member === 'bass' ? spec.colors.body : GUITAR_BODY_COLORS[member]
        )
        const strings = createStringPlayerRig(character, instrument, spec, NOD_STYLES[member])
        return { character, extras: [], drummer: null, strings }
      }
      characters.forEach(({ member, character }) =>
        cast.add(member, BUILT_IN_CHARACTER, rigPlayer(member, character))
      )
      buildLoadedPlayer = async (member, url) => {
        const loaded = await loadCharacter(url, pickedTextures.get(url) ?? {}, restBones)
        const { model, title = `Character ${loadedCharacters.length + 1}`, credit } = loaded
        if (![...REPO_CHARACTERS, ...loadedCharacters].some(({ value }) => value === url)) {
          loadedCharacters.push({ value: url, label: title, credit })
          updateViewSchema(route.name as string, buildSchema(currentSong()))
        }
        model.position.set(...(member === 'drums' ? DRUMMER_POSITION : STRING_PLAYER_LINEUPS[2][0]))
        scene.add(model)
        const player = rigPlayer(member, model)
        model.visible = false
        player.extras.forEach((extra) => (extra.visible = false))
        return player
      }
      await dressBand()
      const restTimes = new Map(BAND_MEMBERS.map((member, turn) => [member, createRestTime(turn)]))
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
          BAND_MEMBERS.forEach((member) => {
            const player = cast.shown(member)
            const restTime = restTimes.get(member)
            if (!player || !restTime) return
            const { character, extras, drummer, strings } = player
            const onStage = isOnStage(member)
            cast.all(member).forEach((other) => {
              const isShown = onStage && other === player
              other.character.visible = isShown
              other.extras.forEach((extra) => (extra.visible = isShown))
            })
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
  if (shouldAutoplay) void transport.start()
  store.setLightTransitionEnabled(false)
})

onUnmounted(() => {
  stopWaitingForTap()
  void transport.stop()
  store.cleanup()
  stageLamps.dispose()
  loadedCharacters.forEach(({ value }) => URL.revokeObjectURL(value))
  pickedTextures.forEach((textures) => Object.values(textures).forEach(URL.revokeObjectURL))
  unregisterViewConfig(route.name as string)
})
</script>

<template>
  <canvas ref="canvas"></canvas>
  <LoadingOverlay :visible="loadingVisible" :stage="loadingStage" :detail="loadingDetail" />
</template>
