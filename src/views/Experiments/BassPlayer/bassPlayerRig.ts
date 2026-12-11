import * as THREE from 'three'
import {
  applyHandPose,
  ikFindTwoBoneChain,
  ikSolveOneBoneAim,
  ikSolveTwoBoneChain
} from '@webgamekit/rig'
import type { HandSide, TwoBoneIkChain } from '@webgamekit/rig'
import {
  BASS_COLORS,
  BASS_HOLD_BONE,
  BASS_HOLD_OFFSET,
  BASS_LENGTH_TO_HEIGHT,
  BASS_NECK_TILT,
  BASS_NECK_YAW,
  FINGERTIP_SOLVE_ROUNDS,
  FINGER_LENGTH_SCALE,
  FRET_HAND_DIRECTION,
  FRET_CURL_DIRECTION,
  FRET_HAND_SPEED,
  FRET_FINGER_SPEED,
  FRET_PRESS_LIFT,
  FRET_REST_LIFT,
  FRET_KNUCKLE_LINE,
  FRET_WRIST_BEND_LIMIT,
  FRET_KNUCKLE_SPACING,
  FRET_WRIST_OFFSET,
  HAND_DIRECTION_BONE,
  HAND_DIRECTION_BONE_FINGER,
  LEFT_ELBOW_POLE,
  LEFT_HAND_BONE,
  OPEN_STRING_NOTES,
  PLUCK_DEPTH,
  PLUCK_FINGERS,
  PLUCK_FINGER_LANES,
  PLUCK_HOVER_LIFT,
  PLUCK_HAND_DIRECTION,
  PLUCK_HAND_POSE,
  PLUCK_CURL_DIRECTION,
  PLUCK_STROKE_FRACTION,
  PLUCK_WRIST_OFFSET,
  RIGHT_ELBOW_POLE,
  RIGHT_HAND_BONE,
  WRIST_OFFSET_LIMIT
} from './config'
import { fingeringForNotes } from './fretboard'
import { createBeatNod } from './beatNod'
import { createFretHandShaper } from './fretHandShape'
import { createFingerCurlFitter } from './fingerCurlFit'
import type { CurlJoint } from './fingerCurlFit'
import { createHandAimer } from './handAim'
import { choosePluckSlot, fretPressLift } from './plucking'
import { buildStrap } from './strap'
import { createWaitingPose } from './waitingPose'
import type { BassModel, Fingering, FrettingFinger, HandDigit, SoundingBassNote } from './types'

const FINGER_NAMES: FrettingFinger[] = ['Index', 'Middle', 'Ring', 'Pinky']
const HAND_DIGITS: HandDigit[] = [...FINGER_NAMES, 'Thumb']
/** The thumb sits behind the middle finger, one fret above the anchor. */
const THUMB_FRET_SLOT = 1
const FINGER_TIP_JOINT = 4
const FINGER_LAST_JOINT = 3
const OUTER_JOINTS = [2, 3]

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

/**
 * One finger: the knuckle that aims it, the joint at its end, the curl the knuckle rests in, and
 * the two joints past the knuckle with the curl they rest in.
 */
type FingerChain = {
  base: THREE.Bone
  tip: THREE.Bone
  posedQuaternion: THREE.Quaternion
  outerJoints: CurlJoint[]
}

const findFinger = (
  model: THREE.Object3D,
  side: HandSide,
  finger: HandDigit,
  restQuaternions: Map<string, THREE.Quaternion>
): FingerChain => {
  const prefix = `mixamorig${side}Hand${finger}`
  const base = findBone(model, `${prefix}1`)
  const tip = model.getObjectByName(`${prefix}${FINGER_TIP_JOINT}`)
  return {
    base,
    tip: tip instanceof THREE.Bone ? tip : findBone(model, `${prefix}${FINGER_LAST_JOINT}`),
    posedQuaternion: base.quaternion.clone(),
    outerJoints: OUTER_JOINTS.map((joint) => {
      const bone = findBone(model, `${prefix}${joint}`)
      return {
        bone,
        rest: restQuaternions.get(bone.name)?.clone() ?? bone.quaternion.clone(),
        posed: bone.quaternion.clone()
      }
    })
  }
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
 * Hangs the bass on the character's chest on its strap, sized to the character, so it follows
 * the body.
 * @param model - The character, already in the scene at its final scale
 * @param bass - The bass to hang
 * @param characterHeight - The character's height in world units
 */
const strapBass = (model: THREE.Object3D, bass: BassModel, characterHeight: number): void => {
  model.updateMatrixWorld(true)
  const holdBone = findBone(model, BASS_HOLD_BONE)
  holdBone.getWorldPosition(bass.group.position)
  bass.group.position.addScaledVector(new THREE.Vector3(...BASS_HOLD_OFFSET), characterHeight)
  bass.group.scale.setScalar(characterHeight * BASS_LENGTH_TO_HEIGHT)
  bass.group.rotation.set(0, BASS_NECK_YAW, BASS_NECK_TILT, 'YZX')
  model.parent?.add(bass.group)
  holdBone.attach(bass.group)
  buildStrap(model, bass, holdBone, characterHeight)
}

/** A fingertip and where it should land, in the bass's own space. */
type FingerTarget = { finger: HandDigit; point: THREE.Vector3 }

/** Places one hand so the chosen fingertips land on their points on the bass. */
type HandSolver = {
  /**
   * @param lead - The finger whose tip the wrist is moved for
   * @param targets - Every finger to aim at its point, the lead included
   */
  place: (lead: FingerTarget, targets: readonly FingerTarget[]) => void
  /**
   * The curl a digit's joint returns to before it is solved each frame, written in place to
   * change the hand's shape.
   * @param finger - The digit
   * @param joint - The joint, 1 for the knuckle to 3 for the last
   * @returns Its posed rotation, or undefined for a joint the hand lacks
   */
  posedJoint: (finger: HandDigit, joint: number) => THREE.Quaternion | undefined
}

type HandSolverOptions = {
  model: THREE.Object3D
  bass: BassModel
  side: HandSide
  handBoneName: string
  pole: THREE.Vector3
  handDirection: THREE.Vector3
  curlDirection: THREE.Vector3
  wristOffset: THREE.Vector3
  restQuaternions: Map<string, THREE.Quaternion>
  /**
   * The most the wrist may bend, in radians, between the forearm's line and the hand's. A hand
   * turned further than this from where the arm points reads as a step at the wrist; the hand
   * is eased back toward the forearm's line instead, so the two make one gentle arch.
   */
  maxWristBend?: number
  /** Whether each finger's curl is scaled until its tip reaches its point, not just aimed at it. */
  fitsCurl?: boolean
  /**
   * When set, the lead finger's knuckle lands on this line along the neck at its note's fret,
   * instead of its tip on the note.
   */
  knuckleLine?: { y: number; z: number }
}

/**
 * Solves one arm from the hand back. The arm's two bone IK only reaches for a wrist, so each
 * round solves the arm, turns the hand, measures where the lead finger landed (its tip, or its
 * knuckle when the hand has a knuckle offset) and moves the wrist target by the miss. The correction is kept for
 * the next frame, so a few rounds a frame are enough to settle.
 * @param options - The rig, the bass, the arm and its hints
 * @returns The solver for that hand
 */
const createHandSolver = (options: HandSolverOptions): HandSolver => {
  const {
    model,
    bass,
    side,
    handBoneName,
    pole,
    handDirection,
    curlDirection,
    wristOffset,
    knuckleLine,
    restQuaternions,
    fitsCurl,
    maxWristBend
  } = options
  const arm = findChain(model, handBoneName)
  const directionBone = findBone(model, `mixamorig${side}Hand${HAND_DIRECTION_BONE}`)
  const fingers = new Map(
    HAND_DIGITS.map((finger) => [finger, findFinger(model, side, finger, restQuaternions)] as const)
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
  const fitCurl = createFingerCurlFitter()

  const forearmDirection = new THREE.Vector3()
  const forearmEnd = new THREE.Vector3()
  const bendAxis = new THREE.Vector3()

  /** Pulls the hand's direction in toward the forearm's line until the wrist bends no more than allowed. */
  const limitWristBend = (): void => {
    if (maxWristBend === undefined) return
    arm.mid.getWorldPosition(forearmDirection)
    forearmDirection.subVectors(arm.end.getWorldPosition(forearmEnd), forearmDirection).normalize()
    if (desiredDirection.angleTo(forearmDirection) <= maxWristBend) return
    bendAxis.crossVectors(forearmDirection, desiredDirection).normalize()
    desiredDirection.copy(forearmDirection).applyAxisAngle(bendAxis, maxWristBend)
  }

  /** Points the fingers' way on the bass, then rolls the hand until they curl the right way. */
  const turnHand = (): void => {
    desiredDirection.copy(handDirection).transformDirection(bass.group.matrixWorld)
    limitWristBend()
    aimHand(
      desiredDirection,
      desiredCurl.copy(curlDirection).transformDirection(bass.group.matrixWorld)
    )
  }

  const aimFingers = (targets: readonly FingerTarget[]): void =>
    targets.forEach(({ finger, point }) => {
      const chain = fingers.get(finger)
      if (!chain) return
      bass.group.localToWorld(pointWorld.copy(point))
      if (fitsCurl) fitCurl(chain.base, chain.tip, chain.outerJoints, pointWorld)
      ikSolveOneBoneAim(chain.base, chain.tip, pointWorld)
      chain.base.updateMatrixWorld(true)
    })

  const place = (lead: FingerTarget, targets: readonly FingerTarget[]): void => {
    fingers.forEach((chain) => {
      chain.base.quaternion.copy(chain.posedQuaternion)
      chain.outerJoints.forEach(({ bone, posed }) => bone.quaternion.copy(posed))
    })
    const leadChain = fingers.get(lead.finger)
    if (!leadChain) return
    const landingJoint = knuckleLine ? leadChain.base : leadChain.tip
    landingPoint.copy(lead.point)
    if (knuckleLine) landingPoint.set(lead.point.x, knuckleLine.y, knuckleLine.z)
    poleWorld.copy(model.position).add(pole)
    Array.from({ length: FINGERTIP_SOLVE_ROUNDS }).forEach(() => {
      bass.group.localToWorld(wristWorld.copy(landingPoint).add(wristOffset))
      ikSolveTwoBoneChain(arm, wristWorld, poleWorld)
      arm.root.updateMatrixWorld(true)
      turnHand()
      bass.group.worldToLocal(landingJoint.getWorldPosition(tipLocal))
      wristOffset
        .add(tipLocal.subVectors(landingPoint, tipLocal))
        .clampLength(0, WRIST_OFFSET_LIMIT)
    })
    // Aimed only once the wrist has settled: aiming inside the rounds would let the finger
    // absorb the whole miss and leave the wrist wherever it started.
    aimFingers(targets)
  }

  const posedJoint = (finger: HandDigit, joint: number): THREE.Quaternion | undefined => {
    const chain = fingers.get(finger)
    return joint === 1 ? chain?.posedQuaternion : chain?.outerJoints[joint - OUTER_JOINTS[0]]?.posed
  }

  return { place, posedJoint }
}

/** The character's rig, posed every frame to play whatever bass notes are sounding. */
export type BassPlayerRig = {
  /**
   * Poses the character for one frame.
   * @param notes - The bass notes sounding, lowest first
   * @param accent - How hard the whole mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   * @param isWaiting - Whether the song is still loading, which holds the waiting pose
   */
  update: (
    notes: readonly SoundingBassNote[],
    accent: number,
    delta: number,
    isWaiting: boolean
  ) => void
}

const pluckSweep = (progress: number): number =>
  progress < PLUCK_STROKE_FRACTION ? (2 * progress) / PLUCK_STROKE_FRACTION - 1 : 1

/**
 * Straps the bass to a Mixamo character and drives its skeleton from the notes. The left hand
 * frets one finger per fret, each pressing fingertip on its own string at its fret; the right
 * hand alternates index and middle, each stroke sweeping the fingertip across the string; the
 * head and upper spine nod to the whole mix, hardest on the kick.
 * @param model - The character, in the scene at its final scale
 * @param bass - The bass it plays
 * @returns The rig to update every frame
 */
export const createBassPlayerRig = (model: THREE.Object3D, bass: BassModel): BassPlayerRig => {
  const characterHeight = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y
  const bones = readBones(model)
  shortenFingers(model)
  const restQuaternions = new Map(bones.map((bone) => [bone.name, bone.quaternion.clone()]))
  const fretShaper = createFretHandShaper(model, bones, restQuaternions)
  applyHandPose(bones, 'Right', PLUCK_HAND_POSE, restQuaternions)
  strapBass(model, bass, characterHeight)

  const solverBase = { model, bass, restQuaternions }
  const fretHand = createHandSolver({
    ...solverBase,
    side: 'Left',
    handBoneName: LEFT_HAND_BONE,
    pole: new THREE.Vector3(...LEFT_ELBOW_POLE).multiplyScalar(characterHeight),
    handDirection: new THREE.Vector3(...FRET_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...FRET_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...FRET_WRIST_OFFSET),
    knuckleLine: FRET_KNUCKLE_LINE,
    maxWristBend: FRET_WRIST_BEND_LIMIT,
    fitsCurl: true
  })
  const pluckHand = createHandSolver({
    ...solverBase,
    side: 'Right',
    handBoneName: RIGHT_HAND_BONE,
    pole: new THREE.Vector3(...RIGHT_ELBOW_POLE).multiplyScalar(characterHeight),
    handDirection: new THREE.Vector3(...PLUCK_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...PLUCK_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...PLUCK_WRIST_OFFSET)
  })
  const waitingPose = createWaitingPose({ model, bones, restQuaternions, characterHeight })
  const beatNod = createBeatNod(model)

  // Pre-allocated: written every frame, and the loop allocates nothing.
  const fretTargets: FingerTarget[] = FINGER_NAMES.map((finger) => ({
    finger,
    point: new THREE.Vector3()
  }))
  const fretGoals = FINGER_NAMES.map(() => new THREE.Vector3())
  const thumbTarget: FingerTarget = { finger: 'Thumb', point: new THREE.Vector3() }
  const fretLead: FingerTarget = { finger: 'Index', point: new THREE.Vector3() }
  const fretLeadGoal = new THREE.Vector3()
  const thumbGoal = new THREE.Vector3()
  const pluckTargets: FingerTarget[] = PLUCK_FINGERS.map((finger) => ({
    finger,
    point: new THREE.Vector3()
  }))
  const stringMaterials = bass.strings.map((string) => string.material as THREE.MeshBasicMaterial)

  let fingering: Fingering = { anchorFret: 1, positions: [], presses: [] }
  let pluckedString = 0
  let pluckingSlot = 0
  let secondsSinceOnset = Number.POSITIVE_INFINITY
  let previousProgress = 1

  bass.fretPoint({ stringIndex: 0, fret: fingering.anchorFret }, fretLead.point)
  bass.thumbPoint(fingering.anchorFret + THUMB_FRET_SLOT, thumbTarget.point)

  /**
   * One finger per fret: each finger either presses its note or rests lightly on the lead string
   * at its own fret, so the whole hand spans the four frets above the anchor with every fingertip
   * on the strings. The pressing finger comes down from a lift at the start of its note and
   * lifts at the end; every fingertip eases toward its spot rather than jumping.
   * @param leadStringIndex - The string the lead finger plays, which idle fingers rest on
   * @param note - The lowest bass note sounding, if any
   * @param delta - Seconds since the last frame
   */
  const placeFretFingers = (
    leadStringIndex: number,
    note: SoundingBassNote | undefined,
    delta: number
  ): void => {
    const pressLift = note ? FRET_PRESS_LIFT * fretPressLift(note.progress) : FRET_PRESS_LIFT
    const ease = 1 - Math.exp(-FRET_FINGER_SPEED * delta)
    const alongNeckEase = 1 - Math.exp(-FRET_HAND_SPEED * delta)
    fretTargets.forEach((target, slot) => {
      const goal = fretGoals[slot]
      const press = fingering.presses.find(({ finger }) => finger === target.finger)
      if (press) {
        bass.fretPoint(press, goal)
        goal.setZ(goal.z + pressLift)
      } else {
        bass.fretPoint({ stringIndex: leadStringIndex, fret: fingering.anchorFret }, goal)
        goal.setX(goal.x - slot * FRET_KNUCKLE_SPACING)
        goal.setZ(goal.z + FRET_REST_LIFT)
      }
      // Travel along the neck keeps the hand's pace, or the fingers outrun the palm on a jump.
      const { x: alongNeck } = target.point
      target.point.lerp(goal, ease).setX(alongNeck + (goal.x - alongNeck) * alongNeckEase)
    })
  }

  const playFrets = (note: SoundingBassNote | undefined, delta: number): void => {
    const [leadPress] = fingering.presses
    const leadStringIndex = leadPress?.stringIndex ?? pluckedString
    fretShaper.shape(leadStringIndex, delta, fretHand.posedJoint)
    placeFretFingers(leadStringIndex, note, delta)
    fretLead.finger = leadPress?.finger ?? 'Index'
    fretLeadGoal.copy(fretGoals[FINGER_NAMES.indexOf(fretLead.finger)] ?? fretLeadGoal)
    fretLead.point.lerp(fretLeadGoal, 1 - Math.exp(-FRET_HAND_SPEED * delta))
    thumbTarget.point.lerp(
      bass.thumbPoint(fingering.anchorFret + THUMB_FRET_SLOT, thumbGoal),
      1 - Math.exp(-FRET_HAND_SPEED * delta)
    )
    fretHand.place(fretLead, [
      ...fretTargets.map((target) => (target.finger === fretLead.finger ? fretLead : target)),
      thumbTarget
    ])
  }

  /**
   * The plucking finger sweeps across its string and comes to rest past it, toward the thumb;
   * the other hovers over the same string in its own lane, so the two never cross. Slow notes
   * are all played with the index; the middle only alternates in on fast ones.
   * @param note - The lowest bass note sounding, if any
   * @param isOnset - Whether that note started this frame, which starts a new stroke
   * @param delta - Seconds since the last frame
   */
  const playPluck = (note: SoundingBassNote | undefined, isOnset: boolean, delta: number): void => {
    secondsSinceOnset += delta
    if (isOnset) {
      pluckingSlot = choosePluckSlot(pluckingSlot, secondsSinceOnset)
      secondsSinceOnset = 0
    }
    pluckTargets.forEach((target, slot) => {
      bass.pluckPoint(pluckedString, target.point)
      target.point.x += PLUCK_FINGER_LANES[slot] ?? 0
      if (slot === pluckingSlot) {
        target.point.y += PLUCK_DEPTH * (note ? pluckSweep(note.progress) : 1)
        return
      }
      target.point.z += PLUCK_HOVER_LIFT
    })
    pluckHand.place(pluckTargets[pluckingSlot], pluckTargets)
  }

  const update = (
    notes: readonly SoundingBassNote[],
    accent: number,
    delta: number,
    isWaiting: boolean
  ): void => {
    const [note] = notes
    const isOnset = note !== undefined && note.progress < previousProgress
    previousProgress = note ? note.progress : 1
    beatNod.step(accent, delta)
    if (note) {
      fingering = fingeringForNotes(
        notes.map(({ midiNote }) => midiNote),
        OPEN_STRING_NOTES,
        fingering.anchorFret
      )
      pluckedString = fingering.positions[0]?.stringIndex ?? pluckedString
    }
    stringMaterials.forEach((material, stringIndex) =>
      material.color.setHex(
        note && fingering.positions.some((position) => position.stringIndex === stringIndex)
          ? BASS_COLORS.activeString
          : BASS_COLORS.string
      )
    )
    model.updateMatrixWorld(true)
    waitingPose.restore()
    playFrets(note, delta)
    playPluck(note, isOnset, delta)
    waitingPose.blend(isWaiting, delta)
  }

  return { update }
}
