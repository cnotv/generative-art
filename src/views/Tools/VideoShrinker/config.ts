import type { OutputMode } from './types'

export const OUTPUT_OPTIONS: { value: OutputMode; label: string }[] = [
  { value: '720', label: '720p video' },
  { value: '1080', label: '1080p video' },
  { value: 'audio', label: 'Audio only' }
]

export const DEFAULT_MODE: OutputMode = '720'
export const ACCEPTED_TYPES = 'video/*,audio/*,.mkv,.mov,.mts,.ts'

export const DEFAULT_VIDEO_KILOBITS = 1500
export const MIN_VIDEO_KILOBITS = 500
export const MAX_VIDEO_KILOBITS = 8000
export const VIDEO_KILOBITS_STEP = 100

export const SOUNDTRACK_BITS_PER_SECOND = 128_000
export const AUDIO_ONLY_BITS_PER_SECOND = 64_000
export const SOUNDTRACK_CHANNELS = 2
export const AUDIO_ONLY_CHANNELS = 1
export const SAMPLE_RATE_HERTZ = 48_000

export const MIN_PROGRESS_FOR_ESTIMATE = 0.02
