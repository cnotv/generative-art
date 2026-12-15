import * as THREE from 'three'
import {
  FRET_FINGER_SPEED,
  FRET_HAND_SPEED,
  FRET_IDLE_LIFT,
  FRET_IDLE_WEIGHTS,
  FRET_NUT_STEP,
  FRET_KNUCKLE_HEIGHT,
  FRET_PRESS_LIFT,
  FRET_REST_LIFT
} from './config'
import { handPositionFor } from './fretboard'
import { HAND_POSITIONS } from './handPositions'
import { legatoMotion } from './legato'
import { fretPressLift } from './plucking'
import type {
  StringedInstrument,
  FingerTarget,
  Fingering,
  FretPosition,
  FretTouch,
  FrettingFinger,
  SoundingNote
} from './types'

const FINGER_NAMES: FrettingFinger[] = ['Index', 'Middle', 'Ring', 'Pinky']

/**
 * The measured knuckle, moved along its line to the fingertip until the character's finger spans
 * the gap exactly. The measured bassist's fingers are longer than the character's, so without
 * this the pressing tip stops short of its string.
 * @param knuckle - Where the measured knuckle sits
 * @param tip - Where the fingertip has to land
 * @param reach - How far the character's finger spans, knuckle to tip
 * @param target - Receives the knuckle position
 * @returns The target
 */
export const reachableKnuckle = (
  knuckle: THREE.Vector3,
  tip: THREE.Vector3,
  reach: number,
  target: THREE.Vector3
): THREE.Vector3 => target.subVectors(knuckle, tip).setLength(reach).add(tip)

/** Where the fretting fingers belong this frame, in the bass's own space. */
export type FretHandShape = {
  /** Every fretting fingertip, index first. */
  fingers: FingerTarget[]
  /** The pressing finger, with the knuckle that places the whole hand. */
  lead: FingerTarget
  /**
   * Eases every point toward the measured hand for the note being fretted.
   * @param fingering - How the sounding notes are fretted
   * @param note - The lowest bass note sounding, if any
   * @param delta - Seconds since the last frame
   * @param touch - Damping, vibrato and whether the note was linked to the last one
   */
  update: (
    fingering: Fingering,
    note: SoundingNote | undefined,
    delta: number,
    touch?: FretTouch
  ) => void
}

/**
 * The fretting hand as the measured bassist held it: every fingertip where it was for the note,
 * the pressing ones exactly onto theirs, and the pressing finger's knuckle placing the hand. The
 * pressing finger comes down from a lift at the start of its note and lifts at the end. Open
 * strings and rests keep the last note's hand. Nothing jumps and the frame loop allocates nothing.
 * @param bass - The bass being fretted
 * @returns The shape to update every frame and read
 */
export const createFretHandShape = (bass: StringedInstrument): FretHandShape => {
  let heldNote: FretPosition = { stringIndex: 0, fret: 1 }
  let hand = handPositionFor(heldNote, HAND_POSITIONS)
  const fingers: FingerTarget[] = FINGER_NAMES.map((finger, slot) => ({
    finger,
    point: bass.fretPoint(
      { stringIndex: heldNote.stringIndex, fret: slot + 1 },
      new THREE.Vector3()
    )
  }))
  const knuckle = bass.knucklePoint(hand.knuckle, heldNote.stringIndex, new THREE.Vector3())
  const lead: FingerTarget = {
    finger: hand.finger,
    point: bass.fretPoint(heldNote, new THREE.Vector3()),
    knuckle
  }
  const goals = FINGER_NAMES.map(() => new THREE.Vector3())
  const knuckleGoal = new THREE.Vector3()

  const update = (
    fingering: Fingering,
    note: SoundingNote | undefined,
    delta: number,
    { isDamped = false, vibrato = 0, legato, seconds = 0 }: FretTouch = {}
  ): void => {
    const [leadPress] = fingering.presses
    if (leadPress && leadPress !== heldNote) {
      heldNote = leadPress
      hand = handPositionFor(heldNote, HAND_POSITIONS)
    }
    const releaseLift = note ? FRET_PRESS_LIFT * fretPressLift(note.progress) : FRET_PRESS_LIFT
    const motion = legatoMotion(legato, note, seconds)
    // A damping hand stays on the strings instead of coming off them.
    const pressLift = isDamped || motion.isAttackSkipped ? 0 : releaseLift
    const fingerEase = 1 - Math.exp(-(motion.fingerSpeed ?? FRET_FINGER_SPEED) * delta)
    const handEase = 1 - Math.exp(-(motion.handSpeed ?? FRET_HAND_SPEED) * delta)

    const leadSlot = FINGER_NAMES.indexOf(hand.finger)
    // Fingers not pressing come off the strings as the note goes down and settle as it lets go.
    const idleLift = isDamped ? 0 : FRET_IDLE_LIFT * (1 - releaseLift / FRET_PRESS_LIFT)

    fingers.forEach((target, slot) => {
      const goal = goals[slot]
      const press = fingering.presses.find(({ finger }) => finger === target.finger)
      if (press) {
        bass.fretPoint(press, goal)
        goal.setZ(goal.z + pressLift + motion.hammerLift)
        goal.y += motion.hammerLift - pressLift
        goal.setY(goal.y + vibrato)
      } else {
        const fret = Math.max(1, heldNote.fret + slot - leadSlot)
        bass.fretPoint({ stringIndex: heldNote.stringIndex, fret }, goal)
        // A finger short of the nut has no fret of its own, so it stays apart by a step.
        goal.x += Math.max(0, 1 - (heldNote.fret + slot - leadSlot)) * FRET_NUT_STEP
        goal.y -= idleLift * (FRET_IDLE_WEIGHTS[slot] ?? 1)
        if (!isDamped) goal.z += FRET_REST_LIFT
      }
      if (target.finger === legato?.releasedFinger) {
        goal.y -= motion.flick
        goal.z += motion.flick
      }
      target.point.lerp(goal, fingerEase)
      target.isResting = !press
    })

    lead.finger = hand.finger
    lead.point.lerp(goals[leadSlot], handEase)
    bass.knucklePoint(hand.knuckle, heldNote.stringIndex, knuckleGoal)
    knuckleGoal.setZ(knuckleGoal.z + FRET_KNUCKLE_HEIGHT)
    // The whole hand comes off the neck with its finger, so the fretting shows from the floor.
    knuckleGoal.setY(knuckleGoal.y + vibrato + motion.hammerLift - pressLift)
    knuckle.lerp(knuckleGoal, handEase)
  }

  return { fingers, lead, update }
}
