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
 * A fretting hand for an instrument with no measured hands. The finger nearest the nut lands on
 * its note, coming down from a lift at its start and lifting at its end, and the others lie
 * alongside it, since a finger aimed at a fret of its own stretches sideways and looks broken.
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
    // The hand is placed by the finger nearest the nut, so no other finger ever drags it round.
    const [leadPress] = fingering.presses.toSorted((first, second) => first.fret - second.fret)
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
      target.isResting = target.finger !== (leadPress?.finger ?? 'Index')
    })
    lead.finger = leadPress?.finger ?? 'Index'
    lead.point.lerp(
      goals[FINGER_NAMES.indexOf(lead.finger)],
      1 - Math.exp(-GUITAR_FRET_HAND_SPEED * delta)
    )
  }

  return { fingers, lead, update }
}
