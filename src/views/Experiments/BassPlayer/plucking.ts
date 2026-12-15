import {
  FRET_PRESS_IN_FRACTION,
  FRET_RELEASE_FRACTION,
  PLUCK_ALTERNATE_SECONDS,
  PLUCK_BOUNCE_SECONDS,
  PLUCK_FINGERS
} from './config'
import { strikeArc } from './legato'
import type { LegatoState, SoundingNote } from './types'

const smoothstep = (value: number): number => {
  const clamped = Math.min(1, Math.max(0, value))
  return clamped * clamped * (3 - 2 * clamped)
}

/**
 * Which plucking finger plays the next note. Slow notes are all played with the index; only a
 * note that follows the last one quickly alternates, the way a bassist brings in the middle
 * finger for a fast line.
 * @param previousSlot - The finger that played the last note, 0 for the index
 * @param secondsSincePrevious - Time since the last note started
 * @returns The finger for this note, 0 for the index
 */
export const choosePluckSlot = (previousSlot: number, secondsSincePrevious: number): number =>
  secondsSincePrevious < PLUCK_ALTERNATE_SECONDS ? (previousSlot + 1) % PLUCK_FINGERS.length : 0

/**
 * The finger for a new note: a linked one is not plucked, so the last finger stays.
 * @param legato - How the note is played
 * @param previousSlot - The finger that played the last note
 * @param secondsSincePrevious - Time since the last note started
 * @returns The finger for this note, 0 for the index
 */
export const nextPluckSlot = (
  legato: LegatoState,
  previousSlot: number,
  secondsSincePrevious: number
): number =>
  legato.articulation === 'pluck'
    ? choosePluckSlot(previousSlot, secondsSincePrevious)
    : previousSlot

/**
 * How far the pressing fingertip is lifted off its note, through the note: from fully lifted it
 * comes smoothly down at the start, stays pressed, and lifts smoothly again at the end.
 * @param progress - How far through the note, from 0 to 1
 * @returns The lift, from 0 for pressed to 1 for fully lifted
 */
export const fretPressLift = (progress: number): number =>
  Math.max(
    1 - smoothstep(progress / FRET_PRESS_IN_FRACTION),
    smoothstep((progress - (1 - FRET_RELEASE_FRACTION)) / FRET_RELEASE_FRACTION)
  )

/**
 * How far the plucking hand has come off the strings after a stroke. A linked note is not plucked,
 * so the hand stays.
 * @param legato - How the note was started
 * @param note - The note sounding, if any
 * @param seconds - Time since it started
 * @returns From 0 on the strings to 1 furthest off
 */
export const pluckBounce = (
  legato: LegatoState,
  note: SoundingNote | undefined,
  seconds: number
): number =>
  note && legato.articulation === 'pluck' ? strikeArc(seconds, PLUCK_BOUNCE_SECONDS) : 0
