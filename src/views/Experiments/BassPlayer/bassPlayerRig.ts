import * as THREE from 'three'
import {
  applyHandPose,
  ikApplyWorldDirectionToBone,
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
  BEATS_PER_CYCLE,
  FINGERTIP_SOLVE_ROUNDS,
  FRET_HAND_DIRECTION,
  FRET_CURL_DIRECTION,
  FRET_HAND_POSE,
  FRET_HAND_SPEED,
  FRET_HOVER_LIFT,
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
  PLUCK_HAND_DIRECTION,
  PLUCK_HAND_POSE,
  PLUCK_CURL_DIRECTION,
  PLUCK_STROKE_FRACTION,
  PLUCK_WRIST_OFFSET,
  RIGHT_ELBOW_POLE,
  RIGHT_HAND_BONE,
  SPINE_BONE,
  SPINE_SWAY_ANGLE,
  WRIST_OFFSET_LIMIT
} from './config'
import { fingeringForNotes } from './fretboard'
import type { BassModel, Fingering, FrettingFinger, SoundingBassNote } from './types'

const X_AXIS = new THREE.Vector3(1, 0, 0)
const FINGER_NAMES: FrettingFinger[] = ['Index', 'Middle', 'Ring', 'Pinky']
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

const findFinger = (model: THREE.Object3D, side: HandSide, finger: FrettingFinger): FingerChain => {
  const prefix = `mixamorig${side}Hand${finger}`
  const base = findBone(model, `${prefix}1`)
  const tip = model.getObjectByName(`${prefix}${FINGER_TIP_JOINT}`)
  return {
    base,
    tip: tip instanceof THREE.Bone ? tip : findBone(model, `${prefix}${FINGER_LAST_JOINT}`),
    posedQuaternion: base.quaternion.clone()
  }
}

/**
 * Hangs the bass on the character's spine, sized to the character, so it follows the body.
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
}

/** A fingertip and where it should land, in the bass's own space. */
type FingerTarget = { finger: FrettingFinger; point: THREE.Vector3 }

/** Places one hand so the chosen fingertips land on their points on the bass. */
type HandSolver = {
  /**
   * @param lead - The finger whose tip the wrist is moved for
   * @param targets - Every finger to aim at its point, the lead included
   */
  place: (lead: FingerTarget, targets: readonly FingerTarget[]) => void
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
 * Solves one arm from the fingertip back. The arm's two bone IK only reaches for a wrist, so
 * each round solves the arm, turns the hand, aims the fingers, measures where the lead
 * fingertip actually landed and moves the wrist target by the miss. The correction is kept for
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
    FINGER_NAMES.map((finger) => [finger, findFinger(model, side, finger)] as const)
  )
  // Pre-allocated: written every frame, and the loop allocates nothing.
  const wristWorld = new THREE.Vector3()
  const poleWorld = new THREE.Vector3()
  const pointWorld = new THREE.Vector3()
  const currentDirection = new THREE.Vector3()
  const desiredDirection = new THREE.Vector3()
  const handWorld = new THREE.Vector3()
  const tipLocal = new THREE.Vector3()
  const currentCurl = new THREE.Vector3()
  const desiredCurl = new THREE.Vector3()
  const curlTip = fingers.get(HAND_DIRECTION_BONE_FINGER)?.tip ?? directionBone

  const readHandDirection = (): THREE.Vector3 => {
    arm.end.getWorldPosition(handWorld)
    return directionBone.getWorldPosition(currentDirection).sub(handWorld).normalize()
  }

  /**
   * Which way the resting fingers curl, read off the hand rather than assumed: the middle
   * fingertip's offset from its knuckle, square to the hand's direction.
   * @returns The curl direction, normalized, in world space
   */
  const readCurl = (): THREE.Vector3 => {
    curlTip.getWorldPosition(currentCurl).sub(directionBone.getWorldPosition(handWorld))
    return currentCurl.projectOnPlane(readHandDirection()).normalize()
  }

  /** Points the fingers' way, then rolls the hand about it until they curl the right way. */
  const turnHand = (): void => {
    desiredDirection.copy(handDirection).transformDirection(bass.group.matrixWorld)
    ikApplyWorldDirectionToBone(arm.end, readHandDirection(), desiredDirection)
    arm.end.updateMatrixWorld(true)
    readCurl()
    desiredCurl
      .copy(curlDirection)
      .transformDirection(bass.group.matrixWorld)
      .projectOnPlane(currentDirection)
      .normalize()
    ikApplyWorldDirectionToBone(arm.end, currentCurl, desiredCurl)
    arm.end.updateMatrixWorld(true)
  }

  const aimFingers = (targets: readonly FingerTarget[]): void =>
    targets.forEach(({ finger, point }) => {
      const chain = fingers.get(finger)
      if (!chain) return
      ikSolveOneBoneAim(chain.base, chain.tip, bass.group.localToWorld(pointWorld.copy(point)))
      chain.base.updateMatrixWorld(true)
    })

  const place = (lead: FingerTarget, targets: readonly FingerTarget[]): void => {
    fingers.forEach((chain) => chain.base.quaternion.copy(chain.posedQuaternion))
    const leadTip = fingers.get(lead.finger)?.tip
    if (!leadTip) return
    poleWorld.copy(model.position).add(pole)
    Array.from({ length: FINGERTIP_SOLVE_ROUNDS }).forEach(() => {
      bass.group.localToWorld(wristWorld.copy(lead.point).add(wristOffset))
      ikSolveTwoBoneChain(arm, wristWorld, poleWorld)
      arm.root.updateMatrixWorld(true)
      turnHand()
      bass.group.worldToLocal(leadTip.getWorldPosition(tipLocal))
      wristOffset.add(tipLocal.subVectors(lead.point, tipLocal)).clampLength(0, WRIST_OFFSET_LIMIT)
    })
    // Aimed only once the wrist has settled: aiming inside the rounds would let the finger
    // absorb the whole miss and leave the wrist wherever it started.
    aimFingers(targets)
  }

  return { place }
}

/** The character's rig, posed every frame to play whatever bass notes are sounding. */
export type BassPlayerRig = {
  /**
   * Poses the character for one frame.
   * @param notes - The bass notes sounding, lowest first
   * @param cycle - Playback position in cycles, for the beat
   * @param delta - Seconds since the last frame
   */
  update: (notes: readonly SoundingBassNote[], cycle: number, delta: number) => void
}

const pluckSweep = (progress: number): number =>
  progress < PLUCK_STROKE_FRACTION ? (2 * progress) / PLUCK_STROKE_FRACTION - 1 : 1

/**
 * Straps the bass to a Mixamo character and drives its skeleton from the notes. The left hand
 * frets one finger per fret, each pressing fingertip on its own string at its fret; the right
 * hand alternates index and middle, each stroke sweeping the fingertip across the string; the
 * head and upper spine bob on the beat.
 * @param model - The character, in the scene at its final scale
 * @param bass - The bass it plays
 * @returns The rig to update every frame
 */
export const createBassPlayerRig = (model: THREE.Object3D, bass: BassModel): BassPlayerRig => {
  const characterHeight = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y
  const bones = readBones(model)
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
  const neck = findBone(model, NECK_BONE)
  const spine = findBone(model, SPINE_BONE)
  const neckRest = neck.quaternion.clone()
  const spineRest = spine.quaternion.clone()

  // Pre-allocated: written every frame, and the loop allocates nothing.
  const beatTurn = new THREE.Quaternion()
  const fretTargets: FingerTarget[] = FINGER_NAMES.map((finger) => ({
    finger,
    point: new THREE.Vector3()
  }))
  const fretLead: FingerTarget = { finger: 'Index', point: new THREE.Vector3() }
  const fretLeadGoal = new THREE.Vector3()
  const pluckTargets: FingerTarget[] = PLUCK_FINGERS.map((finger) => ({
    finger,
    point: new THREE.Vector3()
  }))
  const stringMaterials = bass.strings.map((string) => string.material as THREE.MeshBasicMaterial)

  let fingering: Fingering = { anchorFret: 1, positions: [], presses: [] }
  let pluckedString = 0
  let strokeCount = 0
  let previousProgress = 1

  bass.fretPoint({ stringIndex: 0, fret: fingering.anchorFret }, fretLead.point)

  const bobOnBeat = (cycle: number): void => {
    const bounce = (1 - Math.cos(cycle * BEATS_PER_CYCLE * Math.PI * 2)) / 2
    neck.quaternion
      .copy(neckRest)
      .multiply(beatTurn.setFromAxisAngle(X_AXIS, HEAD_NOD_ANGLE * bounce))
    spine.quaternion
      .copy(spineRest)
      .multiply(beatTurn.setFromAxisAngle(X_AXIS, SPINE_SWAY_ANGLE * bounce))
  }

  /**
   * One finger per fret: each finger either presses its note or hovers over its own fret on the
   * lead string, so the whole hand spans the four frets above the anchor.
   * @param leadStringIndex - The string the lead finger plays, which idle fingers hover over
   */
  const placeFretFingers = (leadStringIndex: number): void => {
    fretTargets.forEach((target, slot) => {
      const press = fingering.presses.find(({ finger }) => finger === target.finger)
      if (press) {
        bass.fretPoint(press, target.point)
        return
      }
      bass.fretPoint(
        { stringIndex: leadStringIndex, fret: fingering.anchorFret + slot },
        target.point
      )
      target.point.setZ(target.point.z + FRET_HOVER_LIFT)
    })
  }

  const playFrets = (delta: number): void => {
    const [leadPress] = fingering.presses
    const leadStringIndex = leadPress?.stringIndex ?? pluckedString
    placeFretFingers(leadStringIndex)
    fretLead.finger = leadPress?.finger ?? 'Index'
    fretLeadGoal.copy(
      fretTargets.find(({ finger }) => finger === fretLead.finger)?.point ?? fretLeadGoal
    )
    fretLead.point.lerp(fretLeadGoal, 1 - Math.exp(-FRET_HAND_SPEED * delta))
    fretHand.place(
      fretLead,
      fretTargets.map((target) => (target.finger === fretLead.finger ? fretLead : target))
    )
  }

  /**
   * The plucking finger sweeps across its string and comes to rest past it, toward the thumb;
   * the other hovers ready over the next string.
   * @param note - The lowest bass note sounding, if any
   */
  const playPluck = (note: SoundingBassNote | undefined): void => {
    if (note && note.progress < previousProgress) strokeCount += 1
    previousProgress = note ? note.progress : 1
    const pluckingSlot = strokeCount % PLUCK_FINGERS.length
    pluckTargets.forEach((target, slot) => {
      if (slot === pluckingSlot) {
        bass.pluckPoint(pluckedString, target.point)
        target.point.y += PLUCK_DEPTH * (note ? pluckSweep(note.progress) : 1)
        return
      }
      bass.pluckPoint(Math.min(pluckedString + 1, bass.strings.length - 1), target.point)
      target.point.z += FRET_HOVER_LIFT
    })
    pluckHand.place(pluckTargets[pluckingSlot], pluckTargets)
  }

  const update = (notes: readonly SoundingBassNote[], cycle: number, delta: number): void => {
    bobOnBeat(cycle)
    const [note] = notes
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
    playFrets(delta)
    playPluck(note)
  }

  return { update }
}
