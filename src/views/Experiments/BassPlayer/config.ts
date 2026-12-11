import type { SetupConfig } from '@webgamekit/threejs'
import type { CoordinateTuple } from '@webgamekit/animation'
import type { HandPoseDefinition } from '@webgamekit/rig'
import type { BassSong } from './types'

export const CHARACTER_MODEL_PATH = 'character2.fbx'
export const CHARACTER_SCALE = 0.038

/** Where the camera aims: the bass, at the character's belly. */
export const VIEW_TARGET: CoordinateTuple = [0, 3.4, 0]

export const SETUP_CONFIG: SetupConfig = {
  scene: { backgroundColor: 0x2b2838 },
  camera: { position: [1.6, 4.2, 9.5], fov: 50, lookAt: VIEW_TARGET },
  ground: { size: 60, color: 0x4a4458 },
  sky: false,
  lights: {
    ambient: { color: 0xe8e0f4, intensity: 1.6 },
    directional: {
      color: 0xffe9d6,
      intensity: 2,
      position: [5, 12, 9],
      castShadow: true,
      shadow: { radius: 3, bias: -0.0004 }
    }
  }
}

/**
 * The rock songs of `@webgamekit/strudel-editor`, each with the sound its bass line plays on:
 * the guitar often doubles the riff on the same notes, so the sound is what tells them apart.
 */
export const BASS_SONGS: BassSong[] = [
  { id: 'dust-and-diesel', bassSound: 'gm_electric_bass_pick' },
  { id: 'sun-bleached', bassSound: 'fuzzbass' },
  { id: 'rust-and-rain', bassSound: 'sawtooth' },
  { id: 'paper-skies', bassSound: 'grungebass_note' }
]
export const DEFAULT_SONG_ID = 'dust-and-diesel'

/** Standard four string tuning, E1 A1 D2 G2, lowest string first. */
export const OPEN_STRING_NOTES = [28, 33, 38, 43]
export const BEATS_PER_CYCLE = 4

/** The bass's overall length, as a fraction of the character's height. */
export const BASS_LENGTH_TO_HEIGHT = 0.55

/**
 * The bass is built one unit long along +X, from the body's centre to the headstock tip,
 * with the strings facing +Z. Every size below is in that unit.
 */
export const BASS_DIMENSIONS = {
  bodyLength: 0.4,
  bodyWidth: 0.3,
  bodyThickness: 0.05,
  neckStart: 0.12,
  nutX: 0.84,
  bridgeX: -0.12,
  neckWidth: 0.05,
  neckThickness: 0.03,
  fretboardThickness: 0.006,
  headstockLength: 0.16,
  headstockWidth: 0.07,
  stringSpacing: 0.011,
  stringRadius: 0.0012,
  stringHeight: 0.006,
  fretCount: 20,
  fretWidth: 0.003,
  pickupX: 0.01,
  pickupLength: 0.035
}

export const BASS_COLORS = {
  body: 0xc98a9a,
  neck: 0xe3c9a0,
  fretboard: 0x5a4636,
  fret: 0xd8d4cc,
  hardware: 0x34303c,
  string: 0xd8d4cc,
  activeString: 0xfff1b8
}

/** Where the bass hangs on the body, in the spine bone's world frame at rest, in character heights. */
export const BASS_HOLD_OFFSET: CoordinateTuple = [-0.12, -0.1, 0.09]
/** The neck rises toward the left hand, and swings forward so the arm can reach the nut, in radians. */
export const BASS_NECK_TILT = 0.45
export const BASS_NECK_YAW = -0.15
export const BASS_HOLD_BONE = 'mixamorigSpine'

/**
 * First guesses for where each wrist sits relative to the fingertip that plays, in the bass's
 * own unit: the fretting wrist hangs behind and below the neck, the plucking wrist rests above
 * the strings. The solver refines them every frame until the fingertip lands on its point.
 */
export const FRET_WRIST_OFFSET: CoordinateTuple = [-0.02, -0.07, -0.03]
export const PLUCK_WRIST_OFFSET: CoordinateTuple = [0.04, 0.09, 0.05]
/** How far the wrist may drift from its first guess before the target counts as out of reach. */
export const WRIST_OFFSET_LIMIT = 0.3
/** Arm solve and fingertip measure rounds per frame; the wrist correction carries over frames. */
export const FINGERTIP_SOLVE_ROUNDS = 3

/**
 * Which way the back of each hand points, from wrist to knuckles, in the bass's own space:
 * the fretting hand comes up from under the neck, the plucking hand hangs down over the strings.
 */
export const FRET_HAND_DIRECTION: CoordinateTuple = [0, 1, 0.5]
export const PLUCK_HAND_DIRECTION: CoordinateTuple = [0.2, -1, -0.3]
/**
 * Which way each hand's resting fingers curl, in the bass's own space: the fretting fingers come
 * up from under the neck and curl forward onto the board, the plucking fingers curl into the bass top.
 */
export const FRET_CURL_DIRECTION: CoordinateTuple = [0, -0.45, 0.9]
export const PLUCK_CURL_DIRECTION: CoordinateTuple = [0, 0, -1]
export const HAND_DIRECTION_BONE = 'Middle1'
export const HAND_DIRECTION_BONE_FINGER = 'Middle'

/** How far an idle fretting fingertip hovers off the board, in the bass's unit. */
export const FRET_HOVER_LIFT = 0.015
/** How far the plucking fingertip sweeps across its string, either side, in the bass's unit. */
export const PLUCK_DEPTH = 0.012
/** How much of a note the pluck stroke takes before the finger rests on the next string. */
export const PLUCK_STROKE_FRACTION = 0.35
/** Bassists alternate two fingers, one note each. */
export const PLUCK_FINGERS = ['Index', 'Middle'] as const
/** How quickly the fretting hand slides to a new fret, per second. */
export const FRET_HAND_SPEED = 14

/** Elbow hints, in character heights from the character's own position. */
export const LEFT_ELBOW_POLE: CoordinateTuple = [0.35, 0.55, -0.25]
export const RIGHT_ELBOW_POLE: CoordinateTuple = [-0.35, 0.55, -0.1]

export const LEFT_HAND_BONE = 'mixamorigLeftHand'
export const RIGHT_HAND_BONE = 'mixamorigRightHand'
export const NECK_BONE = 'mixamorigNeck'
export const SPINE_BONE = 'mixamorigSpine1'

/** Head nod and body sway on the beat, in radians. */
export const HEAD_NOD_ANGLE = 0.12
export const SPINE_SWAY_ANGLE = 0.04

/** The fretting hand closes round the neck; the plucking hand points two fingers. */
export const FRET_HAND_POSE: HandPoseDefinition = {
  thumb: [0.4, 0.3, 0.2],
  index: [0.9, 0.8, 0.5],
  middle: [0.9, 0.8, 0.5],
  ring: [0.9, 0.8, 0.5],
  pinky: [0.9, 0.8, 0.5]
}
export const PLUCK_HAND_POSE: HandPoseDefinition = {
  thumb: [0.7, 0.6, 0.5],
  index: [0.4, 0.4, 0.2],
  middle: [0.4, 0.4, 0.2],
  ring: [1.2, 1.1, 0.9],
  pinky: [1.1, 1.0, 0.8]
}
