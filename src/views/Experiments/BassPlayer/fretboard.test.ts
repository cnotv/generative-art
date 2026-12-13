import { describe, expect, it } from 'vitest'
import {
  accentWeights,
  fretDistanceFromNut,
  fingeringForNotes,
  handPositionFor,
  noteToMidi,
  readAudioAccent,
  readSoundingNotes
} from './fretboard'
import { HAND_POSITION_SOURCES, HAND_POSITIONS } from './handPositions'
import type { HandPosition } from './types'

const STANDARD_TUNING = [28, 33, 38, 43]
/** One measured hand, on the index, which every other note borrows. */
const INDEX_HAND: Record<string, HandPosition> = {
  '2:3': { finger: 'Index', knuckle: [0.2, 4], tips: [[0.15, 2]] }
}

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
    expect(fingeringForNotes(midiNotes, STANDARD_TUNING, 1, INDEX_HAND).positions).toEqual([
      position
    ])
  })

  it('needs no finger for an open string and keeps the hand where it was', () => {
    const fingering = fingeringForNotes([33], STANDARD_TUNING, 5, INDEX_HAND)

    expect(fingering.presses).toEqual([])
    expect(fingering.anchorFret).toBe(5)
  })

  it('anchors the index on a single fretted note', () => {
    expect(fingeringForNotes([41], STANDARD_TUNING, 1, INDEX_HAND)).toEqual({
      anchorFret: 3,
      positions: [{ stringIndex: 2, fret: 3 }],
      presses: [{ stringIndex: 2, fret: 3, finger: 'Index' }]
    })
  })

  it('presses with the finger the measured hand used, the hand anchored behind it', () => {
    const ringHand: Record<string, HandPosition> = {
      '2:3': { finger: 'Ring', knuckle: [0.2, 4], tips: [[0.15, 2]] }
    }

    const fingering = fingeringForNotes([41], STANDARD_TUNING, 1, ringHand)

    expect(fingering.presses).toEqual([{ stringIndex: 2, fret: 3, finger: 'Ring' }])
    expect(fingering.anchorFret).toBe(1)
  })

  it('frets a power chord one finger per fret, each note on its own string', () => {
    const fingering = fingeringForNotes([48, 41], STANDARD_TUNING, 1, INDEX_HAND)

    expect(fingering.anchorFret).toBe(3)
    expect(fingering.presses).toEqual([
      { stringIndex: 2, fret: 3, finger: 'Index' },
      { stringIndex: 3, fret: 5, finger: 'Ring' }
    ])
  })

  it('lets a chord note ring open when its string is free', () => {
    const { positions, presses } = fingeringForNotes([38, 45], STANDARD_TUNING, 1, INDEX_HAND)

    expect(positions).toEqual([
      { stringIndex: 2, fret: 0 },
      { stringIndex: 3, fret: 2 }
    ])
    expect(presses).toEqual([{ stringIndex: 3, fret: 2, finger: 'Index' }])
  })

  it('stretches the pinky to a fret beyond its reach', () => {
    const { presses } = fingeringForNotes([34, 48], STANDARD_TUNING, 1, INDEX_HAND)

    expect(presses.map(({ finger }) => finger)).toEqual(['Index', 'Pinky'])
  })
})

describe('fretDistanceFromNut', () => {
  it('puts the twelfth fret halfway along the string', () => {
    expect(fretDistanceFromNut(12, 1)).toBeCloseTo(0.5)
    expect(fretDistanceFromNut(0, 1)).toBe(0)
  })
})

describe('readSoundingNotes', () => {
  const bassHap = { value: { note: 'd2', s: 'fuzzbass' }, whole: { begin: 1, end: 1.5 } }
  const guitarHap = { value: { note: 'd2', s: 'stoner_chord' }, whole: { begin: 1, end: 1.5 } }
  const muteHap = { value: { note: 'a2', s: 'stoner_mute:1' }, whole: { begin: 1, end: 1.5 } }

  it('keeps only the part sounds, with its progress through the note', () => {
    expect(readSoundingNotes([bassHap, guitarHap, null], 1.25, ['fuzzbass'])).toEqual([
      { midiNote: 38, progress: 0.5, cycles: 0.5 }
    ])
  })

  it('reads every sound of a part, sample index or not, lowest first', () => {
    expect(
      readSoundingNotes([muteHap, guitarHap, bassHap], 1.25, ['stoner_chord', 'stoner_mute'])
    ).toEqual([
      { midiNote: 38, progress: 0.5, cycles: 0.5 },
      { midiNote: 45, progress: 0.5, cycles: 0.5 }
    ])
  })
})

describe('readAudioAccent', () => {
  const weights = accentWeights(
    {
      pitch: 0,
      roll: 0,
      yaw: 0,
      spine: 0,
      knees: 0,
      frequency: 1,
      ownWeight: 0.8,
      kickWeight: 1,
      otherWeight: 0.35
    },
    (sound) => sound === 'fuzzbass'
  )
  const hap = (s: string, begin: number, end: number) => ({
    value: { s },
    whole: { begin, end }
  })

  it.each([
    ['a kick that just started', [hap('bd', 1, 1.0625)], 1],
    ['a sampled kit kick', [hap('linndrum_bd', 1, 1.25)], 1],
    ['a snare that just started', [hap('sd', 1, 1.25)], 0.35],
    ['the player own part, at its own weight', [hap('fuzzbass', 1, 1.25)], 0.8],
    ['a kick that began before the last frame', [hap('bd', 0.9, 1.15)], 0],
    [
      'a kick and a snare together, the strongest wins',
      [hap('sd', 1, 1.25), hap('bd', 1, 1.25)],
      1
    ],
    ['nothing playing', [], 0]
  ])('weighs %s', (_label, haps, expected) => {
    // Arrange
    const countedUntil = 0.99
    const cycle = 1.01

    // Act
    const { accent } = readAudioAccent(haps, countedUntil, cycle, weights)

    // Assert
    expect(accent).toBeCloseTo(expected)
  })

  it('counts a kick reported a frame late, once', () => {
    // Arrange
    const kick = [hap('bd', 1, 1.25)]

    // Act
    const late = readAudioAccent(kick, 0.99, 1.02, weights)
    const again = readAudioAccent(kick, late.countedUntil, 1.04, weights)

    // Assert
    expect(late).toEqual({ accent: 1, countedUntil: 1 })
    expect(again.accent).toBe(0)
  })

  it('ignores a sound that started too long ago to nod to', () => {
    // Arrange
    const kick = [hap('bd', 1, 1.25)]

    // Act
    const { accent } = readAudioAccent(kick, 0, 1.2)

    // Assert
    expect(accent).toBe(0)
  })
})

describe('handPositionFor', () => {
  const measured: Record<string, HandPosition> = {
    '1:3': { finger: 'Ring', knuckle: [0.2, 3], tips: [[0.1, 1]] },
    '1:7': { finger: 'Index', knuckle: [0.4, 3], tips: [[0.3, 1]] }
  }

  it('returns the measured hand for a measured note', () => {
    expect(handPositionFor({ stringIndex: 1, fret: 3 }, measured)).toEqual(measured['1:3'])
  })

  it('slides the nearest measured hand on that string along to an unmeasured fret', () => {
    const shift = fretDistanceFromNut(8, 1) - fretDistanceFromNut(7, 1)

    const position = handPositionFor({ stringIndex: 1, fret: 8 }, measured)

    expect(position.finger).toBe('Index')
    expect(position.knuckle).toEqual([0.4 + shift, 3])
    expect(position.tips).toEqual([[0.3 + shift, 1]])
  })

  it('moves a hand across from the nearest string when its own was never measured', () => {
    expect(handPositionFor({ stringIndex: 3, fret: 3 }, measured).knuckle).toEqual([0.2, 5])
  })
})

describe('HAND_POSITIONS', () => {
  const lowNotes = [0, 1, 2, 3].flatMap((stringIndex) =>
    [1, 2, 3, 4].map((fret) => `${stringIndex}:${fret}`)
  )

  it('has a measured or derived hand for every note from the first to the fourth fret', () => {
    expect(lowNotes.filter((key) => !(key in HAND_POSITIONS))).toEqual([])
  })

  it('says where the hand of every one of those notes came from', () => {
    expect(Object.keys(HAND_POSITION_SOURCES)).toEqual(lowNotes)
  })

  const derived = Object.entries(HAND_POSITION_SOURCES).flatMap(([key, source]) =>
    source.kind === 'derived' ? [[key, source.from] as const] : []
  )

  it.each(derived)('derives %s from the measured hand of %s', (key, from) => {
    const [stringIndex, fret] = key.split(':').map(Number)

    const hand = handPositionFor({ stringIndex, fret }, { [from]: HAND_POSITIONS[from] })

    expect(HAND_POSITION_SOURCES[from].kind).toBe('measured')
    expect(HAND_POSITIONS[key].finger).toBe(hand.finger)
    const points = ({ knuckle, tips }: HandPosition) => [knuckle, ...tips].flat()
    points(HAND_POSITIONS[key]).forEach((value, index) =>
      expect(value).toBeCloseTo(points(hand)[index])
    )
  })

  it.each(Object.entries(HAND_POSITIONS))(
    'puts the pressing fingertip of %s on it',
    (key, hand) => {
      const [stringIndex, fret] = key.split(':').map(Number)
      const slot = ['Index', 'Middle', 'Ring', 'Pinky'].indexOf(hand.finger)

      const [along, across] = hand.tips[slot]

      expect(along).toBeGreaterThan(fretDistanceFromNut(fret - 1.6, 1))
      expect(along).toBeLessThan(fretDistanceFromNut(fret + 0.6, 1))
      // The finger presses with its last segment, so the tip hangs past the string, toward E.
      expect(across).toBeGreaterThan(stringIndex - 1.6)
      expect(across).toBeLessThan(stringIndex + 0.8)
    }
  )
})
