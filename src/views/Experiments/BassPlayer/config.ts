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
  ground: { size: 60, color: 0x4a4458, position: [0, 0, 0] },
  sky: false,
  lights: {
    ambient: { color: 0xe8e0f4, intensity: 0.4 },
    environment: { intensity: 0.5 },
    directional: {
      color: 0xffe9d6,
      intensity: 0.5,
      position: [5, 12, 9],
      // A dim fill only: the shadows come from the stage lamps themselves.
      castShadow: false
    }
  }
}

/** The stage fades into the dark backdrop: fog in the background colour, from near to far. */
export const STAGE_FADE = { color: 0x2b2838, near: 11, far: 26 }

/**
 * The stage lamps, each a real spotlight with its own model: a row on a truss behind the player
 * and two on a truss above the audience, whose beams are hidden because they would fill the view
 * between the camera and the player; their light still shines. Every lamp sweeps on its own path, x and z in world
 * units at its own speeds in radians a second, so no two move together. A few cast shadows,
 * which keeps the shadow maps within what the GPU can sample at once.
 */
export const STAGE_LAMPS = [
  {
    position: [-7.5, 9, -7],
    color: 0xf4b8c8,
    castShadow: false,
    showBeam: true,
    speed: [0.31, 0.43],
    phase: 0
  },
  {
    position: [-4.5, 9, -7],
    color: 0xb8d4f4,
    castShadow: true,
    showBeam: true,
    speed: [0.23, 0.37],
    phase: 1.3
  },
  {
    position: [-1.5, 9, -7],
    color: 0xf6e2a8,
    castShadow: false,
    showBeam: true,
    speed: [0.41, 0.29],
    phase: 2.6
  },
  {
    position: [1.5, 9, -7],
    color: 0xc4b8f4,
    castShadow: false,
    showBeam: true,
    speed: [0.27, 0.47],
    phase: 3.9
  },
  {
    position: [4.5, 9, -7],
    color: 0xa8e6d0,
    castShadow: true,
    showBeam: true,
    speed: [0.35, 0.21],
    phase: 5.2
  },
  {
    position: [7.5, 9, -7],
    color: 0xf4c8a8,
    castShadow: false,
    showBeam: true,
    speed: [0.19, 0.39],
    phase: 0.7
  },
  {
    position: [-4, 10, 8],
    color: 0xffe2cc,
    castShadow: true,
    showBeam: false,
    speed: [0.17, 0.26],
    phase: 2
  },
  {
    position: [4, 10, 8],
    color: 0xd4dcff,
    castShadow: true,
    showBeam: false,
    speed: [0.22, 0.15],
    phase: 4.4
  }
]
/** Where the lamps aim: round the player, wandering this far either side, in world units. */
export const STAGE_LAMP_AIM = { center: [0, 1.5, 0], wander: [3, 2] }
export const STAGE_LAMP_SHAPE = {
  housingRadius: 0.4,
  housingLength: 0.6,
  angle: 0.3,
  penumbra: 0.5,
  intensity: 3.2,
  beamOpacity: 0.4,
  shadowMapSize: 1024,
  shadowNear: 2,
  shadowFar: 40,
  shadowBias: -0.0004,
  shadowNormalBias: 0.02
}
export const STAGE_TRUSS_COLOR = 0x3a3646

/**
 * The rock, funk and jazz songs of `@webgamekit/strudel-editor`, each with the sound its bass line plays on:
 * the guitar often doubles the riff on the same notes, so the sound is what tells them apart.
 */
export const BASS_SONGS: BassSong[] = [
  { id: 'dust-and-diesel', bassSound: 'gm_electric_bass_pick' },
  { id: 'sun-bleached', bassSound: 'fuzzbass' },
  { id: 'rust-and-rain', bassSound: 'sawtooth' },
  { id: 'paper-skies', bassSound: 'grungebass_note' },
  { id: 'uptown-strut', bassSound: 'gm_slap_bass_1', isSlap: true },
  { id: 'late-fusion', bassSound: 'gm_slap_bass_1', isSlap: true }
]
export const DEFAULT_SONG_ID = 'uptown-strut'
/**
 * The page's query can pick the song, `?song=late-fusion`, and turn autoplay off with
 * `?autoplay=false`; it plays on its own by default.
 */
export const SONG_QUERY = 'song'
export const AUTOPLAY_QUERY = 'autoplay'
export const AUTOPLAY_BY_DEFAULT = true

/** Standard four string tuning, E1 A1 D2 G2, lowest string first. */
export const OPEN_STRING_NOTES = [28, 33, 38, 43]

/** The bass's overall length, as a fraction of the character's height. */
export const BASS_LENGTH_TO_HEIGHT = 0.5

/**
 * The bass is built one unit long along +X, from the body's centre to the headstock tip,
 * with the strings facing +Z. Every size below is in that unit.
 */
export const BASS_DIMENSIONS = {
  bodyThickness: 0.045,
  bodyBevel: 0.008,
  neckStart: 0.09,
  nutX: 0.84,
  bridgeX: -0.12,
  neckWidth: 0.042,
  neckThickness: 0.022,
  fretboardThickness: 0.006,
  headstockLength: 0.16,
  headstockWidth: 0.07,
  stringSpacing: 0.0092,
  stringRadius: 0.0012,
  stringHeight: 0.006,
  fretCount: 20,
  fretWidth: 0.003,
  neckPickupX: 0.035,
  bridgePickupX: -0.07,
  pickupLength: 0.018,
  pluckX: -0.015,
  inlayRadius: 0.0035,
  tunerRadius: 0.006,
  tunerKeyLength: 0.022
}

/**
 * The offset waist body of a classic four string jazz bass, as (x, y) points round its outline in
 * the bass's unit: the bass side horn (+y, the low E side) reaches further up the neck than the
 * treble horn, and the waist is set off center. The outline is smoothed through these points.
 */
export const BASS_BODY_OUTLINE: [number, number][] = [
  [-0.25, 0.0],
  [-0.235, -0.1],
  [-0.17, -0.155],
  [-0.08, -0.155],
  [-0.02, -0.12],
  [0.04, -0.105],
  [0.11, -0.125],
  [0.16, -0.11],
  [0.165, -0.08],
  [0.135, -0.055],
  [0.1, -0.03],
  [0.1, 0.03],
  [0.15, 0.05],
  [0.2, 0.075],
  [0.245, 0.1],
  [0.235, 0.13],
  [0.17, 0.13],
  [0.08, 0.105],
  [0.01, 0.12],
  [-0.08, 0.155],
  [-0.17, 0.15],
  [-0.235, 0.1]
]

/** The headstock, from the nut, flaring to the bass side where the four tuners sit in a row. */
export const BASS_HEADSTOCK_OUTLINE: [number, number][] = [
  [0, -0.021],
  [0.06, -0.027],
  [0.13, -0.022],
  [0.16, 0.0],
  [0.155, 0.04],
  [0.12, 0.05],
  [0.05, 0.05],
  [0.015, 0.032],
  [0, 0.021]
]
export const BASS_TUNER_Y = 0.036
export const BASS_TUNER_X = [0.035, 0.065, 0.095, 0.125]
/** Frets with a dot inlay; the twelfth gets two. */
export const BASS_INLAY_FRETS = [3, 5, 7, 9, 12, 15, 17, 19]
/** The jazz bass control plate on the treble side: centre, length, width and turn, in the bass's unit. */
export const BASS_CONTROL_PLATE = { x: -0.14, y: -0.105, length: 0.11, width: 0.028, turn: -0.35 }
export const BASS_KNOB_COUNT = 3

/**
 * A mirror gloss black body: a smooth base under a clearcoat keeps reflections crisp, where a
 * rough base blurs the bright room across the whole body and reads as grey. The neck, headstock
 * and bridge are lacquered wood, glossy too. Chrome for the metal hardware.
 */
export const BASS_FINISH = {
  roughness: 0.08,
  clearcoat: 1,
  clearcoatRoughness: 0.02,
  envMapIntensity: 0.7
}
export const BASS_WOOD_FINISH = {
  roughness: 0.3,
  clearcoat: 1,
  clearcoatRoughness: 0.06,
  envMapIntensity: 0.6
}
export const BASS_CHROME = { metalness: 1, roughness: 0.18 }

export const BASS_COLORS = {
  body: 0x060608,
  neck: 0xc98a4b,
  fretboard: 0x4a3528,
  fret: 0xd8d4cc,
  inlay: 0xf1ece0,
  chrome: 0xdfe2ea,
  pickup: 0x2a2630,
  string: 0xd8d4cc,
  activeString: 0xfff1b8
}

/** Where the bass hangs on the body, in the spine bone's world frame at rest, in character heights. */
export const BASS_HOLD_OFFSET: CoordinateTuple = [-0.12, -0.135, 0.075]
/** The neck rises toward the left hand, and swings forward so the arm can reach the nut, in radians. */
export const BASS_NECK_TILT = 0.45
export const BASS_NECK_YAW = -0.15
/**
 * The chest bone the bass hangs from: the one the shoulders hang off too, so the bass sways with
 * the body on the beat and the arms never stretch to keep up with it.
 */
export const BASS_HOLD_BONE = 'mixamorigSpine2'

/**
 * The strap runs from the button on the bass side horn, over the left shoulder and across the
 * back, round the right hip to the end pin. Buttons are in the bass's unit. Each body waypoint
 * is a bone and a direction out from it, in character heights: the strap is laid where a ray
 * along that direction meets the skin, so it rests on the shoulder and back of any character.
 */
export const STRAP_HORN_BUTTON: CoordinateTuple = [0.24, 0.115, -0.01]
export const STRAP_END_PIN: CoordinateTuple = [-0.258, 0, 0]
export const STRAP_WAYPOINTS: { bone: string; offset: CoordinateTuple }[] = [
  { bone: 'mixamorigSpine2', offset: [0.04, 0.01, 0.1] },
  { bone: 'mixamorigLeftArm', offset: [-0.012, 0.03, 0.05] },
  { bone: 'mixamorigLeftArm', offset: [-0.012, 0.05, 0] },
  { bone: 'mixamorigLeftArm', offset: [-0.012, 0.03, -0.055] },
  { bone: 'mixamorigSpine2', offset: [0, 0, -0.07] },
  { bone: 'mixamorigSpine', offset: [-0.08, 0, -0.065] },
  { bone: 'mixamorigSpine', offset: [-0.13, 0, -0.01] }
]
/** The strap's width, in character heights, and its leather. */
export const STRAP_WIDTH = 0.03
export const STRAP_COLOR = 0x2a2226
/**
 * The knees bend with the same rhythm as the nod, slightly: a little bend at rest and a bounce on
 * top of it, in radians at the hip. The hips drop by exactly what the bent legs lose in height,
 * so the feet stay planted. The sign turns the bend so the knees go forward on this rig.
 */
export const KNEE_REST_BEND = 0.05
export const KNEE_BOUNCE_BEND = 0.09
export const KNEE_BEND_SIGN = 1
export const LEG_SIDES = ['Left', 'Right'] as const
export const HIPS_BONE = 'mixamorigHips'

/** How far the strap floats off the skin, and how far out each skin ray starts, in character heights. */
export const STRAP_SKIN_GAP = 0.006
export const STRAP_RAY_START = 0.4
/**
 * The furthest the body's surface can be from its bone, in character heights. Hair is part of the
 * same mesh and stands further out, so a surface beyond this is passed through, not rested on.
 */
export const STRAP_SKIN_REACH = 0.1

/**
 * First guesses for where each wrist sits relative to the fingertip that plays, in the bass's
 * own unit: the fretting wrist hangs behind and below the neck, the plucking wrist rests above
 * the strings. The solver refines them every frame until the fingertip lands on its point.
 */
export const FRET_WRIST_OFFSET: CoordinateTuple = [-0.03, -0.1, -0.02]
export const PLUCK_WRIST_OFFSET: CoordinateTuple = [0.04, 0.09, 0.05]
/**
 * How far in front of the strings the pressing finger's knuckle sits, in the bass's unit, so the
 * finger arches down onto its string. Along and across the neck the knuckle is measured.
 */
export const FRET_KNUCKLE_HEIGHT = 0.014
/** How far the wrist may drift from its first guess before the target counts as out of reach. */
export const WRIST_OFFSET_LIMIT = 0.3
/** Arm solve and fingertip measure rounds per frame; the wrist correction carries over frames. */
export const FINGERTIP_SOLVE_ROUNDS = 3

/**
 * Which way the back of each hand points, from wrist to knuckles, in the bass's own space:
 * the fretting hand comes up from under the neck, the plucking hand hangs down over the strings.
 */
export const FRET_HAND_DIRECTION: CoordinateTuple = [0, 0.8, 0.6]
export const PLUCK_HAND_DIRECTION: CoordinateTuple = [0.2, -1, -0.3]
/**
 * Which way each hand's resting fingers curl, in the bass's own space. The fretting palm faces the
 * neck, as a real bassist's does: the fingers arch up over the board and curl back into it, so
 * the fingertips press down on the strings and the thumb rests behind the neck. The plucking
 * fingers curl into the bass top.
 */
export const FRET_CURL_DIRECTION: CoordinateTuple = [0, 0.6, -0.8]
export const PLUCK_CURL_DIRECTION: CoordinateTuple = [0, 0, -1]
export const HAND_DIRECTION_BONE = 'Middle1'
export const HAND_DIRECTION_BONE_FINGER = 'Middle'

/** Where a fretting fingertip lands between two frets: just behind the higher one, as on a real neck. */
export const FRET_PRESS_POSITION = 0.75
/** How far behind the neck the fretting thumb rests, in the bass's unit. */
export const THUMB_BEHIND_NECK = 0.008
/**
 * Idle fretting fingertips rest on the strings, just touching, as a bassist's do to mute them.
 * The pressing fingertip comes down onto its note from a clear lift at the start of the note
 * and lifts again at its end, over these fractions of the note, so the fretting reads plainly.
 */
export const FRET_REST_LIFT = 0.002
/** How far resting fingers curl away from the string while another one presses, index first. */
export const FRET_IDLE_LIFT = 0.012
export const FRET_IDLE_WEIGHTS = [0.6, 0.8, 1, 1.3]
/** The gap kept between resting fingers that have run out of frets at the nut. */
export const FRET_NUT_STEP = 0.02
/**
 * How far resting fingers reach from lying alongside the pressing one toward a fret each, from 0
 * for a closed hand to 1 for full one finger per fret.
 */
export const FRET_FINGER_SPREAD = 0.28
export const FRET_PRESS_LIFT = 0.02
export const FRET_PRESS_IN_FRACTION = 0.25
export const FRET_RELEASE_FRACTION = 0.15
/** How quickly each fretting fingertip moves to its new spot, per second. */
export const FRET_FINGER_SPEED = 30
/** How far the idle plucking fingertip hovers over its string, in the bass's unit. */
export const PLUCK_HOVER_LIFT = 0.012
/** How far the plucking fingertip sweeps across its string, either side, in the bass's unit. */
export const PLUCK_DEPTH = 0.012
/** How much of a note the pluck stroke takes before the finger rests on the next string. */
export const PLUCK_STROKE_FRACTION = 0.35
/**
 * The plucking fingers, index first. Each keeps its own lane along the string, the index toward
 * the neck, so they never cross; the middle only joins in, alternating, when a note follows the
 * last faster than this, in seconds, and slow notes are all played with the index.
 */
export const PLUCK_FINGERS = ['Index', 'Middle'] as const
export const PLUCK_FINGER_LANES = [0.011, -0.011]
export const PLUCK_ALTERNATE_SECONDS = 0.3
/** A note this long, in cycles (one bar), rings and takes vibrato: a beat in four four. */
export const LONG_NOTE_CYCLES = 0.25
/** How far through a short note the hands start stopping the string. */
export const DAMP_FROM_PROGRESS = 0.6
export const VIBRATO_HERTZ = 5
export const VIBRATO_DELAY_SECONDS = 0.15
/** How far vibrato bends the string across the neck, in the bass's unit. */
export const VIBRATO_WIDTH = 0.008
/** Strings below this index are slapped with the thumb, the rest popped with the index. */
export const SLAP_THUMB_STRINGS = 2
export const SLAP_LIFT = 0.035
export const SLAP_REBOUND_SECONDS = 0.12
export const POP_LIFT = 0.03
export const POP_SECONDS = 0.18
/** How far the forearm turns the hand away after the thumb strikes, and into a pop, in radians. */
export const SLAP_ROLL = 0.9
export const POP_ROLL = 0.7
/** A slap lands nearer the neck than a fingerstyle pluck, this far toward the nut. */
export const SLAP_TOWARD_NECK = 0.05
/** How quickly the fretting hand slides to a new fret, per second. */
export const FRET_HAND_SPEED = 14

/** Elbow hints, in character heights from the character's own position. */
export const LEFT_ELBOW_POLE: CoordinateTuple = [0.35, 0.55, -0.25]
export const RIGHT_ELBOW_POLE: CoordinateTuple = [-0.6, 0.3, 0.45]

/**
 * The character's fingers read long against the bass's neck, so every finger joint is pulled this
 * much closer to the one before it. Moving joints shortens the skinned finger without thinning it.
 */
export const FINGER_LENGTH_SCALE = 0.85

export const LEFT_HAND_BONE = 'mixamorigLeftHand'
export const RIGHT_HAND_BONE = 'mixamorigRightHand'
export const NECK_BONE = 'mixamorigNeck'
export const SPINE_BONE = 'mixamorigSpine1'

/** Head nod and body sway at a full swing either way, in radians. */
export const HEAD_NOD_ANGLE = 0.3
export const SPINE_SWAY_ANGLE = 0.05
/** How hard each sound in the mix pushes the nod: the kick leads, everything else nudges. */
export const KICK_ACCENT = 1
export const OTHER_ACCENT = 0.35
/** A sound that started longer ago than this, in cycles, is too late to nod to. */
export const ACCENT_LATE_WINDOW_CYCLES = 0.05
/**
 * The nod is a chain of smooth stages, so the head never snaps. Each hit pushes, the push ramps
 * in over the attack and fades at the release speed, and a critically damped spring at the nod
 * frequency follows it. The spring's swing is then measured around its own slow average and
 * scaled by its recent peak, so a sparse and a busy song both swing fully, while a steady wash of
 * hi hats raises the average and barely moves the head.
 */
export const NOD_ATTACK_SECONDS = 0.09
export const NOD_RELEASE_SPEED = 4
export const NOD_FREQUENCY = 1.5
export const NOD_CENTER_SECONDS = 1.2
export const NOD_LEVEL_DECAY_SECONDS = 2.5
/** How quickly the measured peak rises to a bigger swing, in seconds; never instantly, so it never jolts. */
export const NOD_LEVEL_RISE_SECONDS = 0.25
/** The smallest swing ever scaled up to full, so near silence is not blown up into nodding. */
export const NOD_LEVEL_FLOOR = 0.12
/** The longest time step the spring takes at once, in seconds, so a slow frame cannot fling it. */
export const NOD_MAX_STEP = 1 / 30

/** The fretting hand closes round the neck; the plucking hand points two fingers. */
export const FRET_HAND_POSE: HandPoseDefinition = {
  thumb: [0.2, 0.2, 0.1],
  index: [0.8, 1.4, 0.9],
  middle: [0.8, 1.4, 0.9],
  ring: [0.8, 1.4, 0.9],
  pinky: [0.8, 1.4, 0.9]
}
export const PLUCK_HAND_POSE: HandPoseDefinition = {
  thumb: [0.7, 0.6, 0.5],
  index: [0.4, 0.4, 0.2],
  middle: [0.4, 0.4, 0.2],
  ring: [1.2, 1.1, 0.9],
  pinky: [1.1, 1.0, 0.8]
}

/**
 * While the song loads, the character holds one palm out to the audience, asking them to wait,
 * and cups the other hand over its headphone, listening. Each hand's wrist goes to its anchor
 * bone plus its reach, and the elbow toward its pole; both in character heights along the
 * character's own axes (x to its left, y up, z forward). The fingers point along their
 * direction and curl toward the palm's side: forward for the open palm, toward the head for the
 * cupped hand.
 */
export const WAITING_STOP_HAND = {
  anchorBone: 'mixamorigRightArm',
  reach: [0.03, -0.05, 0.2],
  pole: [-0.45, 0.45, 0.2],
  direction: [0, 1, 0.1],
  curl: [0, 0, 1]
}
export const WAITING_EAR_HAND = {
  anchorBone: 'mixamorigHead',
  reach: [0.1, 0, 0],
  pole: [0.5, 0.7, -0.1],
  direction: [0, 1, -0.2],
  curl: [-1, 0, 0]
}
export const WAITING_STOP_HAND_POSE: HandPoseDefinition = {
  thumb: [0.2, 0.1, 0.1],
  index: [0.2, 0.2, 0.1],
  middle: [0.2, 0.2, 0.1],
  ring: [0.2, 0.2, 0.1],
  pinky: [0.2, 0.2, 0.1]
}
export const WAITING_EAR_HAND_POSE: HandPoseDefinition = {
  thumb: [0.3, 0.3, 0.2],
  index: [0.35, 0.45, 0.3],
  middle: [0.35, 0.45, 0.3],
  ring: [0.35, 0.45, 0.3],
  pinky: [0.35, 0.45, 0.3]
}
/** How quickly the character eases into the waiting pose and back to playing, per second. */
export const WAITING_BLEND_SPEED = 4

/** The character the view starts with, as the Character control's value. */
export const BUILT_IN_CHARACTER = 'built-in'
export const CHARACTER_FILE_TYPE = '.vrm,.glb,.fbx'
/** An FBX keeps its textures in other files; this cut-off keeps their clear parts clear. */
export const FBX_ALPHA_TEST = 0.5
/** Stands in for a texture that was not picked along with its model. */
export const BLANK_TEXTURE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGP4DwQACfsD/fteaysAAAAASUVORK5CYII='
/** Which Mixamo bone each VRM humanoid bone stands for. */
export const VRM_BONE_NAMES: Record<string, string> = {
  hips: 'mixamorigHips',
  spine: 'mixamorigSpine',
  chest: 'mixamorigSpine1',
  upperChest: 'mixamorigSpine2',
  neck: 'mixamorigNeck',
  head: 'mixamorigHead',
  leftShoulder: 'mixamorigLeftShoulder',
  leftUpperArm: 'mixamorigLeftArm',
  leftLowerArm: 'mixamorigLeftForeArm',
  leftHand: 'mixamorigLeftHand',
  leftUpperLeg: 'mixamorigLeftUpLeg',
  leftLowerLeg: 'mixamorigLeftLeg',
  leftFoot: 'mixamorigLeftFoot',
  leftToes: 'mixamorigLeftToeBase',
  leftThumbProximal: 'mixamorigLeftHandThumb1',
  leftThumbIntermediate: 'mixamorigLeftHandThumb2',
  leftThumbDistal: 'mixamorigLeftHandThumb3',
  leftIndexProximal: 'mixamorigLeftHandIndex1',
  leftIndexIntermediate: 'mixamorigLeftHandIndex2',
  leftIndexDistal: 'mixamorigLeftHandIndex3',
  leftMiddleProximal: 'mixamorigLeftHandMiddle1',
  leftMiddleIntermediate: 'mixamorigLeftHandMiddle2',
  leftMiddleDistal: 'mixamorigLeftHandMiddle3',
  leftRingProximal: 'mixamorigLeftHandRing1',
  leftRingIntermediate: 'mixamorigLeftHandRing2',
  leftRingDistal: 'mixamorigLeftHandRing3',
  leftLittleProximal: 'mixamorigLeftHandPinky1',
  leftLittleIntermediate: 'mixamorigLeftHandPinky2',
  leftLittleDistal: 'mixamorigLeftHandPinky3',
  rightShoulder: 'mixamorigRightShoulder',
  rightUpperArm: 'mixamorigRightArm',
  rightLowerArm: 'mixamorigRightForeArm',
  rightHand: 'mixamorigRightHand',
  rightUpperLeg: 'mixamorigRightUpLeg',
  rightLowerLeg: 'mixamorigRightLeg',
  rightFoot: 'mixamorigRightFoot',
  rightToes: 'mixamorigRightToeBase',
  rightThumbProximal: 'mixamorigRightHandThumb1',
  rightThumbIntermediate: 'mixamorigRightHandThumb2',
  rightThumbDistal: 'mixamorigRightHandThumb3',
  rightIndexProximal: 'mixamorigRightHandIndex1',
  rightIndexIntermediate: 'mixamorigRightHandIndex2',
  rightIndexDistal: 'mixamorigRightHandIndex3',
  rightMiddleProximal: 'mixamorigRightHandMiddle1',
  rightMiddleIntermediate: 'mixamorigRightHandMiddle2',
  rightMiddleDistal: 'mixamorigRightHandMiddle3',
  rightRingProximal: 'mixamorigRightHandRing1',
  rightRingIntermediate: 'mixamorigRightHandRing2',
  rightRingDistal: 'mixamorigRightHandRing3',
  rightLittleProximal: 'mixamorigRightHandPinky1',
  rightLittleIntermediate: 'mixamorigRightHandPinky2',
  rightLittleDistal: 'mixamorigRightHandPinky3'
}

/**
 * Which humanoid bone a skeleton's own bone name stands for, for files that do not say, one
 * table per naming convention: the same name can mean different bones in two of them. Names are
 * lower case, letters and digits, with any Mixamo prefix gone.
 */
export const BONE_NAME_TABLES: Record<string, string>[] = [
  // VRoid
  {
    jbipchips: 'hips',
    jbipcspine: 'spine',
    jbipcchest: 'chest',
    jbipcupperchest: 'upperChest',
    jbipcneck: 'neck',
    jbipchead: 'head',
    jbiplshoulder: 'leftShoulder',
    jbiplupperarm: 'leftUpperArm',
    jbipllowerarm: 'leftLowerArm',
    jbiplhand: 'leftHand',
    jbiplupperleg: 'leftUpperLeg',
    jbipllowerleg: 'leftLowerLeg',
    jbiplfoot: 'leftFoot',
    jbipltoebase: 'leftToes',
    jbiplthumb1: 'leftThumbProximal',
    jbiplthumb2: 'leftThumbIntermediate',
    jbiplthumb3: 'leftThumbDistal',
    jbiplindex1: 'leftIndexProximal',
    jbiplindex2: 'leftIndexIntermediate',
    jbiplindex3: 'leftIndexDistal',
    jbiplmiddle1: 'leftMiddleProximal',
    jbiplmiddle2: 'leftMiddleIntermediate',
    jbiplmiddle3: 'leftMiddleDistal',
    jbiplring1: 'leftRingProximal',
    jbiplring2: 'leftRingIntermediate',
    jbiplring3: 'leftRingDistal',
    jbipllittle1: 'leftLittleProximal',
    jbipllittle2: 'leftLittleIntermediate',
    jbipllittle3: 'leftLittleDistal',
    jbiprshoulder: 'rightShoulder',
    jbiprupperarm: 'rightUpperArm',
    jbiprlowerarm: 'rightLowerArm',
    jbiprhand: 'rightHand',
    jbiprupperleg: 'rightUpperLeg',
    jbiprlowerleg: 'rightLowerLeg',
    jbiprfoot: 'rightFoot',
    jbiprtoebase: 'rightToes',
    jbiprthumb1: 'rightThumbProximal',
    jbiprthumb2: 'rightThumbIntermediate',
    jbiprthumb3: 'rightThumbDistal',
    jbiprindex1: 'rightIndexProximal',
    jbiprindex2: 'rightIndexIntermediate',
    jbiprindex3: 'rightIndexDistal',
    jbiprmiddle1: 'rightMiddleProximal',
    jbiprmiddle2: 'rightMiddleIntermediate',
    jbiprmiddle3: 'rightMiddleDistal',
    jbiprring1: 'rightRingProximal',
    jbiprring2: 'rightRingIntermediate',
    jbiprring3: 'rightRingDistal',
    jbiprlittle1: 'rightLittleProximal',
    jbiprlittle2: 'rightLittleIntermediate',
    jbiprlittle3: 'rightLittleDistal'
  },
  // Mixamo and Ready Player Me
  {
    hips: 'hips',
    spine: 'spine',
    spine1: 'chest',
    spine2: 'upperChest',
    neck: 'neck',
    head: 'head',
    leftshoulder: 'leftShoulder',
    leftarm: 'leftUpperArm',
    leftforearm: 'leftLowerArm',
    lefthand: 'leftHand',
    leftupleg: 'leftUpperLeg',
    leftleg: 'leftLowerLeg',
    leftfoot: 'leftFoot',
    lefttoebase: 'leftToes',
    lefthandthumb1: 'leftThumbProximal',
    lefthandthumb2: 'leftThumbIntermediate',
    lefthandthumb3: 'leftThumbDistal',
    lefthandindex1: 'leftIndexProximal',
    lefthandindex2: 'leftIndexIntermediate',
    lefthandindex3: 'leftIndexDistal',
    lefthandmiddle1: 'leftMiddleProximal',
    lefthandmiddle2: 'leftMiddleIntermediate',
    lefthandmiddle3: 'leftMiddleDistal',
    lefthandring1: 'leftRingProximal',
    lefthandring2: 'leftRingIntermediate',
    lefthandring3: 'leftRingDistal',
    lefthandpinky1: 'leftLittleProximal',
    lefthandpinky2: 'leftLittleIntermediate',
    lefthandpinky3: 'leftLittleDistal',
    rightshoulder: 'rightShoulder',
    rightarm: 'rightUpperArm',
    rightforearm: 'rightLowerArm',
    righthand: 'rightHand',
    rightupleg: 'rightUpperLeg',
    rightleg: 'rightLowerLeg',
    rightfoot: 'rightFoot',
    righttoebase: 'rightToes',
    righthandthumb1: 'rightThumbProximal',
    righthandthumb2: 'rightThumbIntermediate',
    righthandthumb3: 'rightThumbDistal',
    righthandindex1: 'rightIndexProximal',
    righthandindex2: 'rightIndexIntermediate',
    righthandindex3: 'rightIndexDistal',
    righthandmiddle1: 'rightMiddleProximal',
    righthandmiddle2: 'rightMiddleIntermediate',
    righthandmiddle3: 'rightMiddleDistal',
    righthandring1: 'rightRingProximal',
    righthandring2: 'rightRingIntermediate',
    righthandring3: 'rightRingDistal',
    righthandpinky1: 'rightLittleProximal',
    righthandpinky2: 'rightLittleIntermediate',
    righthandpinky3: 'rightLittleDistal'
  },
  // VRChat exports
  {
    hips: 'hips',
    spine: 'spine',
    chest: 'chest',
    neck: 'neck',
    head: 'head',
    leftshoulder: 'leftShoulder',
    leftarm: 'leftUpperArm',
    leftelbow: 'leftLowerArm',
    leftwrist: 'leftHand',
    leftleg: 'leftUpperLeg',
    leftknee: 'leftLowerLeg',
    leftankle: 'leftFoot',
    lefttoe: 'leftToes',
    thumb0l: 'leftThumbProximal',
    thumb1l: 'leftThumbIntermediate',
    thumb2l: 'leftThumbDistal',
    indexfinger1l: 'leftIndexProximal',
    indexfinger2l: 'leftIndexIntermediate',
    indexfinger3l: 'leftIndexDistal',
    middlefinger1l: 'leftMiddleProximal',
    middlefinger2l: 'leftMiddleIntermediate',
    middlefinger3l: 'leftMiddleDistal',
    ringfinger1l: 'leftRingProximal',
    ringfinger2l: 'leftRingIntermediate',
    ringfinger3l: 'leftRingDistal',
    littlefinger1l: 'leftLittleProximal',
    littlefinger2l: 'leftLittleIntermediate',
    littlefinger3l: 'leftLittleDistal',
    rightshoulder: 'rightShoulder',
    rightarm: 'rightUpperArm',
    rightelbow: 'rightLowerArm',
    rightwrist: 'rightHand',
    rightleg: 'rightUpperLeg',
    rightknee: 'rightLowerLeg',
    rightankle: 'rightFoot',
    righttoe: 'rightToes',
    thumb0r: 'rightThumbProximal',
    thumb1r: 'rightThumbIntermediate',
    thumb2r: 'rightThumbDistal',
    indexfinger1r: 'rightIndexProximal',
    indexfinger2r: 'rightIndexIntermediate',
    indexfinger3r: 'rightIndexDistal',
    middlefinger1r: 'rightMiddleProximal',
    middlefinger2r: 'rightMiddleIntermediate',
    middlefinger3r: 'rightMiddleDistal',
    ringfinger1r: 'rightRingProximal',
    ringfinger2r: 'rightRingIntermediate',
    ringfinger3r: 'rightRingDistal',
    littlefinger1r: 'rightLittleProximal',
    littlefinger2r: 'rightLittleIntermediate',
    littlefinger3r: 'rightLittleDistal'
  },
  // Unreal
  {
    pelvis: 'hips',
    spine01: 'spine',
    spine02: 'chest',
    spine03: 'upperChest',
    neck01: 'neck',
    head: 'head',
    claviclel: 'leftShoulder',
    upperarml: 'leftUpperArm',
    lowerarml: 'leftLowerArm',
    handl: 'leftHand',
    thighl: 'leftUpperLeg',
    calfl: 'leftLowerLeg',
    footl: 'leftFoot',
    balll: 'leftToes',
    thumb01l: 'leftThumbProximal',
    thumb02l: 'leftThumbIntermediate',
    thumb03l: 'leftThumbDistal',
    index01l: 'leftIndexProximal',
    index02l: 'leftIndexIntermediate',
    index03l: 'leftIndexDistal',
    middle01l: 'leftMiddleProximal',
    middle02l: 'leftMiddleIntermediate',
    middle03l: 'leftMiddleDistal',
    ring01l: 'leftRingProximal',
    ring02l: 'leftRingIntermediate',
    ring03l: 'leftRingDistal',
    pinky01l: 'leftLittleProximal',
    pinky02l: 'leftLittleIntermediate',
    pinky03l: 'leftLittleDistal',
    clavicler: 'rightShoulder',
    upperarmr: 'rightUpperArm',
    lowerarmr: 'rightLowerArm',
    handr: 'rightHand',
    thighr: 'rightUpperLeg',
    calfr: 'rightLowerLeg',
    footr: 'rightFoot',
    ballr: 'rightToes',
    thumb01r: 'rightThumbProximal',
    thumb02r: 'rightThumbIntermediate',
    thumb03r: 'rightThumbDistal',
    index01r: 'rightIndexProximal',
    index02r: 'rightIndexIntermediate',
    index03r: 'rightIndexDistal',
    middle01r: 'rightMiddleProximal',
    middle02r: 'rightMiddleIntermediate',
    middle03r: 'rightMiddleDistal',
    ring01r: 'rightRingProximal',
    ring02r: 'rightRingIntermediate',
    ring03r: 'rightRingDistal',
    pinky01r: 'rightLittleProximal',
    pinky02r: 'rightLittleIntermediate',
    pinky03r: 'rightLittleDistal'
  },
  // Blender Rigify
  {
    spine: 'hips',
    spine001: 'spine',
    spine002: 'chest',
    spine003: 'upperChest',
    spine004: 'neck',
    spine006: 'head',
    shoulderl: 'leftShoulder',
    upperarml: 'leftUpperArm',
    forearml: 'leftLowerArm',
    handl: 'leftHand',
    thighl: 'leftUpperLeg',
    shinl: 'leftLowerLeg',
    footl: 'leftFoot',
    toel: 'leftToes',
    shoulderr: 'rightShoulder',
    upperarmr: 'rightUpperArm',
    forearmr: 'rightLowerArm',
    handr: 'rightHand',
    thighr: 'rightUpperLeg',
    shinr: 'rightLowerLeg',
    footr: 'rightFoot',
    toer: 'rightToes'
  }
]

/** What a loaded skeleton needs for the bass to be played on it. */
export const REQUIRED_HUMAN_BONES = [
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot'
]

/** The characters shipped with the view, each labelled with the credit its licence asks for. */
export const REPO_CHARACTERS = [
  { value: '/characters/daren.glb', label: 'Daren (Egunoff, CC BY)' },
  { value: '/characters/peter.glb', label: 'Peter (Egunoff, CC BY)' },
  { value: '/characters/animated-man.glb', label: 'Animated man (gbarzu, CC BY)' },
  {
    value: '/characters/ready-player-me-woman-purple.glb',
    label: 'Purple hair (Ready Player Me, CC BY-NC-SA)'
  },
  {
    value: '/characters/ready-player-me-woman-black.glb',
    label: 'Black hair (Ready Player Me, CC BY-NC-SA)'
  },
  { value: '/characters/cyberpunk-rocker.glb', label: 'Rocker (Ready Player Me, CC BY-NC-SA)' },
  { value: '/characters/cyberpunk-mohawk.glb', label: 'Mohawk (Ready Player Me, CC BY-NC-SA)' }
]
