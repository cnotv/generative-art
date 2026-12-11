import { describe, expect, it } from 'vitest'
import {
  fretDistanceFromNut,
  fretPositionForNote,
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

describe('fretPositionForNote', () => {
  it('plays an open string at fret 0', () => {
    expect(fretPositionForNote(33, STANDARD_TUNING)).toEqual({ stringIndex: 1, fret: 0 })
  })

  it('stays on the highest string the note reaches', () => {
    expect(fretPositionForNote(41, STANDARD_TUNING)).toEqual({ stringIndex: 2, fret: 3 })
  })

  it('clamps a note below the tuning to the open low string', () => {
    expect(fretPositionForNote(26, STANDARD_TUNING)).toEqual({ stringIndex: 0, fret: 0 })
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
