import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildStringedInstrument } from './stringedInstrument'
import { createFretHandShape, reachableKnuckle } from './fretHandShape'
import { handPositionFor } from './fretboard'
import { HAND_POSITIONS } from './handPositions'
import { BASS_SPEC } from './config'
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
    const bass = buildStringedInstrument(BASS_SPEC)
    const shape = createFretHandShape(bass)

    shape.update(
      pressing(stringIndex, fret),
      { midiNote: 0, progress: 0.5, cycles: 1 },
      SETTLE_SECONDS
    )

    const expected = bass.fretPoint({ stringIndex, fret }, new THREE.Vector3())
    expect(shape.lead.point.distanceTo(expected)).toBeLessThan(1e-3)
  })

  it('spreads the resting fingers one to a fret, in order along the neck', () => {
    const bass = buildStringedInstrument(BASS_SPEC)
    const shape = createFretHandShape(bass)

    shape.update(pressing(1, 3), { midiNote: 0, progress: 0.5, cycles: 1 }, SETTLE_SECONDS)

    const along = shape.fingers.map(({ point }) => point.x)
    expect(along).toEqual([...along].sort((first, second) => second - first))
    expect(new Set(along.map((x) => x.toFixed(3))).size).toBe(4)
  })

  it('pulls the resting fingers off the strings while a note is held, and lets them settle', () => {
    const bass = buildStringedInstrument(BASS_SPEC)
    const shape = createFretHandShape(bass)
    const restingY = (progress: number): number => {
      shape.update(pressing(1, 3), { midiNote: 0, progress, cycles: 1 }, SETTLE_SECONDS)
      return shape.fingers.find(({ isResting }) => isResting)!.point.y
    }

    expect(restingY(0.5)).toBeLessThan(restingY(0))
  })

  it('bends the pressed string with the vibrato', () => {
    const bass = buildStringedInstrument(BASS_SPEC)
    const shape = createFretHandShape(bass)

    shape.update(pressing(1, 3), { midiNote: 0, progress: 0.5, cycles: 1 }, SETTLE_SECONDS, {
      vibrato: 0.01
    })

    const straight = bass.fretPoint({ stringIndex: 1, fret: 3 }, new THREE.Vector3())
    expect(shape.lead.point.y - straight.y).toBeCloseTo(0.01)
  })

  it('keeps the hand where it was through an open string', () => {
    const bass = buildStringedInstrument(BASS_SPEC)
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
