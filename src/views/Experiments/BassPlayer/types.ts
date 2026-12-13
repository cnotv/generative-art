import type * as THREE from 'three'

/** One rock, funk or jazz song the view offers, and the sound its bass line is played on. */
export type BassSong = {
  id: string
  bassSound: string
  /** The right hand slaps and pops this song rather than plucking it. */
  isSlap?: boolean
}

/** A slap bass stroke: the thumb striking a low string or the index popping a high one. */
export type SlapStroke = 'thumb' | 'pop'

/** Where a note is stopped on the neck: string index from the lowest (0) and the fret. */
export type FretPosition = {
  stringIndex: number
  fret: number
}

export type FrettingFinger = 'Index' | 'Middle' | 'Ring' | 'Pinky'

/** A finger stopping a string at a fret. */
export type FretPress = FretPosition & { finger: FrettingFinger }

/** Any digit the arm solver can aim: the four fretting fingers and the thumb. */
export type HandDigit = FrettingFinger | 'Thumb'

/**
 * A fingertip and where it should land, in the bass's own space. A lead with a knuckle point
 * places the hand by that knuckle rather than by the tip.
 */
export type FingerTarget = {
  finger: HandDigit
  point: THREE.Vector3
  knuckle?: THREE.Vector3
  /** A fretting finger with no string of its own to hold, which follows the pressing one. */
  isResting?: boolean
}

/** How the fretting hand touches the strings this frame. */
export type FretTouch = { isDamped?: boolean; vibrato?: number }

/** A point on the neck: distance from the nut as a share of the scale length, and the string. */
export type NeckPoint = [number, number]

/** Where a real bassist's fretting hand is while one note is held. */
export type HandPosition = {
  finger: FrettingFinger
  /** The knuckle of the pressing finger. */
  knuckle: NeckPoint
  /** The four fingertips, index first. */
  tips: NeckPoint[]
}

/** Where an entry of the measured hands came from, and how far it can be trusted. */
export type HandPositionSource =
  | {
      kind: 'measured'
      grade: 'A' | 'B' | 'C'
      events: number
      videos: number
      fingerSource: 'landmarks' | 'landmarks+eye' | 'eye'
      frame: { video: string; time: number }
    }
  | { kind: 'derived'; from: string; method: string }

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
  /** How long the note lasts, in cycles. */
  cycles: number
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
   * Writes a measured neck point over the board, in the bass's own space.
   * @param point - The distance from the nut and the string
   * @param target - Written with the point
   */
  neckPoint: (point: NeckPoint, target: THREE.Vector3) => THREE.Vector3
  /**
   * Writes where a knuckle sits for a measured neck point. Off the board it keeps a real neck's
   * distance from its string, since this bass's strings sit closer than a hand is wide.
   * @param point - The knuckle, as measured
   * @param stringIndex - The string the finger presses
   * @param target - Written with the point
   */
  knucklePoint: (point: NeckPoint, stringIndex: number, target: THREE.Vector3) => THREE.Vector3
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

/** One joint of a VRM file's humanoid map: what it is and the node that is it. */
export type VrmHumanBone = { humanBone: string; node: THREE.Object3D }

/** Where a bone of the built-in character rests, in world space. */
export type RestBone = { position: THREE.Vector3; orientation: THREE.Quaternion }
