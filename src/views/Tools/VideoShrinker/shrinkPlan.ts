import {
  AUDIO_ONLY_BITS_PER_SECOND,
  MIN_PROGRESS_FOR_ESTIMATE,
  SOUNDTRACK_BITS_PER_SECOND
} from './config'
import { formatClock } from '@/utils/formatClock'
import type { ConversionSettings, FrameSize, OutputMode, TrimRange } from './types'

const BITS_PER_BYTE = 8
const SECONDS_PER_MINUTE = 60
const CLOCK_PATTERN = /^\d+(?::\d{1,2}){0,2}(?:\.\d+)?$/

/**
 * Reads a typed time.
 * @param text Seconds, `m:ss` or `h:mm:ss`
 * @returns The time in seconds, or undefined when the text is not a time
 */
export const parseClock = (text: string): number | undefined => {
  const trimmed = text.trim()
  if (!CLOCK_PATTERN.test(trimmed)) return undefined
  return trimmed.split(':').reduce((total, part) => total * SECONDS_PER_MINUTE + Number(part), 0)
}

/**
 * Turns the two typed times into a range. The fields show whole seconds, so an end still
 * showing the full length means the exact end, not the rounded second before it.
 * @param startText The typed start
 * @param endText The typed end
 * @param durationSeconds The length of the source
 * @returns The range, or undefined when it holds nothing
 */
export const resolveTrim = (
  startText: string,
  endText: string,
  durationSeconds: number
): TrimRange | undefined => {
  const startSeconds = parseClock(startText)
  const typedEnd =
    endText.trim() === formatClock(durationSeconds) ? durationSeconds : parseClock(endText)
  if (startSeconds === undefined || typedEnd === undefined) return undefined
  const endSeconds = Math.min(typedEnd, durationSeconds)
  return endSeconds > startSeconds ? { startSeconds, endSeconds } : undefined
}

const toEven = (length: number): number => Math.max(2, Math.round(length / 2) * 2)

/**
 * Scales a frame so its short side matches the target, whichever way up it is. A smaller frame
 * is never enlarged, and both sides come out even because H.264 encoders refuse odd ones.
 * @param width The source width in pixels
 * @param height The source height in pixels
 * @param shortSide The wanted length of the short side
 * @returns The output frame size
 */
export const fitFrameSize = (width: number, height: number, shortSide: number): FrameSize => {
  const scale = Math.min(1, shortSide / Math.min(width, height))
  return { width: toEven(width * scale), height: toEven(height * scale) }
}

/**
 * Predicts the size of the new file from its bit rates.
 * @param settings What will be converted
 * @param hasSound Whether the source has a sound track
 * @returns The approximate size in bytes
 */
export const estimateBytes = (settings: ConversionSettings, hasSound: boolean): number => {
  const isAudioOnly = settings.mode === 'audio'
  const audioBits = isAudioOnly ? AUDIO_ONLY_BITS_PER_SECOND : SOUNDTRACK_BITS_PER_SECOND
  const bitsPerSecond = (isAudioOnly ? 0 : settings.videoBitsPerSecond) + (hasSound ? audioBits : 0)
  const { startSeconds, endSeconds } = settings.trim
  return Math.round((bitsPerSecond * (endSeconds - startSeconds)) / BITS_PER_BYTE)
}

/**
 * Names the new file after the source.
 * @param sourceName The source filename
 * @param mode What was saved
 * @returns The filename with its new extension
 */
export const outputFilename = (sourceName: string, mode: OutputMode): string => {
  const base = sourceName.replace(/\.[^.]+$/, '')
  return mode === 'audio' ? `${base}-audio.m4a` : `${base}-${mode}p.mp4`
}

/**
 * Projects the time left from the pace so far.
 * @param progress The finished share, from 0 to 1
 * @param elapsedSeconds The time spent on it
 * @returns The seconds left, or undefined while the pace is still noise
 */
export const remainingSeconds = (progress: number, elapsedSeconds: number): number | undefined =>
  progress > MIN_PROGRESS_FOR_ESTIMATE ? (elapsedSeconds * (1 - progress)) / progress : undefined
