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
import { createReactiveConfig, registerViewConfig, unregisterViewConfig } from '@/stores/viewConfig'
import { useSceneViewStore } from '@/stores/sceneView'
import LoadingOverlay from '@/components/LoadingOverlay.vue'
import { buildBassModel } from './bassModel'
import { createBassPlayerRig } from './bassPlayerRig'
import { readAudioAccent, readSoundingBassNotes } from './fretboard'
import { buildStageLamps } from './stageLamps'
import {
  AUTOPLAY_BY_DEFAULT,
  AUTOPLAY_QUERY,
  BASS_SONGS,
  CHARACTER_MODEL_PATH,
  CHARACTER_SCALE,
  DEFAULT_SONG_ID,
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

const reactiveConfig = createReactiveConfig({ song: initialSongId })

/** Written by Strudel's drawer every frame and read by the animation loop, so kept out of Vue. */
let activeHaps: unknown[] = []
let isPlaying = false
/** From asking for a song until its first sounds arrive, the character holds its waiting pose. */
let isLoadingSong = false
let playback: StrudelPlayback | null = null

const currentSong = () =>
  playableSongs.find((song) => song.id === reactiveConfig.value.song) ?? playableSongs[0]

const loadPlayback = async (): Promise<StrudelPlayback> => {
  playback ??= await loadDefaultStrudelPlayback({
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
  return playback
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

/** A new song takes over at once when one is already playing, and the link keeps the choice. */
const handleConfigChange = (): void => {
  void router.replace({ query: { ...route.query, [SONG_QUERY]: reactiveConfig.value.song } })
  if (isPlaying) void play()
}

onMounted(async () => {
  if (!canvas.value) return
  registerViewConfig(
    route.name as string,
    reactiveConfig,
    {
      song: {
        label: 'Song',
        component: 'ButtonSelector',
        options: playableSongs.map(({ id, label }) => ({ value: id, label }))
      },
      play: { label: 'Play', callback: 'play' },
      stop: { label: 'Stop', callback: 'stop' }
    },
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
      const bass = buildBassModel()
      const rig = createBassPlayerRig(character, bass)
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
          rig.update(notes, accent, delta, isLoadingSong)
        }
      })
      animate({ timeline: timelineManager })
    }
  })
  // A browser that has not seen the visitor interact keeps the audio suspended; Strudel resumes
  // it on the first click or key press, and the song plays from there.
  if (shouldAutoplay) void play()
  store.setLightTransitionEnabled(false)
})

onUnmounted(() => {
  void stop()
  store.cleanup()
  stageLamps.dispose()
  unregisterViewConfig(route.name as string)
})
</script>

<template>
  <canvas ref="canvas"></canvas>
  <LoadingOverlay :visible="loadingVisible" :stage="loadingStage" :detail="loadingDetail" />
</template>
