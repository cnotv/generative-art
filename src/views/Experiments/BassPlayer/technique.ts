import {
  DAMP_FROM_PROGRESS,
  LONG_NOTE_CYCLES,
  POP_LIFT,
  POP_ROLL,
  POP_SECONDS,
  SLAP_LIFT,
  SLAP_REBOUND_SECONDS,
  SLAP_ROLL,
  SLAP_THUMB_STRINGS,
  VIBRATO_DELAY_SECONDS,
  VIBRATO_HERTZ,
  VIBRATO_WIDTH
} from './config'
import type { SlapStroke, SoundingBassNote } from './types'

/**
 * Whether a note is held long enough to ring and take vibrato.
 * @param note - The note
 * @returns True from a beat up
 */
export const isLongNote = (note: SoundingBassNote): boolean => note.cycles >= LONG_NOTE_CYCLES

/**
 * Whether the hands are stopping the string: at the end of a short note and through the rest
 * that follows one.
 * @param note - The lowest bass note sounding, if any
 * @param wasLong - Whether the last note that sounded was a long one
 * @returns True while damping
 */
export const isDamping = (note: SoundingBassNote | undefined, wasLong: boolean): boolean =>
  note ? !isLongNote(note) && note.progress >= DAMP_FROM_PROGRESS : !wasLong

/**
 * How far the fretting finger bends its string sideways for vibrato.
 * @param note - The lowest bass note sounding, if any
 * @param seconds - Time since it started
 * @returns The offset across the neck, zero for short notes and the start of long ones
 */
export const vibratoOffset = (note: SoundingBassNote | undefined, seconds: number): number => {
  if (!note || !isLongNote(note) || seconds < VIBRATO_DELAY_SECONDS) return 0
  return VIBRATO_WIDTH * Math.sin(2 * Math.PI * VIBRATO_HERTZ * (seconds - VIBRATO_DELAY_SECONDS))
}

/**
 * Which slap bass stroke plays a string: the thumb strikes the low ones, the index pops the high.
 * @param stringIndex - The string, from the lowest
 * @returns The stroke
 */
export const slapStroke = (stringIndex: number): SlapStroke =>
  stringIndex < SLAP_THUMB_STRINGS ? 'thumb' : 'pop'

/**
 * How far off its string the striking digit is.
 * @param stroke - Thumb slap or index pop
 * @param seconds - Time since the note started
 * @returns The lift: the thumb bounces off and stays up, a pop pulls out and returns
 */
export const slapLift = (stroke: SlapStroke, seconds: number): number =>
  stroke === 'thumb'
    ? SLAP_LIFT * Math.min(1, seconds / SLAP_REBOUND_SECONDS)
    : POP_LIFT * Math.sin(Math.PI * Math.min(1, seconds / POP_SECONDS))

/**
 * How far the forearm has turned the striking hand from its contact position. A slap is a wrist
 * rotation: the thumb bumps the string and rolls away, and a pop turns the other way.
 * @param stroke - Thumb slap or index pop
 * @param seconds - Time since the note started
 * @returns The roll about the hand's own length, in radians
 */
export const slapRoll = (stroke: SlapStroke, seconds: number): number =>
  stroke === 'thumb'
    ? (SLAP_ROLL * slapLift(stroke, seconds)) / SLAP_LIFT
    : (-POP_ROLL * slapLift(stroke, seconds)) / POP_LIFT
