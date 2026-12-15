import type * as THREE from 'three'
import type { HandPoseDefinition } from '@webgamekit/rig'
import type { CoordinateTuple } from '@webgamekit/animation'

/** One rock, funk or jazz song the view offers, and the sounds each band member plays. */
export type BandSong = {
  id: string
  bassSound: string
  /** One list of sounds per guitarist, at most two; a guitarist may switch sounds in a song. */
  guitarSounds: string[][]
  hasDrums: boolean
  /** The right hand slaps and pops this song rather than plucking it. */
  isSlap?: boolean
}

/** A slap bass stroke: the thumb striking a low string or the index popping a high one. */
export type SlapStroke = 'thumb' | 'pop'

/** A member of the band: up to two guitarists, one bassist and one drummer. */
export type BandMember = 'guitar1' | 'guitar2' | 'bass' | 'drums'

/** The pieces of the drum kit the drummer strikes. */
export type DrumPiece =
  | 'kick'
  | 'snare'
  | 'hihat'
  | 'highTom'
  | 'lowTom'
  | 'floorTom'
  | 'crash'
  | 'ride'

/** A drum piece struck since the last frame. */
export type DrumHit = { piece: DrumPiece }

/** Which drum pieces started since the last frame, and the latest start counted, in cycles. */
export type DrumHits = { hits: DrumHit[]; countedUntil: number }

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
export type FretTouch = {
  isDamped?: boolean
  vibrato?: number
  /** How the note was reached, when not by a pluck. */
  legato?: LegatoState
  /** Time since the note started. */
  seconds?: number
}

/** How a note is started: plucked, or linked to the one before by the fretting hand alone. */
export type Articulation = 'pluck' | 'hammer' | 'pull' | 'slide'

/** What a linked note does to the fretting hand this frame. */
export type LegatoMotion = {
  isAttackSkipped: boolean
  hammerLift: number
  flick: number
  fingerSpeed?: number
  handSpeed?: number
}

/** A note on the neck and the finger stopping it, none for an open string. */
export type PressedNote = FretPosition & { finger?: FrettingFinger }

/** The last note started and how it was played. */
export type LegatoState = {
  articulation: Articulation
  press?: PressedNote
  /** The finger that held the note before a legato one. */
  releasedFinger?: FrettingFinger
}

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

/** A note sounding now on a stringed instrument, read off a Strudel hap. */
export type SoundingNote = {
  midiNote: number
  /** How far through the note playback is, 0 at its onset and 1 at its end. */
  progress: number
  /** How long the note lasts, in cycles. */
  cycles: number
}

/** The procedurally built bass or guitar, and the points on it the hands reach for. */
export type StringedInstrument = {
  group: THREE.Group
  strings: THREE.Mesh[]
  /** Where the strap is fastened, the horn button and the end pin, in the instrument's own space. */
  strapButtons: [THREE.Vector3, THREE.Vector3]
  /**
   * Writes where a fingertip stops a string at a fret, in the instrument's own space.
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
   * Writes where a string is plucked, over the pickup, in the instrument's own space.
   * @param stringIndex - The string, from the lowest (0)
   * @param target - Written with the point
   */
  pluckPoint: (stringIndex: number, target: THREE.Vector3) => THREE.Vector3
  /**
   * Writes where the fretting thumb rests on the back of the neck, in the instrument's own space.
   * @param fret - The fret the thumb sits behind
   * @param target - Written with the point
   */
  thumbPoint: (fret: number, target: THREE.Vector3) => THREE.Vector3
  dispose: () => void
}

/** How hard the mix hit, and the latest sound start counted toward it, in cycles. */
export type AudioAccent = { accent: number; countedUntil: number }

/** Sizes of a stringed instrument built one unit long, body centre to headstock tip, strings facing +Z. */
export type StringedInstrumentDimensions = {
  stringCount: number
  bodyThickness: number
  bodyBevel: number
  neckStart: number
  nutX: number
  bridgeX: number
  neckWidth: number
  neckThickness: number
  fretboardThickness: number
  stringSpacing: number
  stringRadius: number
  stringHeight: number
  fretCount: number
  fretWidth: number
  neckPickupX: number
  bridgePickupX: number
  pickupLength: number
  pluckX: number
  inlayRadius: number
  tunerRadius: number
  tunerKeyLength: number
}

/** Everything that tells a bass from a guitar: its shape, its sizes, its finish and its tuning. */
export type StringedInstrumentSpec = {
  name: string
  dimensions: StringedInstrumentDimensions
  /** (x, y) points round the body, smoothed through, in the instrument's unit. */
  bodyOutline: [number, number][]
  /** (x, y) points round the headstock, from the nut. */
  headstockOutline: [number, number][]
  tunerX: number[]
  tunerY: number
  inlayFrets: number[]
  controlPlate: { x: number; y: number; length: number; width: number; turn: number }
  knobCount: number
  colors: { body: number; neck: number; fretboard: number; pickup: number }
  strapButtons: { horn: [number, number, number]; endPin: [number, number, number] }
  /** A pickguard cut from this outline over the body, when the instrument has one. */
  pickguardOutline?: [number, number][]
  /** How the two hands hold the instrument: its own grips, and whether the right hand holds a pick. */
  hands: {
    fretPose: HandPoseDefinition
    pluckPose: HandPoseDefinition
    /** First guesses for where each wrist hangs relative to its fingertip, in the instrument's unit. */
    fretWristOffset: [number, number, number]
    pluckWristOffset: [number, number, number]
    /** Where the lead fretting knuckle sits relative to the note it presses. */
    fretKnuckleOffset?: [number, number, number]
    /** The plucking elbow's hint, when it is not the shared one. */
    rightElbowPole?: CoordinateTuple
    usesPick: boolean
  }
  /** Each string's open MIDI note, lowest first. */
  openStringNotes: number[]
  /** The instrument's overall length, as a fraction of the character's height. */
  lengthToHeight: number
  /** Where it hangs on the body, in the chest bone's frame at rest, in character heights. */
  holdOffset: CoordinateTuple
}

/** The parts of a Strudel hap the view reads; everything else on it is left alone. */
export type StrudelHapShape = {
  value?: { note?: unknown; n?: unknown; s?: unknown }
  whole?: { begin?: unknown; end?: unknown }
}

/** The procedurally built drum kit, and where on it each stick lands. */
export type DrumKitModel = {
  group: THREE.Group
  /**
   * Writes where a stick strikes a piece, in world space.
   * @param piece - The piece struck
   * @param target - Written with the point
   */
  hitPoint: (piece: Exclude<DrumPiece, 'kick'>, target: THREE.Vector3) => THREE.Vector3
  /** Sets a struck cymbal rocking; drums stay put. */
  ring: (piece: Exclude<DrumPiece, 'kick'>) => void
  /** Carries the rocking cymbals on by one frame. */
  swingCymbals: (delta: number) => void
  /**
   * Moves the kick pedal's beater and footplate.
   * @param depth - How far the pedal is pressed, from 0 at rest to 1 on the strike
   */
  pressPedal: (depth: number) => void
  dispose: () => void
}

/**
 * How one band member moves to the music: which way the head and spine turn, how fast the
 * follower swings, and how much each kind of sound drives it, so the players never move alike.
 */
export type NodStyle = {
  /** Head turn at a full swing, in radians: forward, tilted to the side, and turned. */
  pitch: number
  roll: number
  yaw: number
  /** The upper spine's forward sway at a full swing, in radians. */
  spine: number
  /** How much of the swing the knees follow, 0 for none. */
  knees: number
  /** The follower's frequency, in swings a second. */
  frequency: number
  /** How hard the player's own part pushes, the kick pushes, and everything else pushes. */
  ownWeight: number
  kickWeight: number
  otherWeight: number
}

/** How a quiet player keeps time: how far into it they are, their foot and their nod. */
export type RestMotion = {
  amount: number
  toeLift: number
  turnOut: number
  nod: number
}

/** What a string player hears and is told in one frame. */
export type PlayFrame = {
  /** How hard the whole mix hit since the last frame, from 0 to 1 */
  accent: number
  /** Seconds since the last frame */
  delta: number
  /** Whether the song is still loading, which holds the waiting pose */
  isWaiting: boolean
  /** Whether the song is slapped rather than plucked */
  isSlap: boolean
  /** How the player keeps time when quiet */
  rest: RestMotion
}

/** One joint of a VRM file's humanoid map: what it is and the node that is it. */
export type VrmHumanBone = { humanBone: string; node: THREE.Object3D }

/** Where a bone of the built-in character rests, in world space. */
export type RestBone = { position: THREE.Vector3; orientation: THREE.Quaternion }

/** Where the band's song is: nothing asked for, on its way, sounding or held. */
export type TransportState = 'stopped' | 'loading' | 'playing' | 'paused'
