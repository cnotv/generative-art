import { ACCENT_LATE_WINDOW_CYCLES, KICK_ACCENT, OTHER_ACCENT } from './config'
import type {
  AudioAccent,
  Fingering,
  FretPosition,
  FrettingFinger,
  HandPosition,
  NeckPoint,
  SoundingBassNote
} from './types'

const SEMITONES_PER_OCTAVE = 12
const MIDI_OCTAVE_OFFSET = 1
const NOTE_LETTER_SEMITONES: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
const NOTE_NAME_PATTERN = /^([a-g])([#bs])?(-?\d+)?$/i
const DEFAULT_OCTAVE = 3
const KICK_SOUND_PATTERN = /(?:^|_)bd$|kick/i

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

const FRETTING_FINGERS: FrettingFinger[] = ['Index', 'Middle', 'Ring', 'Pinky']

const placeOnFreeString = (
  placed: FretPosition[],
  midiNote: number,
  openStringNotes: readonly number[]
): FretPosition[] => {
  const freeStrings = openStringNotes
    .map((openNote, stringIndex) => ({ openNote, stringIndex }))
    .filter(({ stringIndex }) => !placed.some((position) => position.stringIndex === stringIndex))
  const chosen = freeStrings.findLast(({ openNote }) => openNote <= midiNote) ?? freeStrings[0]
  if (!chosen) return placed
  return [
    ...placed,
    { stringIndex: chosen.stringIndex, fret: Math.max(0, Math.round(midiNote - chosen.openNote)) }
  ]
}

/**
 * How a bassist frets the notes sounding together. Each note goes on the highest free string
 * whose open note is not above it, which keeps the hand near the nut; a note below the tuning
 * is played on the lowest free string, open. The lowest fretted note takes the finger the
 * measured bassist pressed it with and the hand is anchored a fret per finger behind it; other
 * notes take the finger their fret falls under. Open strings need no finger, and the hand stays
 * where it was when nothing is fretted.
 * @param midiNotes - The notes sounding, in any order
 * @param openStringNotes - Each string's open MIDI note, lowest first
 * @param previousAnchorFret - Where the index finger was, kept when nothing is fretted
 * @param measured - The measured hands, keyed `string:fret`
 * @returns The fret the index finger anchors on, every note's string and fret, and the presses
 */
export const fingeringForNotes = (
  midiNotes: readonly number[],
  openStringNotes: readonly number[],
  previousAnchorFret: number,
  measured: Record<string, HandPosition>
): Fingering => {
  const positions = midiNotes
    .toSorted((first, second) => first - second)
    .reduce<
      FretPosition[]
    >((placed, midiNote) => placeOnFreeString(placed, midiNote, openStringNotes), [])
  const lead = positions.find((position) => position.fret > 0)
  if (!lead) return { anchorFret: previousAnchorFret, positions, presses: [] }
  const leadSlot = FRETTING_FINGERS.indexOf(handPositionFor(lead, measured).finger)
  const anchorFret = Math.max(1, lead.fret - leadSlot)
  const presses = positions
    .filter((position) => position.fret > 0)
    .map((position) => {
      const slot = position === lead ? leadSlot : position.fret - anchorFret
      return {
        ...position,
        finger: FRETTING_FINGERS[Math.min(FRETTING_FINGERS.length - 1, Math.max(0, slot))]
      }
    })
  return { anchorFret, positions, presses }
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

/**
 * The measured hand for a note. A note never filmed borrows the hand of the nearest measured
 * fret on the nearest measured string, slid along and across by the difference.
 * @param position - The string and fret
 * @param measured - The measured hands, keyed `string:fret`
 * @returns The hand for that note
 */
export const handPositionFor = (
  position: FretPosition,
  measured: Record<string, HandPosition>
): HandPosition => {
  const [nearest] = Object.entries(measured)
    .map(([key, hand]) => {
      const [stringIndex, fret] = key.split(':').map(Number)
      return { stringIndex, fret, hand }
    })
    .toSorted(
      (first, second) =>
        Math.abs(first.stringIndex - position.stringIndex) -
          Math.abs(second.stringIndex - position.stringIndex) ||
        Math.abs(first.fret - position.fret) - Math.abs(second.fret - position.fret)
    )
  const along = fretDistanceFromNut(position.fret, 1) - fretDistanceFromNut(nearest.fret, 1)
  const across = position.stringIndex - nearest.stringIndex
  if (along === 0 && across === 0) return nearest.hand
  const slide = ([x, string]: NeckPoint): NeckPoint => [x + along, string + across]
  return {
    finger: nearest.hand.finger,
    knuckle: slide(nearest.hand.knuckle),
    tips: nearest.hand.tips.map(slide)
  }
}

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
      const progress = Math.min(1, Math.max(0, (cycle - begin) / (end - begin)))
      return [{ midiNote, progress, cycles: end - begin }]
    })
    .toSorted((first, second) => first.midiNote - second.midiNote)

const accentOfHap = (hap: StrudelHapShape): number => {
  const sound = String(hap.value?.s ?? '').split(':')[0]
  return KICK_SOUND_PATTERN.test(sound) ? KICK_ACCENT : OTHER_ACCENT
}

/**
 * How hard the whole mix hits: the strongest sound that started since the last one counted, the
 * kick weighted above the rest. A hap's own gain is left out: songs scale whole stacks down to
 * mix them, so it says little about how hard a hit lands. Strudel reports haps on its own frame, which can land after
 * ours, so a sound is matched by its start against the last start counted, not against our last
 * frame, and one that started too long ago is ignored rather than counted late.
 * @param haps - The haps the Strudel drawer reports as active, from every instrument
 * @param countedUntil - The latest start already counted, in cycles
 * @param cycle - The playback position now, in cycles
 * @returns The accent, from 0 for nothing new to 1 for a full kick, and the latest start
 * now counted
 */
export const readAudioAccent = (
  haps: readonly unknown[],
  countedUntil: number,
  cycle: number
): AudioAccent =>
  haps
    .filter(isHapShape)
    .filter((hap) => {
      const begin = Number(hap.whole?.begin)
      return (
        begin > countedUntil &&
        begin <= cycle &&
        begin > cycle - ACCENT_LATE_WINDOW_CYCLES &&
        Number(hap.whole?.end) > begin
      )
    })
    .reduce(
      (strongest, hap) => ({
        accent: Math.max(strongest.accent, accentOfHap(hap)),
        countedUntil: Math.max(strongest.countedUntil, Number(hap.whole?.begin))
      }),
      { accent: 0, countedUntil }
    )
