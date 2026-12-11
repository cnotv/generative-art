import type * as THREE from 'three'

/** One rock song the view offers, and the sound its bass line is played on. */
export type BassSong = {
  id: string
  bassSound: string
}

/** Where a note is stopped on the neck: string index from the lowest (0) and the fret. */
export type FretPosition = {
  stringIndex: number
  fret: number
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
  dispose: () => void
}
