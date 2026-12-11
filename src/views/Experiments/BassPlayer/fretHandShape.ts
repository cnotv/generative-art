import * as THREE from 'three'
import { applyHandPose, handPoseRequiredBoneNames } from '@webgamekit/rig'
import { FRET_POSE_SPEED, LEARNED_FRET_HAND_POSES } from './config'
import type { HandDigit } from './types'

const HAND_DIGITS: HandDigit[] = ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb']
const FINGER_JOINTS = [1, 2, 3]

/** Eases the fretting hand's fingers into the shape learned for each string. */
export type FretHandShaper = {
  /**
   * Moves every fretting finger joint one frame toward the shape learned for a string, written
   * into the posed rotations the hand solver starts each frame from.
   * @param stringIndex - The string the lead finger plays, from the lowest (0)
   * @param delta - Seconds since the last frame
   * @param posedJoint - The solver's posed rotation for a digit's joint (1 to 3), written in place
   */
  shape: (
    stringIndex: number,
    delta: number,
    posedJoint: (digit: HandDigit, joint: number) => THREE.Quaternion | undefined
  ) => void
}

/**
 * Bakes each string's learned hand pose into joint rotations once, so a frame only blends
 * between stored rotations and allocates nothing, and leaves the hand in the low string's shape,
 * so a solver built after it starts from that shape.
 * @param model - The character
 * @param bones - Its bones
 * @param restQuaternions - Every bone's rest rotation, keyed by name
 * @returns The shaper to call every frame
 */
export const createFretHandShaper = (
  model: THREE.Object3D,
  bones: THREE.Bone[],
  restQuaternions: Map<string, THREE.Quaternion>
): FretHandShaper => {
  const fingerBones = handPoseRequiredBoneNames('Left').flatMap((name) => {
    const bone = model.getObjectByName(name)
    return bone instanceof THREE.Bone ? [bone] : []
  })
  const learnedShapes = LEARNED_FRET_HAND_POSES.map((pose) => {
    applyHandPose(bones, 'Left', pose, restQuaternions)
    return fingerBones.map((bone) => bone.quaternion.clone())
  })
  const currentShape = (learnedShapes[0] ?? []).map((rotation) => rotation.clone())
  fingerBones.forEach((bone, index) => bone.quaternion.copy(currentShape[index]))
  const jointSlots = HAND_DIGITS.flatMap((digit) =>
    FINGER_JOINTS.map((joint) => ({
      digit,
      joint,
      slot: fingerBones.findIndex((bone) => bone.name === `mixamorigLeftHand${digit}${joint}`)
    }))
  ).filter(({ slot }) => slot >= 0)

  const shape: FretHandShaper['shape'] = (stringIndex, delta, posedJoint) => {
    const goal = learnedShapes[stringIndex]
    if (!goal) return
    const ease = 1 - Math.exp(-FRET_POSE_SPEED * delta)
    currentShape.forEach((rotation, index) => rotation.slerp(goal[index], ease))
    jointSlots.forEach(({ digit, joint, slot }) =>
      posedJoint(digit, joint)?.copy(currentShape[slot])
    )
  }

  return { shape }
}
