import * as THREE from 'three'
import {
  applyHandPose,
  ikFindTwoBoneChain,
  ikSolveOneBoneAim,
  ikSolveTwoBoneChain
} from '@webgamekit/rig'
import type { HandSide, TwoBoneIkChain } from '@webgamekit/rig'
import {
  FINGERTIP_SOLVE_ROUNDS,
  FINGER_LENGTH_SCALE,
  FRET_HAND_DIRECTION,
  FRET_CURL_DIRECTION,
  HAND_DIRECTION_BONE,
  HAND_DIRECTION_BONE_FINGER,
  INSTRUMENT_COLORS,
  INSTRUMENT_HOLD_BONE,
  INSTRUMENT_NECK_TILT,
  INSTRUMENT_NECK_YAW,
  LEFT_ELBOW_POLE,
  LEFT_HAND_BONE,
  PLUCK_BOUNCE_LIFT,
  PLUCK_BOUNCE_ROLL,
  PLUCK_DEPTH,
  PLUCK_FINGERS,
  PLUCK_FINGER_LANES,
  PLUCK_HOVER_LIFT,
  PLUCK_HAND_DIRECTION,
  PLUCK_CURL_DIRECTION,
  PICK_COLOR,
  PICK_WRIST_ROLL,
  PICK_SIZE,
  PICK_STROKE_LIFT,
  PICK_STROKE_MIN_SECONDS,
  PICK_STROKE_REACH,
  PICK_STROKE_SECONDS,
  PLUCK_STROKE_FRACTION,
  RIGHT_ELBOW_POLE,
  STRUM_FOLLOW_SPEED,
  STRUM_MIN_SECONDS,
  STRUM_OVERSHOOT,
  STRUM_SECONDS,
  STRUM_HOVER_LIFT,
  RIGHT_HAND_BONE,
  SLAP_TOWARD_NECK,
  FRET_FINGER_SPREAD,
  WRIST_OFFSET_LIMIT
} from './config'
import { fingeringForNotes } from './fretboard'
import { HAND_POSITIONS } from './handPositions'
import { createFretHandShape, reachableKnuckle } from './fretHandShape'
import { createSpreadFretShape } from './spreadFretShape'
import { createHandAimer, parallelTip, squareFingerBend } from './handAim'
import { createLegBounce } from './legBounce'
import { nextLegato } from './legato'
import { nextPluckSlot, pluckBounce } from './plucking'
import { isDamping, isLongNote, slapLift, slapRoll, slapStroke, vibratoOffset } from './technique'
import { liftClearOfBody, readTorsoPoints } from './instrumentClearance'
import { buildStrap } from './strap'
import { createUpperBodyNod } from './upperBodyNod'
import { createWaitingPose } from './waitingPose'
import type {
  FingerTarget,
  Fingering,
  FretPosition,
  FrettingFinger,
  LegatoState,
  HandDigit,
  SoundingNote,
  StringedInstrument,
  NodStyle,
  PlayFrame,
  RestMotion,
  StringedInstrumentSpec
} from './types'

const FINGER_NAMES: FrettingFinger[] = ['Index', 'Middle', 'Ring', 'Pinky']
const FRONT_AXIS = new THREE.Vector3(0, 0, 1)
const HAND_DIGITS: HandDigit[] = [...FINGER_NAMES, 'Thumb']
/** The thumb sits behind the middle finger, one fret above the anchor. */
const THUMB_FRET_SLOT = 1
const FINGER_TIP_JOINT = 4
const FINGER_LAST_JOINT = 3

const findBone = (model: THREE.Object3D, name: string): THREE.Bone => {
  const bone = model.getObjectByName(name)
  if (!(bone instanceof THREE.Bone)) throw new Error(`The character has no ${name} bone`)
  return bone
}

const findChain = (model: THREE.Object3D, handName: string): TwoBoneIkChain => {
  const chain = ikFindTwoBoneChain(findBone(model, handName))
  if (!chain) throw new Error(`${handName} has no arm to solve`)
  return chain
}

const readBones = (model: THREE.Object3D): THREE.Bone[] =>
  model.getObjectsByProperty('isBone', true).filter((child) => child instanceof THREE.Bone)

/** One finger: the knuckle that aims it, the joint at its end, and the curl it rests in. */
type FingerChain = { base: THREE.Bone; tip: THREE.Bone; posedQuaternion: THREE.Quaternion }

const findFinger = (model: THREE.Object3D, side: HandSide, finger: HandDigit): FingerChain => {
  const prefix = `mixamorig${side}Hand${finger}`
  const base = findBone(model, `${prefix}1`)
  const tip = model.getObjectByName(`${prefix}${FINGER_TIP_JOINT}`)
  return {
    base,
    tip: tip instanceof THREE.Bone ? tip : findBone(model, `${prefix}${FINGER_LAST_JOINT}`),
    posedQuaternion: base.quaternion.clone()
  }
}

const Z_AXIS = new THREE.Vector3(0, 0, 1)
/** Up as well as out: from the front, only motion across the strings shows. */
const OFF_STRINGS = new THREE.Vector3(0, 1, 1)

/**
 * A triangle with rounded corners: each corner is cut short along its two edges and joined by a
 * curve through the corner itself.
 * @param width - The base's width
 * @param length - The height, base to point
 * @param radius - How far each corner is cut back along its edges
 * @returns The outline, base centred on the origin, the point toward +Y
 */
const roundedTriangle = (width: number, length: number, radius: number): THREE.Shape => {
  const corners = [
    new THREE.Vector2(-width / 2, -length / 2),
    new THREE.Vector2(width / 2, -length / 2),
    new THREE.Vector2(0, length / 2)
  ]
  const shape = new THREE.Shape()
  corners.forEach((corner, index) => {
    const before = corners[(index + corners.length - 1) % corners.length]
    const after = corners[(index + 1) % corners.length]
    const entry = corner.clone().add(before.clone().sub(corner).setLength(radius))
    const exit = corner.clone().add(after.clone().sub(corner).setLength(radius))
    if (index === 0) shape.moveTo(entry.x, entry.y)
    else shape.lineTo(entry.x, entry.y)
    shape.quadraticCurveTo(corner.x, corner.y, exit.x, exit.y)
  })
  shape.closePath()
  return shape
}

/** The pick, and the fingertip bone that carries it. */
type HeldPick = { mesh: THREE.Mesh; tip: THREE.Bone }

/** Each round halves what is left between the two tips. */
const PINCH_ROUNDS = 4

/**
 * Turns the picking thumb and index towards each other until their tips close on the pick.
 * @param model - The character, its right hand already posed
 */
const pinch = (model: THREE.Object3D): void => {
  model.updateMatrixWorld(true)
  const thumb = findFinger(model, 'Right', 'Thumb')
  const index = findFinger(model, 'Right', 'Index')
  Array.from({ length: PINCH_ROUNDS }).forEach(() => {
    const meeting = index.tip
      .getWorldPosition(new THREE.Vector3())
      .lerp(thumb.tip.getWorldPosition(new THREE.Vector3()), 0.5)
    ;[thumb, index].forEach(({ base, tip }) => ikSolveOneBoneAim(base, tip, meeting))
    model.updateMatrixWorld(true)
  })
}

/**
 * Pinches a small rounded pick on the right index fingertip, its point out past the finger along
 * the finger's own direction, carried by the fingertip bone.
 * @param model - The character, its right hand already in the picking pose
 * @param characterHeight - The character's height in world units
 * @returns The pick and the bone that carries it
 */
const holdPick = (model: THREE.Object3D, characterHeight: number): HeldPick => {
  model.updateMatrixWorld(true)
  const { tip } = findFinger(model, 'Right', 'Index')
  const { width, length, thickness, overhang, cornerRadius } = PICK_SIZE
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(
      roundedTriangle(
        width * characterHeight,
        length * characterHeight,
        cornerRadius * characterHeight
      ),
      { depth: thickness * characterHeight, bevelEnabled: false }
    ),
    new THREE.MeshStandardMaterial({ color: PICK_COLOR, roughness: 0.4 })
  )
  const base = tip.parent?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3()
  const tipPosition = tip.getWorldPosition(new THREE.Vector3())
  const thumbPosition = findFinger(model, 'Right', 'Thumb').tip.getWorldPosition(
    new THREE.Vector3()
  )
  // Out past the fingers, but no nearer to either of them than to the other.
  const along = tipPosition
    .clone()
    .sub(base)
    .projectOnPlane(thumbPosition.clone().sub(tipPosition).normalize())
    .normalize()
  mesh.position
    .copy(tipPosition)
    .lerp(thumbPosition, 0.5)
    .addScaledVector(along, (overhang - length / 2) * characterHeight)
  mesh.castShadow = true
  model.parent?.add(mesh)
  tip.attach(mesh)
  return { mesh, tip }
}

// Scratch space for laying the pick flat; written every frame.
const pickAlong = new THREE.Vector3()
const pickBase = new THREE.Vector3()
const pickNormal = new THREE.Vector3()
const pickSide = new THREE.Vector3()
const pickBasis = new THREE.Matrix4()
const pickWorld = new THREE.Quaternion()
const tipWorld = new THREE.Quaternion()

/**
 * Lays the pick flat: its face parallel to the strings, so it lies between the thumb above and
 * the finger below, its point along the finger.
 * @param held - The pick and its fingertip bone
 * @param instrument - The instrument whose face the pick lies parallel to
 */
const layPickFlat = ({ mesh, tip }: HeldPick, instrument: StringedInstrument): void => {
  tip.updateWorldMatrix(true, false)
  const base = tip.parent
  if (!base) return
  pickAlong
    .setFromMatrixPosition(tip.matrixWorld)
    .sub(pickBase.setFromMatrixPosition(base.matrixWorld))
  pickAlong.normalize()
  pickNormal.copy(Z_AXIS).transformDirection(instrument.group.matrixWorld)
  pickNormal.addScaledVector(pickAlong, -pickNormal.dot(pickAlong)).normalize()
  pickSide.crossVectors(pickAlong, pickNormal)
  pickWorld.setFromRotationMatrix(pickBasis.makeBasis(pickSide, pickAlong, pickNormal))
  tip.getWorldQuaternion(tipWorld)
  mesh.quaternion.copy(tipWorld.invert().multiply(pickWorld))
}

const FINGER_JOINTS_PAST_KNUCKLE = [2, 3, 4]

/**
 * Pulls every finger and thumb joint past the knuckle closer to the one before it, so the skinned
 * fingers come out shorter but no thinner.
 * @param model - The character
 */
const shortenFingers = (model: THREE.Object3D): void => {
  ;(['Left', 'Right'] as const).forEach((side) =>
    HAND_DIGITS.forEach((digit) =>
      FINGER_JOINTS_PAST_KNUCKLE.forEach((joint) => {
        model
          .getObjectByName(`mixamorig${side}Hand${digit}${joint}`)
          ?.position.multiplyScalar(FINGER_LENGTH_SCALE)
      })
    )
  )
}

/**
 * Hangs the instrument on the character's chest on its strap, sized to the character, so it follows
 * the body.
 * @param model - The character, already in the scene at its final scale
 * @param instrument - The instrument to hang
 * @param spec - The instrument's size and where it hangs
 * @param characterHeight - The character's height in world units
 */
const strapInstrument = (
  model: THREE.Object3D,
  instrument: StringedInstrument,
  spec: StringedInstrumentSpec,
  characterHeight: number
): void => {
  model.updateMatrixWorld(true)
  const holdBone = findBone(model, INSTRUMENT_HOLD_BONE)
  holdBone.getWorldPosition(instrument.group.position)
  instrument.group.position.addScaledVector(new THREE.Vector3(...spec.holdOffset), characterHeight)
  instrument.group.scale.setScalar(characterHeight * spec.lengthToHeight)
  instrument.group.rotation.set(0, INSTRUMENT_NECK_YAW, INSTRUMENT_NECK_TILT, 'YZX')
  model.parent?.add(instrument.group)
  const lift = liftClearOfBody(readTorsoPoints(model, instrument.group), spec.dimensions)
  instrument.group.translateZ(lift * instrument.group.scale.z)
  holdBone.attach(instrument.group)
  buildStrap(model, instrument, holdBone, characterHeight)
}

/** Places one hand so the chosen fingertips land on their points on the instrument. */
type HandSolver = {
  /**
   * @param lead - The finger whose tip the wrist is moved for
   * @param targets - Every finger to aim at its point, the lead included
   * @param roll - How far to turn the hand about its own length, in radians
   */
  place: (lead: FingerTarget, targets: readonly FingerTarget[], roll?: number) => void
}

type HandSolverOptions = {
  model: THREE.Object3D
  instrument: StringedInstrument
  side: HandSide
  handBoneName: string
  pole: THREE.Vector3
  handDirection: THREE.Vector3
  curlDirection: THREE.Vector3
  wristOffset: THREE.Vector3
  /** When set, the lead finger's knuckle lands this far from its point, instead of its tip on it. */
  knuckleOffset?: THREE.Vector3
  /** Resting fingers copy the lead's direction exactly, with no reach toward a fret each. */
  isParallelOnly?: boolean
}

/**
 * Solves one arm from the hand back. The arm's two bone IK only reaches for a wrist, so each
 * round solves the arm, turns the hand, measures where the lead finger landed (its tip, or its
 * knuckle when the lead names where that goes) and moves the wrist target by the miss. The correction is kept for
 * the next frame, so a few rounds a frame are enough to settle.
 * @param options - The rig, the instrument, the arm and its hints
 * @returns The solver for that hand
 */
const createHandSolver = (options: HandSolverOptions): HandSolver => {
  const {
    model,
    instrument,
    side,
    handBoneName,
    pole,
    handDirection,
    curlDirection,
    wristOffset,
    knuckleOffset,
    isParallelOnly
  } = options
  const arm = findChain(model, handBoneName)
  const directionBone = findBone(model, `mixamorig${side}Hand${HAND_DIRECTION_BONE}`)
  const fingers = new Map(
    HAND_DIGITS.map((finger) => [finger, findFinger(model, side, finger)] as const)
  )
  const aimHand = createHandAimer(
    arm.end,
    directionBone,
    fingers.get(HAND_DIRECTION_BONE_FINGER)?.tip ?? directionBone
  )
  // Pre-allocated: written every frame, and the loop allocates nothing.
  const wristWorld = new THREE.Vector3()
  const poleWorld = new THREE.Vector3()
  const pointWorld = new THREE.Vector3()
  const desiredDirection = new THREE.Vector3()
  const desiredCurl = new THREE.Vector3()
  const tipLocal = new THREE.Vector3()
  const landingPoint = new THREE.Vector3()
  const scaleWorld = new THREE.Vector3()
  const leadKnuckle = new THREE.Vector3()
  const restKnuckle = new THREE.Vector3()
  const archDirection = new THREE.Vector3()

  /**
   * How far the posed finger spans from knuckle to tip.
   * @param chain - The finger
   * @returns The span, in the instrument's unit
   */
  const fingerReach = ({ base, tip }: { base: THREE.Bone; tip: THREE.Bone }): number => {
    base.updateWorldMatrix(true, true)
    return (
      base.getWorldPosition(pointWorld).distanceTo(tip.getWorldPosition(tipLocal)) /
      instrument.group.getWorldScale(scaleWorld).x
    )
  }

  /**
   * Points the fingers' way on the instrument, then rolls the hand until they curl the right way.
   * @param roll - A further turn of the wrist, as a slap needs
   */
  const turnHand = (roll: number): void => {
    aimHand(
      desiredDirection.copy(handDirection).transformDirection(instrument.group.matrixWorld),
      desiredCurl
        .copy(curlDirection)
        .applyAxisAngle(handDirection, roll)
        .transformDirection(instrument.group.matrixWorld)
    )
  }

  /**
   * A knuckle's place in the instrument's own space.
   * @param chain - The finger
   * @param target - Receives the position
   * @returns The target
   */
  const knuckleOf = ({ base }: { base: THREE.Bone }, target: THREE.Vector3): THREE.Vector3 =>
    instrument.group.worldToLocal(base.getWorldPosition(target))

  const aimFingers = (lead: FingerTarget, targets: readonly FingerTarget[]): void => {
    const leadChain = fingers.get(lead.finger)
    if (leadChain) knuckleOf(leadChain, leadKnuckle)
    targets.forEach(({ finger, point, isResting }) => {
      const chain = fingers.get(finger)
      if (!chain) return
      pointWorld.copy(point)
      // The pressing finger stands in the list as the lead itself, never as a resting one.
      if (isResting && finger !== lead.finger) {
        parallelTip(knuckleOf(chain, restKnuckle), leadKnuckle, lead.point, pointWorld)
        if (!isParallelOnly) {
          pointWorld.x += (point.x - pointWorld.x) * FRET_FINGER_SPREAD
          pointWorld.y += point.y - lead.point.y
          pointWorld.z = point.z
        }
      }
      ikSolveOneBoneAim(chain.base, chain.tip, instrument.group.localToWorld(pointWorld))
      // Fretting fingers arch away from the fretboard, the instrument's own front.
      if (side === 'Left' && finger !== 'Thumb') {
        chain.base.updateMatrixWorld(true)
        squareFingerBend(
          chain.base,
          chain.tip,
          archDirection.copy(FRONT_AXIS).transformDirection(instrument.group.matrixWorld)
        )
      }
      chain.base.updateMatrixWorld(true)
    })
  }

  const place = (lead: FingerTarget, targets: readonly FingerTarget[], roll = 0): void => {
    fingers.forEach((chain) => chain.base.quaternion.copy(chain.posedQuaternion))
    const leadChain = fingers.get(lead.finger)
    if (!leadChain) return
    const landingJoint = lead.knuckle || knuckleOffset ? leadChain.base : leadChain.tip
    if (lead.knuckle) {
      reachableKnuckle(lead.knuckle, lead.point, fingerReach(leadChain), landingPoint)
    } else {
      landingPoint.copy(lead.point)
      if (knuckleOffset) landingPoint.add(knuckleOffset)
    }
    poleWorld.copy(model.position).add(pole)
    Array.from({ length: FINGERTIP_SOLVE_ROUNDS }).forEach(() => {
      instrument.group.localToWorld(wristWorld.copy(landingPoint).add(wristOffset))
      ikSolveTwoBoneChain(arm, wristWorld, poleWorld)
      arm.root.updateMatrixWorld(true)
      turnHand(roll)
      instrument.group.worldToLocal(landingJoint.getWorldPosition(tipLocal))
      wristOffset
        .add(tipLocal.subVectors(landingPoint, tipLocal))
        .clampLength(0, WRIST_OFFSET_LIMIT)
    })
    // Aimed only once the wrist has settled: aiming inside the rounds would let the finger
    // absorb the whole miss and leave the wrist wherever it started.
    aimFingers(lead, targets)
  }

  return { place }
}

/**
 * Builds the two hand solvers: the left hand frets, the right hand plucks or picks, each with its
 * elbow hint, how its hand is turned and where its wrist first hangs.
 * @param model - The character
 * @param instrument - The instrument it plays
 * @param spec - The instrument's grips
 * @param characterHeight - The character's height in world units
 * @returns The fretting and the plucking hand
 */
const createHandSolvers = (
  model: THREE.Object3D,
  instrument: StringedInstrument,
  spec: StringedInstrumentSpec,
  characterHeight: number
): { fretHand: HandSolver; pluckHand: HandSolver } => ({
  fretHand: createHandSolver({
    model,
    instrument,
    side: 'Left',
    handBoneName: LEFT_HAND_BONE,
    pole: new THREE.Vector3(...LEFT_ELBOW_POLE).multiplyScalar(characterHeight),
    handDirection: new THREE.Vector3(...FRET_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...FRET_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...spec.hands.fretWristOffset),
    knuckleOffset:
      spec.hands.fretKnuckleOffset && new THREE.Vector3(...spec.hands.fretKnuckleOffset),
    isParallelOnly: spec.hands.usesPick
  }),
  pluckHand: createHandSolver({
    model,
    instrument,
    side: 'Right',
    handBoneName: RIGHT_HAND_BONE,
    pole: new THREE.Vector3(...(spec.hands.rightElbowPole ?? RIGHT_ELBOW_POLE)).multiplyScalar(
      characterHeight
    ),
    handDirection: new THREE.Vector3(...PLUCK_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...PLUCK_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...spec.hands.pluckWristOffset)
  })
})

/** The character's rig, posed every frame to play whatever instrument notes are sounding. */
export type StringPlayerRig = {
  /**
   * Poses the character for one frame.
   * @param notes - The notes the instrument plays now, lowest first
   * @param frame - What the player hears and is told this frame
   */
  update: (notes: readonly SoundingNote[], frame: PlayFrame) => void
}

const smoothstep = (value: number): number => {
  const clamped = Math.min(1, Math.max(0, value))
  return clamped * clamped * (3 - 2 * clamped)
}

/**
 * How far a pick stroke has come, eased so it starts and ends gently.
 * @param rawProgress - How far through the stroke's share of the note, from 0 to 1
 * @returns The eased progress, from 0 to 1
 */
const strokeProgress = (rawProgress: number): number => smoothstep(rawProgress)

/** The stroke is done this far through it, and the pick lifts off over the rest. */
const STROKE_DONE = 0.85

/**
 * Lifts the pick off the strings only once its stroke is done.
 * @param stroke - The eased progress of the stroke, from 0 to 1
 * @returns How far the pick hovers, from 0 on the strings to 1 fully lifted
 */
const hoverAfterStroke = (stroke: number): number =>
  smoothstep((stroke - STROKE_DONE) / (1 - STROKE_DONE))

/**
 * Writes where a strum starts and ends: across the lowest to the highest string the chord uses,
 * swinging past them on both sides, or a short stroke on the one string of a single note.
 * @param instrument - The instrument
 * @param positions - Every sounding note's string and fret
 * @param fallbackString - The string to strum when nothing sounds
 * @param start - Written with the lowest string's point
 * @param end - Written with the highest string's point
 */
const writeStrumEnds = (
  instrument: StringedInstrument,
  positions: readonly FretPosition[],
  fallbackString: number,
  start: THREE.Vector3,
  end: THREE.Vector3
): void => {
  const strings = positions.map(({ stringIndex }) => stringIndex)
  const lowest = strings.length > 0 ? Math.min(...strings) : fallbackString
  const highest = strings.length > 0 ? Math.max(...strings) : fallbackString
  instrument.pluckPoint(lowest, start)
  instrument.pluckPoint(highest, end)
  const reach = positions.length > 1 ? STRUM_OVERSHOOT : PICK_STROKE_REACH
  start.y += reach
  end.y -= reach
}

const pluckSweep = (progress: number): number =>
  progress < PLUCK_STROKE_FRACTION ? (2 * progress) / PLUCK_STROKE_FRACTION - 1 : 1

/**
 * Straps the instrument to a Mixamo character and drives its skeleton from the notes. The left hand
 * frets one finger per fret, each pressing fingertip on its own string at its fret; the right
 * hand alternates index and middle, each stroke sweeping the fingertip across the string; the
 * head and upper spine nod to the whole mix, hardest on the kick.
 * @param model - The character, in the scene at its final scale
 * @param instrument - The bass or guitar it plays
 * @param spec - The instrument's tuning, size and grips
 * @param nodStyle - How this player moves their head and body to the music
 * @returns The rig to update every frame
 */
export const createStringPlayerRig = (
  model: THREE.Object3D,
  instrument: StringedInstrument,
  spec: StringedInstrumentSpec,
  nodStyle: NodStyle
): StringPlayerRig => {
  const characterHeight = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y
  const bones = readBones(model)
  shortenFingers(model)
  const restQuaternions = new Map(bones.map((bone) => [bone.name, bone.quaternion.clone()]))
  applyHandPose(bones, 'Left', spec.hands.fretPose, restQuaternions)
  applyHandPose(bones, 'Right', spec.hands.pluckPose, restQuaternions)
  if (spec.hands.usesPick) pinch(model)
  const heldPick = spec.hands.usesPick ? holdPick(model, characterHeight) : null
  strapInstrument(model, instrument, spec, characterHeight)

  const { fretHand, pluckHand } = createHandSolvers(model, instrument, spec, characterHeight)
  const waitingPose = createWaitingPose({ model, bones, restQuaternions, characterHeight })

  // Pre-allocated: written every frame, and the loop allocates nothing.
  const fretShape = spec.hands.usesPick
    ? createSpreadFretShape(instrument)
    : createFretHandShape(instrument)
  const thumbTarget: FingerTarget = { finger: 'Thumb', point: new THREE.Vector3() }
  const slapThumb: FingerTarget = { finger: 'Thumb', point: new THREE.Vector3() }
  const pluckTargets: FingerTarget[] = PLUCK_FINGERS.map((finger) => ({
    finger,
    point: new THREE.Vector3()
  }))
  const strumTarget: FingerTarget = { finger: 'Index', point: new THREE.Vector3() }
  const strumStart = new THREE.Vector3()
  const strumEnd = new THREE.Vector3()
  const stringMaterials = instrument.strings.map(
    (string) => string.material as THREE.MeshBasicMaterial
  )

  let fingering: Fingering = { anchorFret: 1, positions: [], presses: [] }
  let pluckedString = 0
  let pluckingSlot = 0
  let isDownStroke = false
  let strokeSeconds = STRUM_SECONDS
  const strumGoal = new THREE.Vector3()
  let secondsSinceOnset = Number.POSITIVE_INFINITY
  let previousProgress = 1
  let wasLongNote = false
  let legato: LegatoState = { articulation: 'pluck' }
  const upperBodyNod = createUpperBodyNod(model, nodStyle)
  const legBounce = createLegBounce(model)

  /**
   * Nods the head, sways the upper spine and bends the knees with the mix, through the smooth,
   * normalized follower.
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   * @param rest - How the player keeps time when quiet
   */
  const nodToAudio = (accent: number, delta: number, rest: RestMotion): void => {
    legBounce.bend(
      upperBodyNod.step(accent, delta, rest) * nodStyle.knees,
      rest.toeLift,
      rest.turnOut
    )
  }

  const playFrets = (note: SoundingNote | undefined, delta: number): void => {
    fretShape.update(fingering, note, delta, {
      isDamped: isDamping(note, wasLongNote),
      vibrato: vibratoOffset(note, secondsSinceOnset),
      legato,
      seconds: secondsSinceOnset
    })
    instrument.thumbPoint(fingering.anchorFret + THUMB_FRET_SLOT, thumbTarget.point)
    fretHand.place(fretShape.lead, [
      ...fretShape.fingers.map((target) =>
        target.finger === fretShape.lead.finger ? fretShape.lead : target
      ),
      thumbTarget
    ])
  }

  /**
   * The plucking finger sweeps across its string and comes to rest past it, toward the thumb;
   * the other hovers over the same string in its own lane, so the two never cross. Slow notes
   * are all played with the index; the middle only alternates in on fast ones.
   * @param note - The lowest note sounding, if any
   */
  const playPluck = (note: SoundingNote | undefined): void => {
    const isDamped = isDamping(note, wasLongNote)
    const bounce = pluckBounce(legato, note, secondsSinceOnset)
    pluckTargets.forEach((target, slot) => {
      instrument.pluckPoint(pluckedString, target.point)
      target.point.x += PLUCK_FINGER_LANES[slot] ?? 0
      if (slot === pluckingSlot) {
        // A linked note is not plucked: the finger stays where the last stroke left it.
        const sweep = note && legato.articulation === 'pluck' ? pluckSweep(note.progress) : 1
        target.point.y += PLUCK_DEPTH * (isDamped ? 0 : sweep)
        target.point.addScaledVector(OFF_STRINGS, PLUCK_BOUNCE_LIFT * bounce)
        return
      }
      target.point.z += isDamped ? 0 : PLUCK_HOVER_LIFT
    })
    pluckHand.place(pluckTargets[pluckingSlot], pluckTargets, PLUCK_BOUNCE_ROLL * bounce)
  }

  /**
   * The thumb strikes the low strings and bounces off; the index hooks under the high ones and
   * pops them out. Damping lays the striking digit back on the string.
   * @param isDamped - Whether the hand is stopping the string
   */
  const playSlap = (isDamped: boolean): void => {
    const stroke = slapStroke(pluckedString)
    const striker = stroke === 'thumb' ? slapThumb : pluckTargets[0]
    instrument.pluckPoint(pluckedString, striker.point)
    striker.point.x += SLAP_TOWARD_NECK
    striker.point.addScaledVector(OFF_STRINGS, isDamped ? 0 : slapLift(stroke, secondsSinceOnset))
    pluckHand.place(striker, [striker], isDamped ? 0 : slapRoll(stroke, secondsSinceOnset))
  }

  /**
   * The pick comes down across the strings the chord uses, lowest to highest, then back up on
   * the next chord, each stroke taking its own fixed time, and hovers over the last
   * string it reached until the next. A single note is picked with a short stroke across its
   * string. The thumb and index keep their grip on the pick throughout.
   * @param isOnset - Whether a note started this frame, which may start the next stroke
   * @param delta - Seconds since the last frame
   */
  const playStrum = (isOnset: boolean, delta: number): void => {
    const isChord = fingering.positions.length > 1
    strokeSeconds += delta
    if (isOnset && strokeSeconds >= (isChord ? STRUM_MIN_SECONDS : PICK_STROKE_MIN_SECONDS)) {
      isDownStroke = !isDownStroke
      strokeSeconds = 0
    }
    writeStrumEnds(instrument, fingering.positions, pluckedString, strumStart, strumEnd)
    const stroke = strokeProgress(strokeSeconds / (isChord ? STRUM_SECONDS : PICK_STROKE_SECONDS))
    const [from, to] = isDownStroke ? [strumStart, strumEnd] : [strumEnd, strumStart]
    strumGoal.lerpVectors(from, to, stroke)
    strumGoal.z += (isChord ? STRUM_HOVER_LIFT : PICK_STROKE_LIFT) * hoverAfterStroke(stroke)
    strumTarget.point.lerp(strumGoal, 1 - Math.exp(-STRUM_FOLLOW_SPEED * delta))
    // No finger is aimed, so the grip never changes: the wrist alone turns with the stroke,
    // cocked against the coming one and swung through it.
    const rollSide = isDownStroke ? 1 : -1
    pluckHand.place(strumTarget, [], isChord ? 0 : PICK_WRIST_ROLL * rollSide * (1 - 2 * stroke))
    if (heldPick) layPickFlat(heldPick, instrument)
  }

  const update = (notes: readonly SoundingNote[], frame: PlayFrame): void => {
    const { accent, delta, isWaiting, isSlap, rest } = frame
    const [note] = notes
    const isOnset = note !== undefined && note.progress < previousProgress
    previousProgress = note ? note.progress : 1
    if (note) wasLongNote = isLongNote(note)
    secondsSinceOnset += delta
    const sinceLastOnset = secondsSinceOnset
    if (isOnset) secondsSinceOnset = 0
    nodToAudio(accent, delta, rest)
    if (note) {
      fingering = fingeringForNotes(
        notes.map(({ midiNote }) => midiNote),
        spec.openStringNotes,
        fingering.anchorFret,
        spec.hands.usesPick ? undefined : HAND_POSITIONS
      )
      pluckedString = fingering.positions[0]?.stringIndex ?? pluckedString
    }
    if (isOnset) {
      // Only a fingerstyle bassist links notes: a pick or a slap strikes every one.
      const press =
        spec.hands.usesPick || isSlap ? undefined : (fingering.presses[0] ?? fingering.positions[0])
      legato = nextLegato(legato, press, sinceLastOnset)
      pluckingSlot = nextPluckSlot(legato, pluckingSlot, sinceLastOnset)
    }
    stringMaterials.forEach((material, stringIndex) =>
      material.color.setHex(
        note && fingering.positions.some((position) => position.stringIndex === stringIndex)
          ? INSTRUMENT_COLORS.activeString
          : INSTRUMENT_COLORS.string
      )
    )
    model.updateMatrixWorld(true)
    waitingPose.restore()
    playFrets(note, delta)
    if (spec.hands.usesPick) playStrum(isOnset, delta)
    else if (isSlap) playSlap(isDamping(note, wasLongNote))
    else playPluck(note)
    waitingPose.blend(isWaiting, delta)
  }

  return { update }
}
