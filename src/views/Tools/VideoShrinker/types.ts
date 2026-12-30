import type { Input } from 'mediabunny'

export type OutputMode = '720' | '1080' | 'audio'

export type ShrinkerStage = 'empty' | 'reading' | 'ready' | 'converting' | 'done'

export type VideoSource = {
  file: File
  input: Input
  durationSeconds: number
  width: number
  height: number
  hasPicture: boolean
  canDecodePicture: boolean
  hasSound: boolean
}

export type TrimRange = {
  startSeconds: number
  endSeconds: number
}

export type FrameSize = {
  width: number
  height: number
}

export type ConversionSettings = {
  mode: OutputMode
  videoBitsPerSecond: number
  trim: TrimRange
}

export type ConversionOutcome =
  | { status: 'done'; blob: Blob }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string }
