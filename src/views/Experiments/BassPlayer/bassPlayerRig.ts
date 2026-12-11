import * as THREE from 'three'
import { applyHandPose, ikFindTwoBoneChain, ikSolveTwoBoneChain } from '@webgamekit/rig'
import type { TwoBoneIkChain } from '@webgamekit/rig'
import {
  BASS_COLORS,
  BASS_HOLD_BONE,
  BASS_HOLD_OFFSET,
  BASS_LENGTH_TO_HEIGHT,
  BASS_NECK_TILT,
  BASS_NECK_YAW,
  BEATS_PER_CYCLE,
  FRET_HAND_POSE,
  FRET_HAND_SPEED,
  FRET_WRIST_OFFSET,
  HEAD_NOD_ANGLE,
  LEFT_ELBOW_POLE,
  LEFT_HAND_BONE,
  NECK_BONE,
  OPEN_STRING_NOTES,
  PLUCK_DEPTH,
  PLUCK_HAND_POSE,
  PLUCK_STROKE_FRACTION,
  PLUCK_WRIST_OFFSET,
  RIGHT_ELBOW_POLE,
  RIGHT_HAND_BONE,
  SPINE_BONE,
  SPINE_SWAY_ANGLE
} from './config'
import { fretPositionForNote } from './fretboard'
import type { BassModel, FretPosition, SoundingBassNote } from './types'

const X_AXIS = new THREE.Vector3(1, 0, 0)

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

/** The character's rig, posed every frame to play whatever bass note is sounding. */
export type BassPlayerRig = {
  /**
   * Poses the character for one frame.
   * @param notes - The bass notes sounding, lowest first
   * @param cycle - Playback position in cycles, for the beat
   * @param delta - Seconds since the last frame
   */
  update: (notes: readonly SoundingBassNote[], cycle: number, delta: number) => void
}

/**
 * Straps the bass to a Mixamo character and drives its skeleton: two bone inverse kinematics
 * put the left wrist at the fret and the right wrist over the pickup, the fingers hold a
 * fretting and a plucking shape, and the head and upper spine bob on the beat.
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

  const leftArm = findChain(model, LEFT_HAND_BONE)
  const rightArm = findChain(model, RIGHT_HAND_BONE)
  const neck = findBone(model, NECK_BONE)
  const spine = findBone(model, SPINE_BONE)
  const neckRest = neck.quaternion.clone()
  const spineRest = spine.quaternion.clone()

  const leftPole = new THREE.Vector3(...LEFT_ELBOW_POLE).multiplyScalar(characterHeight)
  const rightPole = new THREE.Vector3(...RIGHT_ELBOW_POLE).multiplyScalar(characterHeight)
  const fretWristOffset = new THREE.Vector3(...FRET_WRIST_OFFSET)
  const pluckWristOffset = new THREE.Vector3(...PLUCK_WRIST_OFFSET)

  // Pre-allocated: written every frame, and the loop allocates nothing.
  const fretTarget = new THREE.Vector3()
  const pluckTarget = new THREE.Vector3()
  const leftLocal = new THREE.Vector3()
  const rightLocal = new THREE.Vector3()
  const leftWorld = new THREE.Vector3()
  const rightWorld = new THREE.Vector3()
  const leftPoleWorld = new THREE.Vector3()
  const rightPoleWorld = new THREE.Vector3()
  const beatTurn = new THREE.Quaternion()
  const stringMaterials = bass.strings.map((string) => string.material as THREE.MeshBasicMaterial)

  let lastPosition: FretPosition = { stringIndex: 0, fret: 0 }
  bass.fretPoint(lastPosition, leftLocal).add(fretWristOffset)
  bass.pluckPoint(lastPosition.stringIndex, rightLocal).add(pluckWristOffset)

  const bobOnBeat = (cycle: number): void => {
    const bounce = (1 - Math.cos(cycle * BEATS_PER_CYCLE * Math.PI * 2)) / 2
    neck.quaternion
      .copy(neckRest)
      .multiply(beatTurn.setFromAxisAngle(X_AXIS, HEAD_NOD_ANGLE * bounce))
    spine.quaternion
      .copy(spineRest)
      .multiply(beatTurn.setFromAxisAngle(X_AXIS, SPINE_SWAY_ANGLE * bounce))
  }

  const update = (notes: readonly SoundingBassNote[], cycle: number, delta: number): void => {
    bobOnBeat(cycle)
    const [note] = notes
    if (note) lastPosition = fretPositionForNote(note.midiNote, OPEN_STRING_NOTES)
    const stroke =
      note && note.progress < PLUCK_STROKE_FRACTION
        ? Math.sin((Math.PI * note.progress) / PLUCK_STROKE_FRACTION)
        : 0
    stringMaterials.forEach((material, stringIndex) =>
      material.color.setHex(
        note && stringIndex === lastPosition.stringIndex
          ? BASS_COLORS.activeString
          : BASS_COLORS.string
      )
    )

    const follow = 1 - Math.exp(-FRET_HAND_SPEED * delta)
    bass.fretPoint(lastPosition, fretTarget).add(fretWristOffset)
    bass.pluckPoint(lastPosition.stringIndex, pluckTarget).add(pluckWristOffset)
    pluckTarget.setY(pluckTarget.y - PLUCK_DEPTH * stroke)
    leftLocal.lerp(fretTarget, follow)
    rightLocal.lerp(pluckTarget, follow).setY(pluckTarget.y)

    model.updateMatrixWorld(true)
    bass.group.localToWorld(leftWorld.copy(leftLocal))
    bass.group.localToWorld(rightWorld.copy(rightLocal))
    ikSolveTwoBoneChain(leftArm, leftWorld, leftPoleWorld.copy(model.position).add(leftPole))
    ikSolveTwoBoneChain(rightArm, rightWorld, rightPoleWorld.copy(model.position).add(rightPole))
  }

  return { update }
}
