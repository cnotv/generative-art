import { describe, expect, it } from 'vitest'
import { isDamping, slapLift, slapRoll, slapStroke, vibratoOffset } from './technique'

const short = (progress: number) => ({ midiNote: 28, progress, cycles: 0.125 })
const long = (progress: number) => ({ midiNote: 28, progress, cycles: 0.5 })

describe('isDamping', () => {
  it.each([
    ['a short note just plucked', short(0.1), false, false],
    ['the end of a short note', short(0.8), false, true],
    ['the end of a long note', long(0.8), true, false],
    ['a rest after a short note', undefined, false, true],
    ['a rest after a long note', undefined, true, false]
  ])('%s', (_, note, wasLong, damping) => {
    expect(isDamping(note, wasLong)).toBe(damping)
  })
})

describe('vibratoOffset', () => {
  it('leaves short notes and the start of long ones still', () => {
    expect(vibratoOffset(short(0.5), 1.05)).toBe(0)
    expect(vibratoOffset(long(0.1), 0.05)).toBe(0)
    expect(vibratoOffset(undefined, 1.05)).toBe(0)
  })

  it('bends a held long note both ways', () => {
    const offsets = [0.3, 0.35, 0.4, 0.45, 0.5].map((seconds) => vibratoOffset(long(0.5), seconds))

    expect(Math.max(...offsets)).toBeGreaterThan(0)
    expect(Math.min(...offsets)).toBeLessThan(0)
  })
})

describe('slapStroke', () => {
  it.each([
    [0, 'thumb'],
    [1, 'thumb'],
    [2, 'pop'],
    [3, 'pop']
  ])('plays string %i with the %s', (stringIndex, stroke) => {
    expect(slapStroke(stringIndex)).toBe(stroke)
  })
})

describe('slapLift', () => {
  it('lands the thumb on the string at the onset and bounces it off', () => {
    expect(slapLift('thumb', 0)).toBe(0)
    expect(slapLift('thumb', 1)).toBeGreaterThan(0)
  })

  it('pulls a popped string out and lets it go', () => {
    expect(slapLift('pop', 0)).toBe(0)
    expect(slapLift('pop', 0.1)).toBeGreaterThan(0)
    expect(slapLift('pop', 1)).toBeCloseTo(0)
  })
})

describe('slapRoll', () => {
  it('has the wrist turned in at the strike and rolled away after it', () => {
    expect(slapRoll('thumb', 0)).toBe(0)
    expect(Math.abs(slapRoll('thumb', 1))).toBeGreaterThan(0.5)
  })

  it('turns the wrist the other way to pop, then brings it back', () => {
    expect(Math.sign(slapRoll('pop', 0.1))).toBe(-Math.sign(slapRoll('thumb', 0.1)))
    expect(slapRoll('pop', 1)).toBeCloseTo(0)
  })
})
