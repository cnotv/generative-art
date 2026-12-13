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
import { buildBassModel } from './bassModel'
import { createBassPlayerRig } from './bassPlayerRig'
import type { BassPlayerRig } from './bassPlayerRig'
import { loadCharacter } from './loadCharacter'
import { readAudioAccent, readSoundingBassNotes } from './fretboard'
import { buildStageLamps } from './stageLamps'
import {
  AUTOPLAY_BY_DEFAULT,
  AUTOPLAY_QUERY,
  BASS_SONGS,
  BUILT_IN_CHARACTER,
  CHARACTER_FILE_TYPE,
  CHARACTER_MODEL_PATH,
  CHARACTER_SCALE,
  DEFAULT_SONG_ID,
  REPO_CHARACTERS,
  SETUP_CONFIG,
  SONG_QUERY,
  STAGE_FADE,
  VIEW_TARGET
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

const playableSongs = BASS_SONGS.flatMap((bassSong) => {
  const song = STRUDEL_SONGS.find((candidate) => candidate.id === bassSong.id)
  return song ? [{ ...bassSong, label: song.label, code: song.code }] : []
})

const queriedSong = route.query[SONG_QUERY]
const initialSongId = playableSongs.some(({ id }) => id === queriedSong)
  ? String(queriedSong)
  : DEFAULT_SONG_ID
const shouldAutoplay =
  route.query[AUTOPLAY_QUERY] === undefined
    ? AUTOPLAY_BY_DEFAULT
    : route.query[AUTOPLAY_QUERY] === 'true'

const reactiveConfig = createReactiveConfig({
  song: initialSongId,
  character: BUILT_IN_CHARACTER,
  characterFile: '',
  /** Every file of a picked folder, object URL by name. */
  characterFolder: {} as Record<string, string>
})
let chosenSong = initialSongId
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

type Player = { model: THREE.Object3D; rig: BassPlayerRig }

/** Every character standing on stage, by the Character control's value; only one is shown. */
const players = new Map<string, Player>()
const loadedCharacters: { value: string; label: string }[] = []
let addCharacter: ((url: string, textures: Record<string, string>) => Promise<void>) | null = null

const readSchema = () => ({
  song: {
    label: 'Song',
    component: 'ButtonSelector',
    options: playableSongs.map(({ id, label }) => ({ value: id, label }))
  },
  play: { label: 'Play', callback: 'play' },
  stop: { label: 'Stop', callback: 'stop' },
  character: {
    label: 'Character',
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

/** The character on stage: the chosen one, once it has loaded. */
let shownCharacter = BUILT_IN_CHARACTER
/** Characters on their way, so a second pick of one waits for the first. */
const arriving = new Map<string, Promise<void>>()

const showCharacter = (): void => {
  const { character } = reactiveConfig.value
  if (players.has(character)) shownCharacter = character
  players.forEach(({ model }, id) => {
    model.visible = id === shownCharacter
  })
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
  if (!players.has(url)) {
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

/** A new song takes over at once when one is already playing, and the link keeps the choice. */
const handleConfigChange = (): void => {
  const { song, character, characterFile, characterFolder } = reactiveConfig.value
  showCharacter()
  if (REPO_CHARACTERS.some(({ value }) => value === character) && !players.has(character)) {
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
  if (song === chosenSong) return
  chosenSong = song
  void router.replace({ query: { ...route.query, [SONG_QUERY]: song } })
  if (isPlaying) void play()
}

onMounted(async () => {
  if (!canvas.value) return
  // Listening from the start, so a tap while the scene is still loading starts the sound too.
  if (shouldAutoplay)
    TAP_EVENTS.forEach((eventName) => window.addEventListener(eventName, playOnTap, true))
  registerViewConfig(route.name as string, reactiveConfig, readSchema(), handleConfigChange, {
    play: () => void play(),
    stop: () => void stop()
  })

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
      const character = await getModel(scene, world, CHARACTER_MODEL_PATH, {
        name: 'bass-player',
        position: [0, 0, 0],
        scale: [CHARACTER_SCALE, CHARACTER_SCALE, CHARACTER_SCALE],
        type: 'fixed',
        hasGravity: false,
        castShadow: true,
        material: 'MeshLambertMaterial',
        onProgress: handleProgress
      })
      // Read before the rig poses any hand: what a loaded character's skeleton is turned to match.
      character.updateMatrixWorld(true)
      const restBones = new Map(
        character.getObjectsByProperty('isBone', true).map((bone) => [
          bone.name,
          {
            position: bone.getWorldPosition(new THREE.Vector3()),
            orientation: bone.getWorldQuaternion(new THREE.Quaternion())
          }
        ])
      )
      const addPlayer = (id: string, model: THREE.Object3D): void => {
        players.set(id, { model, rig: createBassPlayerRig(model, buildBassModel()) })
      }
      addPlayer(BUILT_IN_CHARACTER, character)
      addCharacter = async (url, textures) => {
        const loaded = await loadCharacter(url, textures, restBones)
        const { model, title = `Character ${loadedCharacters.length + 1}` } = loaded
        scene.add(model)
        addPlayer(url, model)
        if (REPO_CHARACTERS.some(({ value }) => value === url)) return
        loadedCharacters.push({ value: url, label: title })
        updateViewSchema(route.name as string, readSchema())
      }
      const timelineManager = createTimelineManager()
      let accentCountedUntil = 0
      timelineManager.addAction({
        name: 'Play bass',
        category: 'animation',
        action: () => {
          const song = currentSong()
          const cycle = isPlaying && playback ? playback.readPosition().cycle : 0
          const notes =
            song && isPlaying ? readSoundingBassNotes(activeHaps, cycle, song.bassSound) : []
          const { accent, countedUntil } = readAudioAccent(
            isPlaying ? activeHaps : [],
            Math.min(accentCountedUntil, cycle),
            cycle
          )
          accentCountedUntil = countedUntil
          const delta = getDelta()
          stageLamps.update(delta)
          players
            .get(shownCharacter)
            ?.rig.update(notes, accent, delta, isLoadingSong, Boolean(song?.isSlap))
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
