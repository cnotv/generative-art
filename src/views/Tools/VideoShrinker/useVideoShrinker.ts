import { computed, onUnmounted, ref, shallowRef } from 'vue'
import { DEFAULT_MODE, DEFAULT_VIDEO_KILOBITS } from './config'
import { convertVideo, readVideoSource } from './convertVideo'
import { estimateBytes, outputFilename, remainingSeconds, resolveTrim } from './shrinkPlan'
import { formatClock } from '@/utils/formatClock'
import type { ConversionSettings, OutputMode, ShrinkerStage, VideoSource } from './types'

const BITS_PER_KILOBIT = 1000
const MILLISECONDS_PER_SECOND = 1000

const undecodablePictureMessage = (hasSound: boolean): string =>
  hasSound
    ? 'This browser cannot decode the picture, so only the sound can be saved. Try Chrome or Safari for the picture.'
    : 'This browser cannot decode the picture in this video. Try Chrome or Safari.'

const createObjectUrlSlot = () => {
  const url = ref<string>()
  const set = (blob?: Blob): void => {
    if (url.value) URL.revokeObjectURL(url.value)
    url.value = blob && URL.createObjectURL(blob)
  }
  return { url, set }
}

/**
 * Holds one video from the moment it is chosen until its smaller copy is saved. Everything it
 * opens is released when the component goes away.
 * @returns The tool's state and the actions that move it on
 */
export const useVideoShrinker = () => {
  const stage = ref<ShrinkerStage>('empty')
  const errorMessage = ref('')
  const source = shallowRef<VideoSource>()
  const mode = ref<OutputMode>(DEFAULT_MODE)
  const videoKilobits = ref(DEFAULT_VIDEO_KILOBITS)
  const startText = ref('')
  const endText = ref('')
  const progress = ref(0)
  const secondsLeft = ref<number>()
  const result = ref<{ name: string; size: number }>()
  const preview = createObjectUrlSlot()
  const download = createObjectUrlSlot()
  let abortController: AbortController | undefined
  let isUnmounted = false

  const isModeAvailable = (candidate: OutputMode): boolean =>
    Boolean(candidate === 'audio' ? source.value?.hasSound : source.value?.canDecodePicture)

  const settings = computed<ConversionSettings | undefined>(() => {
    if (!source.value) return undefined
    const trim = resolveTrim(startText.value, endText.value, source.value.durationSeconds)
    return (
      trim && { mode: mode.value, videoBitsPerSecond: videoKilobits.value * BITS_PER_KILOBIT, trim }
    )
  })
  const estimatedBytes = computed(() =>
    settings.value && source.value
      ? estimateBytes(settings.value, source.value.hasSound)
      : undefined
  )
  const canConvert = computed(() => Boolean(settings.value) && isModeAvailable(mode.value))

  const editSettings = (): void => {
    download.set()
    result.value = undefined
    stage.value = 'ready'
  }

  const closeFile = (): void => {
    abortController?.abort()
    source.value?.input.dispose()
    source.value = undefined
    preview.set()
    download.set()
    result.value = undefined
    errorMessage.value = ''
    stage.value = 'empty'
  }

  const showSource = (opened: VideoSource): void => {
    source.value = opened
    startText.value = formatClock(0)
    endText.value = formatClock(opened.durationSeconds)
    if (!isModeAvailable(mode.value)) {
      mode.value = opened.hasSound && !opened.canDecodePicture ? 'audio' : DEFAULT_MODE
    }
    if (opened.hasPicture && !opened.canDecodePicture) {
      errorMessage.value = undecodablePictureMessage(opened.hasSound)
    }
    preview.set(opened.file)
    stage.value = 'ready'
  }

  const openFile = async (file: File): Promise<void> => {
    closeFile()
    stage.value = 'reading'
    try {
      const opened = await readVideoSource(file)
      if (isUnmounted) opened.input.dispose()
      else showSource(opened)
    } catch {
      stage.value = 'empty'
      errorMessage.value =
        'This file could not be read as a video. Try an MP4, MOV, MKV or WebM file.'
    }
  }

  const convert = async (): Promise<void> => {
    if (!source.value || !settings.value || !canConvert.value) return
    const { file } = source.value
    const chosen = settings.value
    const startedAt = performance.now()
    abortController = new AbortController()
    errorMessage.value = ''
    progress.value = 0
    secondsLeft.value = undefined
    stage.value = 'converting'
    const outcome = await convertVideo(source.value, chosen, {
      signal: abortController.signal,
      onProgress: (share) => {
        progress.value = share
        const elapsedSeconds = (performance.now() - startedAt) / MILLISECONDS_PER_SECOND
        secondsLeft.value = remainingSeconds(share, elapsedSeconds)
      }
    })
    if (isUnmounted) return
    if (outcome.status !== 'done') {
      stage.value = 'ready'
      errorMessage.value = outcome.status === 'failed' ? outcome.message : ''
      return
    }
    download.set(outcome.blob)
    result.value = { name: outputFilename(file.name, chosen.mode), size: outcome.blob.size }
    stage.value = 'done'
  }

  onUnmounted(() => {
    isUnmounted = true
    closeFile()
  })

  return {
    stage,
    errorMessage,
    source,
    mode,
    videoKilobits,
    startText,
    endText,
    progress,
    secondsLeft,
    result,
    previewUrl: preview.url,
    downloadUrl: download.url,
    estimatedBytes,
    canConvert,
    isModeAvailable,
    openFile,
    closeFile,
    convert,
    cancel: () => abortController?.abort(),
    editSettings
  }
}
