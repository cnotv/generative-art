import type { SetupConfig } from '@webgamekit/threejs'
import type { CoordinateTuple } from '@webgamekit/animation'
import type { HandPoseDefinition } from '@webgamekit/rig'
import type { BandMember, BandSong, DrumPiece, NodStyle, StringedInstrumentSpec } from './types'

export const CHARACTER_MODEL_PATH = 'character2.fbx'
export const CHARACTER_SCALE = 0.038

/** Where the camera aims: the middle of the band, at chest height. */
export const VIEW_TARGET: CoordinateTuple = [0, 3.6, -0.8]

export const SETUP_CONFIG: SetupConfig = {
  scene: { backgroundColor: 0x2b2838 },
  camera: { position: [0, 5.5, 15.5], fov: 50, lookAt: VIEW_TARGET },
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
export const STAGE_FADE = { color: 0x2b2838, near: 18, far: 36 }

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
/** Where the lamps aim: round the band, wandering this far either side, in world units. */
export const STAGE_LAMP_AIM = { center: [0, 1.5, -0.5], wander: [5, 3] }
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
 * The rock, funk and jazz songs of `@webgamekit/strudel-editor`, with the sounds each band member
 * plays: the guitar often doubles the bass riff on the same notes, so the sound is what tells
 * them apart. A song offers a guitarist for each list of guitar sounds it has, at most two.
 */
export const BAND_SONGS: BandSong[] = [
  {
    id: 'dust-and-diesel',
    bassSound: 'gm_electric_bass_pick',
    guitarSounds: [['gm_overdriven_guitar'], ['gm_distortion_guitar']],
    hasDrums: true
  },
  {
    id: 'sun-bleached',
    bassSound: 'fuzzbass',
    guitarSounds: [['stoner_chord', 'stoner_mute'], ['stoner_note']],
    hasDrums: true
  },
  {
    id: 'rust-and-rain',
    bassSound: 'sawtooth',
    guitarSounds: [['gm_electric_guitar_clean', 'gm_overdriven_guitar'], ['gm_distortion_guitar']],
    hasDrums: true
  },
  {
    id: 'paper-skies',
    bassSound: 'grungebass_note',
    guitarSounds: [['jangle_note', 'campfire_chord', 'seattle_chord'], ['seattle_note']],
    hasDrums: true
  },
  {
    id: 'uptown-strut',
    isSlap: true,
    bassSound: 'gm_slap_bass_1',
    guitarSounds: [['gm_electric_guitar_muted']],
    hasDrums: true
  },
  {
    id: 'late-fusion',
    isSlap: true,
    bassSound: 'gm_slap_bass_1',
    guitarSounds: [['gm_electric_guitar_clean']],
    hasDrums: true
  }
]
export const DEFAULT_SONG_ID = 'uptown-strut'
/**
 * The page's query can pick the song, `?song=late-fusion`, the band members on stage,
 * `?band=bass,drums`, and turn autoplay off with `?autoplay=false`; it plays on its own by
 * default, with every member the song has.
 */
export const SONG_QUERY = 'song'
export const BAND_QUERY = 'band'
export const AUTOPLAY_QUERY = 'autoplay'
export const AUTOPLAY_BY_DEFAULT = true

/** The band, in the order the controls list it. */
export const BAND_MEMBERS: BandMember[] = ['guitar1', 'bass', 'guitar2', 'drums']
export const BAND_MEMBER_LABELS: Record<BandMember, string> = {
  guitar1: 'Guitar 1',
  guitar2: 'Guitar 2',
  bass: 'Bass',
  drums: 'Drums'
}
/** The drummer stays centred at the back. */
export const DRUMMER_POSITION: CoordinateTuple = [0, 0, -5]
/**
 * Where the standing players go, by how many are on stage, each list from left to right: a V
 * pointing at the camera, centred whatever the lineup.
 */
export const STRING_PLAYER_LINEUPS: CoordinateTuple[][] = [
  [[0, 0, 1.8]],
  [
    [-4, 0, 0.6],
    [4, 0, 0.6]
  ],
  [
    [-5, 0, -0.6],
    [0, 0, 2.6],
    [5, 0, -0.6]
  ]
]
/** Each guitarist's guitar body colour; the bass keeps its gloss black. */
export const GUITAR_BODY_COLORS: Record<'guitar1' | 'guitar2', number> = {
  guitar1: 0xd7a1a8,
  guitar2: 0xa9b4e0
}

/**
 * The offset waist four string jazz bass, built one unit long from the body's centre to the
 * headstock tip, strings facing +Z, every size in that unit. Its outline has the bass side horn
 * (+y, the low E side) reaching further up the neck than the treble horn, and the waist set off
 * centre. Standard tuning, E1 A1 D2 G2.
 */
export const BASS_SPEC: StringedInstrumentSpec = {
  name: 'bass',
  dimensions: {
    stringCount: 4,
    bodyThickness: 0.045,
    bodyBevel: 0.008,
    neckStart: 0.09,
    nutX: 0.72,
    bridgeX: -0.12,
    neckWidth: 0.042,
    neckThickness: 0.022,
    fretboardThickness: 0.006,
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
  },
  bodyOutline: [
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
  ],
  headstockOutline: [
    [0, -0.021],
    [0.06, -0.027],
    [0.13, -0.022],
    [0.16, 0.0],
    [0.155, 0.04],
    [0.12, 0.05],
    [0.05, 0.05],
    [0.015, 0.032],
    [0, 0.021]
  ],
  tunerX: [0.035, 0.065, 0.095, 0.125],
  tunerY: 0.036,
  inlayFrets: [3, 5, 7, 9, 12, 15, 17, 19],
  controlPlate: { x: -0.14, y: -0.105, length: 0.11, width: 0.028, turn: -0.35 },
  knobCount: 3,
  colors: { body: 0x060608, neck: 0xc98a4b, fretboard: 0x4a3528, pickup: 0x2a2630 },
  strapButtons: { horn: [0.24, 0.115, -0.01], endPin: [-0.258, 0, 0] },
  hands: {
    // The fretting hand closes round the neck; the plucking hand points two fingers.
    fretPose: {
      thumb: [0.2, 0.2, 0.1],
      index: [0.8, 1.4, 0.9],
      middle: [0.8, 1.4, 0.9],
      ring: [0.8, 1.4, 0.9],
      pinky: [0.8, 1.4, 0.9]
    },
    pluckPose: {
      thumb: [0.7, 0.6, 0.5],
      index: [0.4, 0.4, 0.2],
      middle: [0.4, 0.4, 0.2],
      ring: [1.2, 1.1, 0.9],
      pinky: [1.1, 1.0, 0.8]
    },
    fretWristOffset: [-0.044, -0.15, -0.03],
    pluckWristOffset: [0.06, 0.136, 0.076],
    rightElbowPole: [-0.6, 0.3, 0.45],
    usesPick: false
  },
  openStringNotes: [28, 33, 38, 43],
  lengthToHeight: 0.48,
  holdOffset: [-0.12, -0.2, 0.075]
}

/**
 * A Stratocaster style six string guitar, in the same unit as the bass but shorter and with a
 * much bigger body: a short bolt on neck, double cutaways with a long bass side horn, a white
 * pickguard carrying three single coils, six tuners in a row on the headstock and a tremolo
 * bridge. Standard tuning, E2 A2 D3 G3 B3 E4. Its body colour is each guitarist's own.
 */
export const GUITAR_SPEC: StringedInstrumentSpec = {
  name: 'guitar',
  dimensions: {
    stringCount: 6,
    bodyThickness: 0.06,
    bodyBevel: 0.014,
    neckStart: 0.12,
    nutX: 0.7,
    bridgeX: -0.1,
    neckWidth: 0.056,
    neckThickness: 0.028,
    fretboardThickness: 0.007,
    stringSpacing: 0.0088,
    stringRadius: 0.0008,
    stringHeight: 0.007,
    fretCount: 21,
    fretWidth: 0.003,
    neckPickupX: 0.04,
    bridgePickupX: -0.07,
    pickupLength: 0.02,
    pluckX: 0.07,
    inlayRadius: 0.004,
    tunerRadius: 0.0065,
    tunerKeyLength: 0.018
  },
  bodyOutline: [
    [-0.3, 0.0],
    [-0.29, -0.09],
    [-0.24, -0.16],
    [-0.15, -0.19],
    [-0.05, -0.17],
    [0.02, -0.13],
    [0.08, -0.135],
    [0.14, -0.17],
    [0.2, -0.17],
    [0.22, -0.14],
    [0.17, -0.09],
    [0.13, -0.05],
    [0.13, 0.05],
    [0.17, 0.09],
    [0.24, 0.15],
    [0.27, 0.19],
    [0.24, 0.21],
    [0.17, 0.19],
    [0.08, 0.14],
    [0.0, 0.14],
    [-0.06, 0.17],
    [-0.15, 0.19],
    [-0.24, 0.16],
    [-0.29, 0.09]
  ],
  pickguardOutline: [
    [-0.2, -0.04],
    [-0.2, -0.13],
    [-0.12, -0.15],
    [-0.04, -0.12],
    [0.05, -0.1],
    [0.11, -0.07],
    [0.12, 0.0],
    [0.12, 0.06],
    [0.2, 0.13],
    [0.11, 0.11],
    [0.0, 0.1],
    [-0.1, 0.12],
    [-0.19, 0.1]
  ],
  headstockOutline: [
    [0, -0.028],
    [0.06, -0.034],
    [0.13, -0.03],
    [0.17, -0.012],
    [0.17, 0.03],
    [0.14, 0.05],
    [0.06, 0.05],
    [0.02, 0.035],
    [0, 0.028]
  ],
  tunerX: [0.025, 0.048, 0.071, 0.094, 0.117, 0.14],
  tunerY: 0.04,
  inlayFrets: [3, 5, 7, 9, 12, 15, 17, 19, 21],
  controlPlate: { x: -0.17, y: -0.11, length: 0.1, width: 0.03, turn: -0.4 },
  knobCount: 3,
  colors: { body: 0xd7a1a8, neck: 0xd9a560, fretboard: 0x3a2a20, pickup: 0xf1ece0 },
  strapButtons: { horn: [0.255, 0.2, -0.01], endPin: [-0.3, 0, 0] },
  hands: {
    // A chord grip: the fingers stay arched over the neck, spread, and the thumb hooks behind it.
    fretPose: {
      thumb: [0.15, 0.15, 0.1],
      index: [0.65, 1.0, 0.7],
      middle: [0.7, 1.1, 0.75],
      ring: [0.75, 1.1, 0.8],
      pinky: [0.8, 1.0, 0.8]
    },
    // The pick is pinched between the thumb and the side of the index; the rest of the hand
    // is loosely curled, as a strummer's is.
    pluckPose: {
      thumb: [0.5, 0.45, 0.35],
      index: [0.55, 0.7, 0.4],
      middle: [0.9, 1.0, 0.8],
      ring: [1.0, 1.0, 0.8],
      pinky: [1.0, 1.0, 0.8]
    },
    fretWristOffset: [-0.036, -0.12, -0.024],
    pluckWristOffset: [0.05, 0.1, 0.06],
    fretKnuckleOffset: [0, -0.054, 0.025],
    usesPick: true
  },
  openStringNotes: [40, 45, 50, 55, 59, 64],
  lengthToHeight: 0.4,
  holdOffset: [-0.12, -0.2, 0.075]
}

/** The middle pickup a guitar has between its neck and bridge ones, in the instrument's unit. */
export const GUITAR_MIDDLE_PICKUP_X = -0.015

/**
 * A mirror gloss body: a smooth base under a clearcoat keeps reflections crisp, where a
 * rough base blurs the bright room across the whole body and reads as grey. The neck, headstock
 * and bridge are lacquered wood, glossy too. Chrome for the metal hardware.
 */
export const INSTRUMENT_FINISH = {
  roughness: 0.08,
  clearcoat: 1,
  clearcoatRoughness: 0.02,
  envMapIntensity: 0.7
}
export const INSTRUMENT_WOOD_FINISH = {
  roughness: 0.3,
  clearcoat: 1,
  clearcoatRoughness: 0.06,
  envMapIntensity: 0.6
}
export const INSTRUMENT_CHROME = { metalness: 1, roughness: 0.08, envMapIntensity: 2.5 }

/** The parts every stringed instrument shares the colour of. */
export const INSTRUMENT_COLORS = {
  fret: 0xd8d4cc,
  inlay: 0xf1ece0,
  chrome: 0xdfe2ea,
  string: 0xd8d4cc,
  activeString: 0xfff1b8
}

/** The neck rises toward the left hand, and swings forward so the arm can reach the nut, in radians. */
export const INSTRUMENT_NECK_TILT = 0.45
export const INSTRUMENT_NECK_YAW = -0.15
/**
 * The chest bone the bass hangs from: the one the shoulders hang off too, so the bass sways with
 * the body on the beat and the arms never stretch to keep up with it.
 */
export const INSTRUMENT_HOLD_BONE = 'mixamorigSpine2'

/**
 * The strap runs from the button on the bass side horn, over the left shoulder and across the
 * back, round the right hip to the end pin. The buttons are the instrument's own. Each body waypoint
 * is a bone and a direction out from it, in character heights: the strap is laid where a ray
 * along that direction meets the skin, so it rests on the shoulder and back of any character.
 */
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
export const FRET_IDLE_LIFT = 0.035
export const FRET_IDLE_WEIGHTS = [0.6, 0.8, 1, 1.3]
/** The gap kept between resting fingers that have run out of frets at the nut. */
export const FRET_NUT_STEP = 0.02
/**
 * How far resting fingers reach from lying alongside the pressing one toward a fret each, from 0
 * for a closed hand to 1 for full one finger per fret.
 */
export const FRET_FINGER_SPREAD = 0.28
export const FRET_PRESS_LIFT = 0.065
export const FRET_PRESS_IN_FRACTION = 0.4
export const FRET_RELEASE_FRACTION = 0.15
/** How quickly each fretting fingertip moves to its new spot, per second. */
export const FRET_FINGER_SPEED = 30
/** How far the idle plucking fingertip hovers over its string, in the bass's unit. */
export const PLUCK_HOVER_LIFT = 0.03
/** How far the plucking fingertip sweeps across its string, either side, in the bass's unit. */
export const PLUCK_DEPTH = 0.025
/**
 * After a stroke the plucking hand comes off the strings and back over this long, this far out and
 * turned this much, in radians: the finger alone is too small to see from the floor.
 */
export const PLUCK_BOUNCE_SECONDS = 0.22
export const PLUCK_BOUNCE_LIFT = 0.09
export const PLUCK_BOUNCE_ROLL = 0.8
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
export const SLAP_LIFT = 0.12
export const SLAP_REBOUND_SECONDS = 0.12
export const POP_LIFT = 0.11
export const POP_SECONDS = 0.18
/** How far the forearm turns the hand away after the thumb strikes, and into a pop, in radians. */
export const SLAP_ROLL = 1.4
export const POP_ROLL = 1.1
/** A slap lands nearer the neck than a fingerstyle pluck, this far toward the nut. */
export const SLAP_TOWARD_NECK = 0.05
/** How quickly the fretting hand slides to a new fret, per second. */
export const FRET_HAND_SPEED = 14
/** A note this soon after the last, in seconds, may be linked to it without plucking. */
export const LEGATO_SECONDS = 0.55
/** The furthest two linked notes can be apart, in frets. */
export const LEGATO_MAX_FRETS = 4
/** A hammering finger winds up and lands in this long, this high off its string. */
export const HAMMER_SECONDS = 0.14
export const HAMMER_LIFT = 0.11
/** A pulled off finger flicks across its string and lifts over this long, this far. */
export const PULL_SECONDS = 0.18
export const PULL_FLICK = 0.05
/** How quickly a sliding hand travels its string, per second: slow enough to be seen. */
export const FRET_SLIDE_SPEED = 8

/** Elbow hints, in character heights from the character's own position. */
export const LEFT_ELBOW_POLE: CoordinateTuple = [0.35, 0.55, -0.25]
export const RIGHT_ELBOW_POLE: CoordinateTuple = [-0.35, 0.55, -0.1]

/**
 * The character's fingers read long against the bass's neck, so every finger joint is pulled this
 * much closer to the one before it. Moving joints shortens the skinned finger without thinning it.
 */
export const FINGER_LENGTH_SCALE = 0.85

export const LEFT_HAND_BONE = 'mixamorigLeftHand'
export const RIGHT_HAND_BONE = 'mixamorigRightHand'
export const NECK_BONE = 'mixamorigNeck'
export const SPINE_BONE = 'mixamorigSpine1'

/**
 * How each member moves: the rhythm guitarist bangs their head hard and fast on their own riff,
 * the lead guitarist sways slowly from side to side, turning their head, nearly ignoring the
 * drums, the bassist nods steadily locked to the kick and the drummer rocks on every hit.
 */
export const NOD_STYLES: Record<BandMember, NodStyle> = {
  guitar1: {
    pitch: 0.22,
    roll: 0.04,
    yaw: 0,
    spine: 0.05,
    knees: 0.7,
    frequency: 1.2,
    ownWeight: 1,
    kickWeight: 0.35,
    otherWeight: 0.1
  },
  guitar2: {
    pitch: 0.12,
    roll: 0.3,
    yaw: 0.2,
    spine: 0.1,
    knees: 0.4,
    frequency: 0.9,
    ownWeight: 1,
    kickWeight: 0.1,
    otherWeight: 0.1
  },
  bass: {
    pitch: 0.28,
    roll: 0,
    yaw: 0.06,
    spine: 0.05,
    knees: 1,
    frequency: 1.5,
    ownWeight: 0.8,
    kickWeight: 1,
    otherWeight: 0.15
  },
  drums: {
    pitch: 0.14,
    roll: 0.053,
    yaw: 0.047,
    spine: 0.047,
    knees: 0,
    frequency: 0.93,
    ownWeight: 1,
    kickWeight: 1,
    otherWeight: 0.2
  }
}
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
export const NOD_CENTER_SECONDS = 1.2
export const NOD_LEVEL_DECAY_SECONDS = 2.5
/** How quickly the measured peak rises to a bigger swing, in seconds; never instantly, so it never jolts. */
export const NOD_LEVEL_RISE_SECONDS = 0.25
/** The smallest swing ever scaled up to full, so near silence is not blown up into nodding. */
export const NOD_LEVEL_FLOOR = 0.12
/** The longest time step the spring takes at once, in seconds, so a slow frame cannot fling it. */
export const NOD_MAX_STEP = 1 / 30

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
/** Who holds up the stop hand while a song loads: the first of these on stage, and only them. */
export const WAITING_SIGNAL_PREFERENCE: BandMember[] = ['bass', 'guitar1', 'guitar2']

/**
 * Which kit piece each drum sound belongs to, by its name without a kit prefix: `bd`,
 * `garagekit_kick` and `linndrum_bd` are all the kick. Claps and rim clicks are played on the
 * snare. A sound that matches none, a shaker or a cowbell, is left to the mix.
 */
export const DRUM_SOUND_PATTERNS: { piece: DrumPiece; pattern: RegExp }[] = [
  { piece: 'kick', pattern: /(?:^|_)(?:bd|kick)$/i },
  { piece: 'snare', pattern: /(?:^|_)(?:sd|snare|cp|clap|rim|rimshot)$/i },
  { piece: 'hihat', pattern: /(?:^|_)(?:hh|oh|hatclosed|hatopen)$/i },
  { piece: 'highTom', pattern: /(?:^|_)(?:ht|tomhi)$/i },
  { piece: 'lowTom', pattern: /(?:^|_)(?:mt|tommid)$/i },
  { piece: 'floorTom', pattern: /(?:^|_)(?:lt|tomlow)$/i },
  { piece: 'crash', pattern: /(?:^|_)(?:cr|crash)$/i },
  { piece: 'ride', pattern: /(?:^|_)(?:rd|ride)$/i }
]

/**
 * The kit, round the drummer's stool, in character heights from the drummer's feet: x to the
 * drummer's left, y up, z forward toward the audience. Each piece is a drum head or a cymbal of
 * its radius, tilted toward the drummer by its tilt in radians, and the hand that plays it when
 * that hand is free. The hi-hat sits on the left and is played open handed, so the arms never
 * cross. The kick lies on its side and is played by the right foot.
 */
export const DRUM_KIT: Record<
  Exclude<DrumPiece, 'kick'>,
  {
    position: CoordinateTuple
    radius: number
    tilt: number
    hand: 'Left' | 'Right'
    cymbal: boolean
  }
> = {
  snare: { position: [0, 0.52, 0.39], radius: 0.1, tilt: 0.12, hand: 'Right', cymbal: false },
  hihat: { position: [0.31, 0.58, 0.24], radius: 0.1, tilt: 0.05, hand: 'Left', cymbal: true },
  highTom: { position: [0.15, 0.61, 0.51], radius: 0.085, tilt: 0.6, hand: 'Left', cymbal: false },
  lowTom: { position: [-0.15, 0.61, 0.51], radius: 0.09, tilt: 0.6, hand: 'Right', cymbal: false },
  floorTom: {
    position: [-0.37, 0.48, 0.22],
    radius: 0.12,
    tilt: 0.05,
    hand: 'Right',
    cymbal: false
  },
  crash: { position: [0.35, 0.81, 0.43], radius: 0.12, tilt: 0.3, hand: 'Left', cymbal: true },
  ride: { position: [-0.41, 0.74, 0.42], radius: 0.14, tilt: 0.3, hand: 'Right', cymbal: true }
}
/** The kick drum: its centre, radius and depth, in character heights from the drummer's feet. */
export const KICK_DRUM = { position: [0, 0.18, 0.5] as CoordinateTuple, radius: 0.18, depth: 0.16 }
/** The kick pedal: its plate length, and how the beater swings, in radians, from rest to the strike. */
export const KICK_PEDAL = {
  plateLength: 0.17,
  heelBehindAnkle: 0.035,
  plateWidth: 0.05,
  beaterRest: -0.55,
  beaterStrike: 0.45,
  plateTravel: 0.18
}
/** The stool's seat radius and thickness, in character heights; its height fits the seated drummer. */
export const DRUM_STOOL = { radius: 0.085, thickness: 0.035, legSpread: 0.1 }
/** A drum shell's depth, in character heights. */
export const DRUM_SHELL_DEPTH = 0.08
export const DRUM_COLORS = {
  shell: 0x4a4a52,
  head: 0xc29a72,
  cymbal: 0xd9c48a,
  hardware: 0xbfc3cc,
  stool: 0x3c3a42,
  rim: 0xe6e0ee,
  lug: 0xdfe2ea,
  stick: 0xe8d4a8
}

/**
 * The sticks, in character heights: each lies along its hand from the palm, so the tip is this
 * far past the wrist. The tip is aimed at its piece; the wrist hangs back toward the shoulder by
 * the reach, and both rise by the lift between strokes.
 */
export const STICK_LENGTH = 0.21
export const STICK_RADIUS = 0.0055
export const STICK_GRIP_OFFSET = 0.045
/** How far the stick slants across the palm, toward the thumb, from the line of the hand. */
export const STICK_SPLAY = 0.35
/** How much of the turn to palm down the forearm takes; the wrist takes the rest. */
export const FOREARM_TWIST_SHARE = 0.7
export const STICK_WRIST_REACH = 0.2
export const STICK_REST_LIFT = 0.07
/** A matched grip's palm faces down, turned this far inward, in radians, so the thumbs ride on top. */
export const PALM_TILT = 0.6
/** A stroke comes down onto the piece over this long, in seconds, then rises at the speed. */
export const STRIKE_DOWN_SECONDS = 0.04
export const STRIKE_RISE_SPEED = 9
/** How quickly a hand travels to the next piece it plays, per second. */
export const DRUM_HAND_SPEED = 18
/** The kick foot rests toes up by this much at the ankle, in radians, and presses flat on a kick. */
export const KICK_FOOT_ANGLE = 0.28
/** Elbow hints, in character heights from the drummer's own position: out and back. */
export const DRUM_LEFT_ELBOW_POLE: CoordinateTuple = [0.5, 0.4, -0.25]
export const DRUM_RIGHT_ELBOW_POLE: CoordinateTuple = [-0.5, 0.4, -0.25]
/** The drummer sits: thighs forward to level, shins straight down, in radians at the hip and knee. */
export const SEATED_HIP_BEND = 1.45
/** How far the drummer's left thigh turns outward, in radians. */
export const DRUM_LEFT_LEG_SPLAY = 0.25
/** Both hands close round a stick. */
export const STICK_GRIP_POSE: HandPoseDefinition = {
  thumb: [0.6, 0.5, 0.4],
  index: [1.1, 1.2, 0.9],
  middle: [1.2, 1.3, 1.0],
  ring: [1.2, 1.3, 1.0],
  pinky: [1.2, 1.3, 1.0]
}

/**
 * The pick, in character heights: a triangle with rounded corners, held flat between the thumb
 * and the index fingertip, its point sticking out past the finger. It is strummed down from the
 * lowest string to the highest, then back up, each stroke taking this fraction of the note.
 */
export const PICK_SIZE = {
  width: 0.02,
  length: 0.022,
  thickness: 0.0012,
  overhang: 0.012,
  cornerRadius: 0.006
}
export const PICK_COLOR = 0xe8d4a8
/**
 * A strum takes this long whatever the note's length, and the next one waits at least this long,
 * so quick runs do not shake the arm. The pick also eases toward its spot, per second.
 */
export const STRUM_SECONDS = 0.24
export const STRUM_MIN_SECONDS = 0.3
export const STRUM_FOLLOW_SPEED = 22
/** A guitarist's fretting hand and fingers slide more slowly than the bassist's, per second. */
export const GUITAR_FRET_HAND_SPEED = 5
export const GUITAR_FRET_FINGER_SPEED = 12
/** How far the pick hovers over the strings between strokes, in the instrument's unit. */
export const STRUM_HOVER_LIFT = 0.025
/** How far past the outer strings of a chord a strum swings on each side, in the instrument's unit. */
export const STRUM_OVERSHOOT = 0.045
/** A single note is picked on its own string: a quick, small stroke, in the instrument's unit. */
export const PICK_STROKE_SECONDS = 0.1
export const PICK_STROKE_MIN_SECONDS = 0.12
export const PICK_STROKE_REACH = 0.006
export const PICK_STROKE_LIFT = 0.005
/** On a single note the picking wrist turns this far each way, in radians. */
export const PICK_WRIST_ROLL = 0.12

/** The band's name, arched across the kick drum's front head in black script. */
export const KICK_LOGO = {
  text: 'The Sloppies',
  headColor: '#c29a72',
  ringColor: '#d6454f',
  letterColor: '#17151c',
  outlineColor: '#ffffff',
  font: "700 215px 'Snell Roundhand', 'Apple Chancery', 'Brush Script MT', cursive",
  arcRadius: 285,
  letterSpacing: 0.92,
  /** Undoes the script's own slant, so each letter's stems point along the arc's radius. */
  uprightShear: 0.5,
  textSpan: 1.9
}

/** The bones the drummer's torso turns and leans through, besides the neck's own nod. */
export const TORSO_BONES = ['mixamorigSpine', 'mixamorigSpine2']
/**
 * How the torso follows the playing: it turns this many radians per character height of the
 * piece's sideways offset, up to the limit, follows at the speed, settles back square over the
 * seconds, and leans forward by the lean, in radians, on each stroke.
 */
export const TORSO_MOTION = {
  gain: 1.4,
  limit: 0.38,
  followSpeed: 4.3,
  settleSeconds: 1.1,
  lean: 0.107,
  roll: 0.13
}

/** How far under an instrument the body reaches: half its width at the body, then along the neck. */
export const INSTRUMENT_BODY_HALF_WIDTH = 0.16
export const INSTRUMENT_NECK_HALF_WIDTH = 0.04
/** Room left between an instrument's back and the skin, and the furthest it may be pushed out. */
export const INSTRUMENT_SKIN_GAP = 0.02
export const INSTRUMENT_MAX_LIFT = 0.16

/** A player quiet for this long, in seconds, while the song plays starts keeping time. */
export const REST_AFTER_SECONDS = 1.5
/** How quickly a resting player eases into keeping time and back, per second. */
export const REST_BLEND_SPEED = 3
/** Foot taps in a tapping cycle of the song, which is a bar, and one tapping cycle out of how many. */
export const REST_BEATS_PER_CYCLE = 2
export const REST_TAP_EVERY_CYCLES = 2
/** How far the tapping toes lift, and how far the resting foot points outward, in radians. */
export const REST_TAP_ANGLE = 0.1
export const REST_TURN_OUT = 0.3
/** Slow nods in a nodding cycle, and how many cycles go by for each nodding one. */
export const REST_NODS_PER_CYCLE = 2
export const REST_NOD_EVERY_CYCLES = 4

/** A struck cymbal tips by up to this many radians, swinging this often and dying down this fast. */
export const CYMBAL_ROCK_ANGLE = 0.22
export const CYMBAL_ROCK_FREQUENCY = 3.5
export const CYMBAL_ROCK_DECAY = 2.8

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
  {
    value: '/characters/daren.glb',
    label: 'Daren (Egunoff, CC BY)',
    credit: {
      author: 'Egunoff',
      licence: 'CC BY 4.0',
      link: 'https://sketchfab.com/3d-models/daren-lod-man-character-682af9b4e83b4bcbba145b2596ba2abe'
    }
  },
  {
    value: '/characters/peter.glb',
    label: 'Peter (Egunoff, CC BY)',
    credit: {
      author: 'Egunoff',
      licence: 'CC BY 4.0',
      link: 'https://sketchfab.com/3d-models/peter-lod-man-character-9e0ac71481c64583be270f1c444686ee'
    }
  },
  {
    value: '/characters/animated-man.glb',
    label: 'Animated man (gbarzu, CC BY)',
    credit: {
      author: 'gbarzu',
      licence: 'CC BY 4.0',
      link: 'https://sketchfab.com/3d-models/free-animated-male-character-in-blender-c1ab1ccbd3d74291a70e7c54787cce96'
    }
  },
  {
    value: '/characters/ready-player-me-woman-purple.glb',
    label: 'Purple hair (Ready Player Me, CC BY-NC-SA)',
    credit: {
      author: 'Ready Player Me',
      licence: 'CC BY-NC-SA 4.0',
      link: 'https://sketchfab.com/3d-models/ready-player-me-female-character-c6dae45c122e4b3f9e1ad91ffa7c8a1f'
    }
  },
  {
    value: '/characters/ready-player-me-woman-black.glb',
    label: 'Black hair (Ready Player Me, CC BY-NC-SA)',
    credit: {
      author: 'Ready Player Me',
      licence: 'CC BY-NC-SA 4.0',
      link: 'https://sketchfab.com/3d-models/ready-player-me-female-character-f2791ae3c40c4920a158f96c7dc46f53'
    }
  },
  {
    value: '/characters/cyberpunk-rocker.glb',
    label: 'Rocker (Ready Player Me, CC BY-NC-SA)',
    credit: {
      author: 'Ready Player Me',
      licence: 'CC BY-NC-SA 4.0',
      link: 'https://sketchfab.com/3d-models/readyplayerme-cyberpunk-5d0fcf3893ea4d599cc54f2703d9efa1'
    }
  },
  {
    value: '/characters/cyberpunk-mohawk.glb',
    label: 'Mohawk (Ready Player Me, CC BY-NC-SA)',
    credit: {
      author: 'Ready Player Me',
      licence: 'CC BY-NC-SA 4.0',
      link: 'https://sketchfab.com/3d-models/readyplayerme-cyberpunk-5881c7e4431d44058325b4be4d8d30dc'
    }
  }
]

/** What each band member wears when the view opens. */
export const DEFAULT_CHARACTERS = {
  guitar1: '/characters/ready-player-me-woman-purple.glb',
  bass: '/characters/cyberpunk-rocker.glb',
  guitar2: '/characters/cyberpunk-mohawk.glb',
  drums: '/characters/peter.glb'
}

/** The player under the song list, left to right; while a song sounds, play becomes pause. */
export const PLAY_BUTTON = { callback: 'play', label: 'Play', icon: 'play' as const }
export const PAUSE_BUTTON = { callback: 'play', label: 'Pause', icon: 'pause' as const }
export const MINIPLAYER_BUTTONS = [
  { callback: 'previous', label: 'Previous song', icon: 'previous' as const },
  PLAY_BUTTON,
  { callback: 'stop', label: 'Stop', icon: 'stop' as const },
  { callback: 'next', label: 'Next song', icon: 'next' as const }
]
