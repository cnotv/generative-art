import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildBassModel } from './bassModel'
import { createFretHandShape, reachableKnuckle } from './fretHandShape'
import { handPositionFor } from './fretboard'
import { HAND_POSITIONS } from './handPositions'
import type { Fingering } from './types'

const SETTLE_SECONDS = 2

const pressing = (stringIndex: number, fret: number): Fingering => {
  const { finger } = handPositionFor({ stringIndex, fret }, HAND_POSITIONS)
  const position = { stringIndex, fret }
  return { anchorFret: 1, positions: [position], presses: [{ ...position, finger }] }
}

describe('createFretHandShape', () => {
  it.each([
    [0, 3],
    [1, 2],
    [2, 4],
    [3, 1]
  ])('settles the pressing fingertip onto string %i fret %i', (stringIndex, fret) => {
    const bass = buildBassModel()
    const shape = createFretHandShape(bass)

    shape.update(
      pressing(stringIndex, fret),
      { midiNote: 0, progress: 0.5, cycles: 1 },
      SETTLE_SECONDS
    )

    const expected = bass.fretPoint({ stringIndex, fret }, new THREE.Vector3())
    expect(shape.lead.point.distanceTo(expected)).toBeLessThan(1e-3)
  })

  it('rests the idle fingertips where the measured bassist held them', () => {
    const bass = buildBassModel()
    const shape = createFretHandShape(bass)
    const hand = handPositionFor({ stringIndex: 1, fret: 3 }, HAND_POSITIONS)

    shape.update(pressing(1, 3), { midiNote: 0, progress: 0.5, cycles: 1 }, SETTLE_SECONDS)

    shape.fingers
      .filter(({ finger }) => finger !== hand.finger)
      .forEach(({ finger, point }) => {
        const slot = ['Index', 'Middle', 'Ring', 'Pinky'].indexOf(finger)
        const resting = bass.neckPoint(hand.tips[slot], new THREE.Vector3())
        expect(Math.hypot(point.x - resting.x, point.y - resting.y)).toBeLessThan(1e-3)
      })
  })

  it('bends the pressed string with the vibrato', () => {
    const bass = buildBassModel()
    const shape = createFretHandShape(bass)

    shape.update(pressing(1, 3), { midiNote: 0, progress: 0.5, cycles: 1 }, SETTLE_SECONDS, {
      vibrato: 0.01
    })

    const straight = bass.fretPoint({ stringIndex: 1, fret: 3 }, new THREE.Vector3())
    expect(shape.lead.point.y - straight.y).toBeCloseTo(0.01)
  })

  it('keeps the hand where it was through an open string', () => {
    const bass = buildBassModel()
    const shape = createFretHandShape(bass)
    shape.update(pressing(2, 3), { midiNote: 0, progress: 0.5, cycles: 1 }, SETTLE_SECONDS)
    const held = shape.lead.knuckle!.clone()

    shape.update(
      { anchorFret: 1, positions: [], presses: [] },
      { midiNote: 0, progress: 0.5, cycles: 1 },
      SETTLE_SECONDS
    )

    expect(shape.lead.knuckle!.distanceTo(held)).toBeLessThan(1e-3)
  })
})

describe('reachableKnuckle', () => {
  it.each([0.02, 0.2])('puts a knuckle %f from its fingertip exactly one finger away', (gap) => {
    const tip = new THREE.Vector3(1, 0, 0)
    const measured = new THREE.Vector3(1, -gap, 0)

    const knuckle = reachableKnuckle(measured, tip, 0.05, new THREE.Vector3())

    expect(knuckle.distanceTo(new THREE.Vector3(1, -0.05, 0))).toBeLessThan(1e-9)
  })
})
