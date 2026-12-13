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
  FRET_HAND_POSE,
  FRET_WRIST_OFFSET,
  HAND_DIRECTION_BONE,
  HAND_DIRECTION_BONE_FINGER,
  HEAD_NOD_ANGLE,
  LEFT_ELBOW_POLE,
  LEFT_HAND_BONE,
  NECK_BONE,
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
  SPINE_BONE,
  SPINE_SWAY_ANGLE,
  WRIST_OFFSET_LIMIT,
  SLAP_TOWARD_NECK,
  FRET_FINGER_SPREAD
} from './config'
import { fingeringForNotes } from './fretboard'
import { HAND_POSITIONS } from './handPositions'
import { createFretHandShape, reachableKnuckle } from './fretHandShape'
import { createHandAimer, parallelTip, squareFingerBend } from './handAim'
import { createHeadNod } from './headNod'
import { createLegBounce } from './legBounce'
import { choosePluckSlot } from './plucking'
import { isDamping, isLongNote, slapLift, slapRoll, slapStroke, vibratoOffset } from './technique'
import { buildStrap } from './strap'
import { createWaitingPose } from './waitingPose'
import type {
  BassModel,
  FingerTarget,
  Fingering,
  FrettingFinger,
  HandDigit,
  SoundingBassNote
} from './types'

const X_AXIS = new THREE.Vector3(1, 0, 0)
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

/** Places one hand so the chosen fingertips land on their points on the bass. */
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
  bass: BassModel
  side: HandSide
  handBoneName: string
  pole: THREE.Vector3
  handDirection: THREE.Vector3
  curlDirection: THREE.Vector3
  wristOffset: THREE.Vector3
}

/**
 * Solves one arm from the hand back. The arm's two bone IK only reaches for a wrist, so each
 * round solves the arm, turns the hand, measures where the lead finger landed (its tip, or its
 * knuckle when the lead names where that goes) and moves the wrist target by the miss. The correction is kept for
 * the next frame, so a few rounds a frame are enough to settle.
 * @param options - The rig, the bass, the arm and its hints
 * @returns The solver for that hand
 */
const createHandSolver = (options: HandSolverOptions): HandSolver => {
  const { model, bass, side, handBoneName, pole, handDirection, curlDirection, wristOffset } =
    options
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
   * @returns The span, in the bass's unit
   */
  const fingerReach = ({ base, tip }: { base: THREE.Bone; tip: THREE.Bone }): number => {
    base.updateWorldMatrix(true, true)
    return (
      base.getWorldPosition(pointWorld).distanceTo(tip.getWorldPosition(tipLocal)) /
      bass.group.getWorldScale(scaleWorld).x
    )
  }

  /**
   * Points the fingers' way on the bass, then rolls the hand until they curl the right way.
   * @param roll - A further turn of the wrist, as a slap needs
   */
  const turnHand = (roll: number): void => {
    aimHand(
      desiredDirection.copy(handDirection).transformDirection(bass.group.matrixWorld),
      desiredCurl
        .copy(curlDirection)
        .applyAxisAngle(handDirection, roll)
        .transformDirection(bass.group.matrixWorld)
    )
  }

  /**
   * A knuckle's place in the bass's own space.
   * @param chain - The finger
   * @param target - Receives the position
   * @returns The target
   */
  const knuckleOf = ({ base }: { base: THREE.Bone }, target: THREE.Vector3): THREE.Vector3 =>
    bass.group.worldToLocal(base.getWorldPosition(target))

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
        pointWorld.x += (point.x - pointWorld.x) * FRET_FINGER_SPREAD
        pointWorld.y += point.y - lead.point.y
        pointWorld.z = point.z
      }
      ikSolveOneBoneAim(chain.base, chain.tip, bass.group.localToWorld(pointWorld))
      // Fretting fingers arch away from the fretboard, the bass's own front.
      if (side === 'Left' && finger !== 'Thumb') {
        chain.base.updateMatrixWorld(true)
        squareFingerBend(
          chain.base,
          chain.tip,
          archDirection.copy(FRONT_AXIS).transformDirection(bass.group.matrixWorld)
        )
      }
      chain.base.updateMatrixWorld(true)
    })
  }

  const place = (lead: FingerTarget, targets: readonly FingerTarget[], roll = 0): void => {
    fingers.forEach((chain) => chain.base.quaternion.copy(chain.posedQuaternion))
    const leadChain = fingers.get(lead.finger)
    if (!leadChain) return
    const landingJoint = lead.knuckle ? leadChain.base : leadChain.tip
    if (lead.knuckle) {
      reachableKnuckle(lead.knuckle, lead.point, fingerReach(leadChain), landingPoint)
    } else landingPoint.copy(lead.point)
    poleWorld.copy(model.position).add(pole)
    Array.from({ length: FINGERTIP_SOLVE_ROUNDS }).forEach(() => {
      bass.group.localToWorld(wristWorld.copy(landingPoint).add(wristOffset))
      ikSolveTwoBoneChain(arm, wristWorld, poleWorld)
      arm.root.updateMatrixWorld(true)
      turnHand(roll)
      bass.group.worldToLocal(landingJoint.getWorldPosition(tipLocal))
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

/** The character's rig, posed every frame to play whatever bass notes are sounding. */
export type BassPlayerRig = {
  /**
   * Poses the character for one frame.
   * @param notes - The bass notes sounding, lowest first
   * @param accent - How hard the whole mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   * @param isWaiting - Whether the song is still loading, which holds the waiting pose
   * @param isSlap - Whether the song is slapped rather than plucked
   */
  update: (
    notes: readonly SoundingBassNote[],
    accent: number,
    delta: number,
    isWaiting: boolean,
    isSlap: boolean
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
  applyHandPose(bones, 'Left', FRET_HAND_POSE, restQuaternions)
  applyHandPose(bones, 'Right', PLUCK_HAND_POSE, restQuaternions)
  strapBass(model, bass, characterHeight)

  const fretHand = createHandSolver({
    model,
    bass,
    side: 'Left',
    handBoneName: LEFT_HAND_BONE,
    pole: new THREE.Vector3(...LEFT_ELBOW_POLE).multiplyScalar(characterHeight),
    handDirection: new THREE.Vector3(...FRET_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...FRET_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...FRET_WRIST_OFFSET)
  })
  const pluckHand = createHandSolver({
    model,
    bass,
    side: 'Right',
    handBoneName: RIGHT_HAND_BONE,
    pole: new THREE.Vector3(...RIGHT_ELBOW_POLE).multiplyScalar(characterHeight),
    handDirection: new THREE.Vector3(...PLUCK_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...PLUCK_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...PLUCK_WRIST_OFFSET)
  })
  const waitingPose = createWaitingPose({ model, bones, restQuaternions, characterHeight })
  const neck = findBone(model, NECK_BONE)
  const spine = findBone(model, SPINE_BONE)
  const neckRest = neck.quaternion.clone()
  const spineRest = spine.quaternion.clone()

  // Pre-allocated: written every frame, and the loop allocates nothing.
  const beatTurn = new THREE.Quaternion()
  const fretShape = createFretHandShape(bass)
  const thumbTarget: FingerTarget = { finger: 'Thumb', point: new THREE.Vector3() }
  const slapThumb: FingerTarget = { finger: 'Thumb', point: new THREE.Vector3() }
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
  let wasLongNote = false
  const headNod = createHeadNod()
  const legBounce = createLegBounce(model)

  /**
   * Nods the head, sways the upper spine and bends the knees with the mix, through the smooth,
   * normalized follower.
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   */
  const nodToAudio = (accent: number, delta: number): void => {
    const nod = headNod.step(accent, delta)
    legBounce.bend(nod)
    neck.quaternion.copy(neckRest).multiply(beatTurn.setFromAxisAngle(X_AXIS, HEAD_NOD_ANGLE * nod))
    spine.quaternion
      .copy(spineRest)
      .multiply(beatTurn.setFromAxisAngle(X_AXIS, SPINE_SWAY_ANGLE * nod))
  }

  const playFrets = (note: SoundingBassNote | undefined, delta: number): void => {
    fretShape.update(fingering, note, delta, {
      isDamped: isDamping(note, wasLongNote),
      vibrato: vibratoOffset(note, secondsSinceOnset)
    })
    bass.thumbPoint(fingering.anchorFret + THUMB_FRET_SLOT, thumbTarget.point)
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
   * @param note - The lowest bass note sounding, if any
   */
  const playPluck = (note: SoundingBassNote | undefined): void => {
    const isDamped = isDamping(note, wasLongNote)
    pluckTargets.forEach((target, slot) => {
      bass.pluckPoint(pluckedString, target.point)
      target.point.x += PLUCK_FINGER_LANES[slot] ?? 0
      if (slot === pluckingSlot) {
        const sweep = note ? pluckSweep(note.progress) : 1
        target.point.y += PLUCK_DEPTH * (isDamped ? 0 : sweep)
        return
      }
      target.point.z += isDamped ? 0 : PLUCK_HOVER_LIFT
    })
    pluckHand.place(pluckTargets[pluckingSlot], pluckTargets)
  }

  /**
   * The thumb strikes the low strings and bounces off; the index hooks under the high ones and
   * pops them out. Damping lays the striking digit back on the string.
   * @param isDamped - Whether the hand is stopping the string
   */
  const playSlap = (isDamped: boolean): void => {
    const stroke = slapStroke(pluckedString)
    const striker = stroke === 'thumb' ? slapThumb : pluckTargets[0]
    bass.pluckPoint(pluckedString, striker.point)
    striker.point.x += SLAP_TOWARD_NECK
    striker.point.z += isDamped ? 0 : slapLift(stroke, secondsSinceOnset)
    pluckHand.place(striker, [striker], isDamped ? 0 : slapRoll(stroke, secondsSinceOnset))
  }

  const update = (
    notes: readonly SoundingBassNote[],
    accent: number,
    delta: number,
    isWaiting: boolean,
    isSlap: boolean
  ): void => {
    const [note] = notes
    const isOnset = note !== undefined && note.progress < previousProgress
    previousProgress = note ? note.progress : 1
    if (note) wasLongNote = isLongNote(note)
    secondsSinceOnset += delta
    if (isOnset) {
      pluckingSlot = choosePluckSlot(pluckingSlot, secondsSinceOnset)
      secondsSinceOnset = 0
    }
    nodToAudio(accent, delta)
    if (note) {
      fingering = fingeringForNotes(
        notes.map(({ midiNote }) => midiNote),
        OPEN_STRING_NOTES,
        fingering.anchorFret,
        HAND_POSITIONS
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
    if (isSlap) playSlap(isDamping(note, wasLongNote))
    else playPluck(note)
    waitingPose.blend(isWaiting, delta)
  }

  return { update }
}
