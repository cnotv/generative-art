import {
  FRET_SLIDE_SPEED,
  HAMMER_LIFT,
  HAMMER_SECONDS,
  LEGATO_MAX_FRETS,
  LEGATO_SECONDS,
  PULL_FLICK,
  PULL_SECONDS
} from './config'
import type { Articulation, LegatoMotion, LegatoState, PressedNote, SoundingNote } from './types'

const articulationBetween = (previous: PressedNote, next: PressedNote): Articulation => {
  const frets = next.fret - previous.fret
  if (next.stringIndex !== previous.stringIndex || frets === 0) return 'pluck'
  if (Math.abs(frets) > LEGATO_MAX_FRETS) return 'pluck'
  const isFingerKept = next.finger === previous.finger
  if (isFingerKept && next.fret > 0 && previous.fret > 0) return 'slide'
  return frets > 0 ? 'hammer' : 'pull'
}

/**
 * How a bassist plays a new note after the last one. A quick note on the same string is linked to
 * it without plucking: hammered on, pulled off or slid to. The songs mark no articulation, so
 * this is read off the fingering, and never twice running.
 * @param previous - The last note and how it was played
 * @param press - The new note's place and fretting finger
 * @param secondsSincePrevious - Time between the two onsets
 * @returns The new note and how it is played
 */
export const nextLegato = (
  previous: LegatoState,
  press: PressedNote | undefined,
  secondsSincePrevious: number
): LegatoState => {
  const isLinkable =
    previous.articulation === 'pluck' && secondsSincePrevious <= LEGATO_SECONDS && previous.press
  if (!press || !isLinkable) return { articulation: 'pluck', press }
  return {
    articulation: articulationBetween(isLinkable, press),
    press,
    releasedFinger: isLinkable.finger
  }
}

/**
 * A finger's quick trip off its string and back, as a hammer on winds up or a pull off flicks.
 * @param seconds - Time since the note started
 * @param duration - How long the trip takes
 * @returns How far out the finger is, from 0 on the string to 1
 */
export const strikeArc = (seconds: number, duration: number): number =>
  Math.sin(Math.PI * Math.min(1, Math.max(0, seconds / duration)))

/**
 * How a linked note changes the fretting hand this frame. Its finger is already down at the start,
 * so only the end of the note lifts.
 * @param legato - How the note was reached, undefined for a plain pluck
 * @param note - The note sounding, if any
 * @param seconds - Time since it started
 * @returns The hammer's lift, the pull's flick, and the slower speeds of a slide
 */
export const legatoMotion = (
  legato: LegatoState | undefined,
  note: SoundingNote | undefined,
  seconds: number
): LegatoMotion => {
  const articulation = legato?.articulation ?? 'pluck'
  const slideSpeed = articulation === 'slide' ? FRET_SLIDE_SPEED : undefined
  return {
    isAttackSkipped: articulation !== 'pluck' && note !== undefined && note.progress < 0.5,
    hammerLift: articulation === 'hammer' ? HAMMER_LIFT * strikeArc(seconds, HAMMER_SECONDS) : 0,
    flick: articulation === 'pull' ? PULL_FLICK * strikeArc(seconds, PULL_SECONDS) : 0,
    fingerSpeed: slideSpeed,
    handSpeed: slideSpeed
  }
}
