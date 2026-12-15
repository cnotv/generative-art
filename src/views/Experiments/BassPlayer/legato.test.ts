import { describe, expect, it } from 'vitest'
import { nextLegato, strikeArc } from './legato'
import type { LegatoState, PressedNote } from './types'

const press = (fret: number, finger: PressedNote['finger'], stringIndex = 1): PressedNote => ({
  stringIndex,
  fret,
  finger
})
const open = (stringIndex = 1): PressedNote => ({ stringIndex, fret: 0 })
const after = (previous: PressedNote): LegatoState => ({ articulation: 'pluck', press: previous })

describe('nextLegato', () => {
  it.each([
    ['a higher fret under another finger', press(3, 'Index'), press(5, 'Ring'), 'hammer'],
    ['a lower fret under another finger', press(5, 'Ring'), press(3, 'Index'), 'pull'],
    ['another fret under the same finger', press(3, 'Index'), press(5, 'Index'), 'slide'],
    ['the same fret again', press(3, 'Index'), press(3, 'Index'), 'pluck'],
    ['a note on another string', press(3, 'Index'), press(5, 'Ring', 2), 'pluck'],
    ['a jump beyond the hand', press(1, 'Index'), press(9, 'Ring'), 'pluck'],
    ['a fret after its open string', open(), press(3, 'Ring'), 'hammer'],
    ['an open string after its fret', press(3, 'Ring'), open(), 'pull'],
    ['the same open string again', open(), open(), 'pluck']
  ])('plays %s as %s', (_, previous, next, articulation) => {
    expect(nextLegato(after(previous), next, 0.2).articulation).toBe(articulation)
  })

  it('plucks a note that does not follow quickly', () => {
    expect(nextLegato(after(press(3, 'Index')), press(5, 'Ring'), 1).articulation).toBe('pluck')
  })

  it('plucks the note after a legato one, so the plucking hand keeps working', () => {
    const hammered = nextLegato(after(press(3, 'Index')), press(5, 'Ring'), 0.2)

    expect(nextLegato(hammered, press(3, 'Index'), 0.2).articulation).toBe('pluck')
  })

  it('remembers the finger a pull off leaves', () => {
    expect(nextLegato(after(press(5, 'Ring')), press(3, 'Index'), 0.2).releasedFinger).toBe('Ring')
  })
})

describe('strikeArc', () => {
  it('leaves from the string, peaks halfway and lands again', () => {
    expect(strikeArc(0, 0.1)).toBe(0)
    expect(strikeArc(0.05, 0.1)).toBeCloseTo(1)
    expect(strikeArc(0.1, 0.1)).toBeCloseTo(0)
    expect(strikeArc(1, 0.1)).toBeCloseTo(0)
  })
})
