import type * as THREE from 'three'

/** One rock, funk or jazz song the view offers, and the sound its bass line is played on. */
export type BassSong = {
  id: string
  bassSound: string
}

/** Where a note is stopped on the neck: string index from the lowest (0) and the fret. */
export type FretPosition = {
  stringIndex: number
  fret: number
}

export type FrettingFinger = 'Index' | 'Middle' | 'Ring' | 'Pinky'

/** Any digit a hand solver can aim: the four fretting fingers and the thumb. */
export type HandDigit = FrettingFinger | 'Thumb'

/** A finger stopping a string at a fret. */
export type FretPress = FretPosition & { finger: FrettingFinger }

/** How the notes sounding together are fretted. */
export type Fingering = {
  /** The fret the index finger sits on; the other fingers take the three above it. */
  anchorFret: number
  /** Every sounding note's string and fret, open strings included, lowest note first. */
  positions: FretPosition[]
  presses: FretPress[]
}

/** A bass note sounding now, read off a Strudel hap. */
export type SoundingBassNote = {
  midiNote: number
  /** How far through the note playback is, 0 at its onset and 1 at its end. */
  progress: number
}

/** The procedurally built instrument, and the points on it the hands reach for. */
export type BassModel = {
  group: THREE.Group
  strings: THREE.Mesh[]
  /**
   * Writes where a fingertip stops a string at a fret, in the bass's own space.
   * @param position - The string and fret
   * @param target - Written with the point
   */
  fretPoint: (position: FretPosition, target: THREE.Vector3) => THREE.Vector3
  /**
   * Writes where a string is plucked, over the pickup, in the bass's own space.
   * @param stringIndex - The string, from the lowest (0)
   * @param target - Written with the point
   */
  pluckPoint: (stringIndex: number, target: THREE.Vector3) => THREE.Vector3
  /**
   * Writes where the fretting thumb rests on the back of the neck, in the bass's own space.
   * @param fret - The fret the thumb sits behind
   * @param target - Written with the point
   */
  thumbPoint: (fret: number, target: THREE.Vector3) => THREE.Vector3
  dispose: () => void
}

/** How hard the mix hit, and the latest sound start counted toward it, in cycles. */
export type AudioAccent = { accent: number; countedUntil: number }
