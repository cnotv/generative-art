import * as THREE from 'three'
import {
  FRET_PRESS_LIFT,
  FRET_REST_LIFT,
  GUITAR_FRET_FINGER_SPEED,
  GUITAR_FRET_HAND_SPEED
} from './config'
import type { FretHandShape } from './fretHandShape'
import { fretPressLift } from './plucking'
import type { FingerTarget, FrettingFinger, StringedInstrument } from './types'

const FINGER_NAMES: FrettingFinger[] = ['Index', 'Middle', 'Ring', 'Pinky']

/**
 * A fretting hand that plays one finger per fret, for an instrument with no measured hands. Each
 * finger either presses its note or rests lightly on the lead string at its own fret, so the hand
 * spans the four frets above the anchor. The pressing finger comes down from a lift at the start
 * of its note and lifts at the end, and every point eases toward its spot.
 * @param instrument - The instrument being fretted
 * @returns The shape to update every frame and read
 */
export const createSpreadFretShape = (instrument: StringedInstrument): FretHandShape => {
  const fingers: FingerTarget[] = FINGER_NAMES.map((finger, slot) => ({
    finger,
    point: instrument.fretPoint({ stringIndex: 0, fret: slot + 1 }, new THREE.Vector3())
  }))
  const lead: FingerTarget = { finger: 'Index', point: fingers[0].point.clone() }
  // Pre-allocated: written every frame, and the loop allocates nothing.
  const goals = FINGER_NAMES.map(() => new THREE.Vector3())
  let restString = 0

  const update: FretHandShape['update'] = (fingering, note, delta) => {
    const [leadPress] = fingering.presses
    restString = leadPress?.stringIndex ?? fingering.positions[0]?.stringIndex ?? restString
    const pressLift = note ? FRET_PRESS_LIFT * fretPressLift(note.progress) : FRET_PRESS_LIFT
    const ease = 1 - Math.exp(-GUITAR_FRET_FINGER_SPEED * delta)
    fingers.forEach((target, slot) => {
      const goal = goals[slot]
      const press = fingering.presses.find(({ finger }) => finger === target.finger)
      if (press) {
        instrument.fretPoint(press, goal)
        goal.setZ(goal.z + pressLift)
      } else {
        instrument.fretPoint({ stringIndex: restString, fret: fingering.anchorFret + slot }, goal)
        goal.setZ(goal.z + FRET_REST_LIFT)
      }
      target.point.lerp(goal, ease)
      target.isResting = !press
    })
    lead.finger = leadPress?.finger ?? 'Index'
    lead.point.lerp(
      goals[FINGER_NAMES.indexOf(lead.finger)],
      1 - Math.exp(-GUITAR_FRET_HAND_SPEED * delta)
    )
  }

  return { fingers, lead, update }
}
