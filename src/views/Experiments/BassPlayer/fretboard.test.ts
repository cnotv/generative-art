import { describe, expect, it } from 'vitest'
import {
  fretDistanceFromNut,
  fingeringForNotes,
  noteToMidi,
  readSoundingBassNotes
} from './fretboard'

const STANDARD_TUNING = [28, 33, 38, 43]

describe('noteToMidi', () => {
  it.each([
    ['e1', 28],
    ['d2', 38],
    ['bb1', 34],
    ['f#3', 54],
    ['ab2', 44],
    [40, 40]
  ])('reads %s as %i', (note, midiNote) => {
    expect(noteToMidi(note)).toBe(midiNote)
  })

  it('rejects what is not a note', () => {
    expect(noteToMidi('x')).toBeNull()
    expect(noteToMidi(undefined)).toBeNull()
  })
})

describe('fingeringForNotes', () => {
  it.each([
    ['an open string', [33], { stringIndex: 1, fret: 0 }],
    ['the highest string the note reaches', [41], { stringIndex: 2, fret: 3 }],
    ['a note below the tuning, open on the low string', [26], { stringIndex: 0, fret: 0 }]
  ])('places %s', (_, midiNotes, position) => {
    expect(fingeringForNotes(midiNotes, STANDARD_TUNING, 1).positions).toEqual([position])
  })

  it('needs no finger for an open string and keeps the hand where it was', () => {
    const fingering = fingeringForNotes([33], STANDARD_TUNING, 5)

    expect(fingering.presses).toEqual([])
    expect(fingering.anchorFret).toBe(5)
  })

  it('anchors the index on a single fretted note', () => {
    expect(fingeringForNotes([41], STANDARD_TUNING, 1)).toEqual({
      anchorFret: 3,
      positions: [{ stringIndex: 2, fret: 3 }],
      presses: [{ stringIndex: 2, fret: 3, finger: 'Index' }]
    })
  })

  it('frets a power chord one finger per fret, each note on its own string', () => {
    const fingering = fingeringForNotes([48, 41], STANDARD_TUNING, 1)

    expect(fingering.anchorFret).toBe(3)
    expect(fingering.presses).toEqual([
      { stringIndex: 2, fret: 3, finger: 'Index' },
      { stringIndex: 3, fret: 5, finger: 'Ring' }
    ])
  })

  it('lets a chord note ring open when its string is free', () => {
    const { positions, presses } = fingeringForNotes([38, 45], STANDARD_TUNING, 1)

    expect(positions).toEqual([
      { stringIndex: 2, fret: 0 },
      { stringIndex: 3, fret: 2 }
    ])
    expect(presses).toEqual([{ stringIndex: 3, fret: 2, finger: 'Index' }])
  })

  it('stretches the pinky to a fret beyond its reach', () => {
    const { presses } = fingeringForNotes([34, 48], STANDARD_TUNING, 1)

    expect(presses.map(({ finger }) => finger)).toEqual(['Index', 'Pinky'])
  })
})

describe('fretDistanceFromNut', () => {
  it('puts the twelfth fret halfway along the string', () => {
    expect(fretDistanceFromNut(12, 1)).toBeCloseTo(0.5)
    expect(fretDistanceFromNut(0, 1)).toBe(0)
  })
})

describe('readSoundingBassNotes', () => {
  const bassHap = { value: { note: 'd2', s: 'fuzzbass' }, whole: { begin: 1, end: 1.5 } }
  const guitarHap = { value: { note: 'd2', s: 'stoner_chord' }, whole: { begin: 1, end: 1.5 } }

  it('keeps only the song bass sound, with its progress through the note', () => {
    expect(readSoundingBassNotes([bassHap, guitarHap, null], 1.25, 'fuzzbass')).toEqual([
      { midiNote: 38, progress: 0.5 }
    ])
  })
})
