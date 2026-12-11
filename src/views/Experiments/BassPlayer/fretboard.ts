import type { FretPosition, SoundingBassNote } from './types'

const SEMITONES_PER_OCTAVE = 12
const MIDI_OCTAVE_OFFSET = 1
const NOTE_LETTER_SEMITONES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
const NOTE_NAME_PATTERN = /^([a-g])([#bs])?(-?\d+)?$/i
const DEFAULT_OCTAVE = 3

/**
 * Reads a Strudel note, either a MIDI number or a name such as `d2`, `bb1` or `f#3`.
 * @param note - The hap's `note` value
 * @returns The MIDI note number, or null when it is neither
 */
export const noteToMidi = (note: unknown): number | null => {
  if (typeof note === 'number') return Number.isFinite(note) ? note : null
  if (typeof note !== 'string') return null
  const match = NOTE_NAME_PATTERN.exec(note.trim())
  if (!match) return null
  const [, letter, accidental, octave] = match
  const accidentalShift = accidental === 'b' ? -1 : accidental ? 1 : 0
  const octaveNumber = octave === undefined ? DEFAULT_OCTAVE : Number(octave)
  return (
    (octaveNumber + MIDI_OCTAVE_OFFSET) * SEMITONES_PER_OCTAVE +
    NOTE_LETTER_SEMITONES[letter.toLowerCase()] +
    accidentalShift
  )
}

/**
 * Where a bassist stops a note: on the highest string whose open note is not above it, so
 * the hand stays near the nut, and on the lowest string at fret 0 for a note below the tuning.
 * @param midiNote - The note to play
 * @param openStringNotes - Each string's open MIDI note, lowest first
 * @returns The string and fret
 */
export const fretPositionForNote = (
  midiNote: number,
  openStringNotes: readonly number[]
): FretPosition => {
  const stringIndex = openStringNotes.reduce(
    (chosen, openNote, index) => (openNote <= midiNote ? index : chosen),
    0
  )
  return {
    stringIndex,
    fret: Math.max(0, Math.round(midiNote - openStringNotes[stringIndex]))
  }
}

/**
 * How far a fret sits from the nut, by the equal temperament rule every fretted
 * instrument follows: each fret shortens the sounding string by a twelfth root of two.
 * @param fret - The fret number, 0 being the nut
 * @param scaleLength - Nut to bridge distance
 * @returns Distance from the nut along the neck
 */
export const fretDistanceFromNut = (fret: number, scaleLength: number): number =>
  scaleLength * (1 - 2 ** (-fret / SEMITONES_PER_OCTAVE))

type StrudelHapShape = {
  value?: { note?: unknown; n?: unknown; s?: unknown }
  whole?: { begin?: unknown; end?: unknown }
}

const isHapShape = (hap: unknown): hap is StrudelHapShape => typeof hap === 'object' && hap !== null

/**
 * The bass notes sounding at a moment, read off Strudel's untyped haps. A song names the
 * sound its bass line plays on, since that alone tells the bass from a guitar doubling it.
 * @param haps - The haps the Strudel drawer reports as active
 * @param cycle - The playback position, in cycles
 * @param bassSound - The sound the song's bass is played on
 * @returns Every bass note sounding, lowest first
 */
export const readSoundingBassNotes = (
  haps: readonly unknown[],
  cycle: number,
  bassSound: string
): SoundingBassNote[] =>
  haps
    .filter(isHapShape)
    .filter((hap) => hap.value?.s === bassSound)
    .flatMap((hap) => {
      const midiNote = noteToMidi(hap.value?.note ?? hap.value?.n)
      const begin = Number(hap.whole?.begin)
      const end = Number(hap.whole?.end)
      if (midiNote === null || !Number.isFinite(begin) || !(end > begin)) return []
      return [{ midiNote, progress: Math.min(1, Math.max(0, (cycle - begin) / (end - begin))) }]
    })
    .toSorted((first, second) => first.midiNote - second.midiNote)
