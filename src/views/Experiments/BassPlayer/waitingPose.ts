import * as THREE from 'three'
import { applyHandPose, ikFindTwoBoneChain, ikSolveTwoBoneChain } from '@webgamekit/rig'
import type { HandPoseDefinition, HandSide } from '@webgamekit/rig'
import {
  HAND_DIRECTION_BONE,
  HAND_DIRECTION_BONE_FINGER,
  WAITING_BLEND_SPEED,
  WAITING_EAR_HAND,
  WAITING_EAR_HAND_POSE,
  WAITING_STOP_HAND,
  WAITING_STOP_HAND_POSE
} from './config'
import { createHandAimer } from './handAim'

const FINGER_TIP_JOINT = 4
/** Close enough to the goal to settle on it, so the blend stops costing anything once played. */
const BLEND_SETTLED = 1e-3

type WaitingHandSpec = typeof WAITING_STOP_HAND

type WaitingArm = {
  spec: WaitingHandSpec
  chain: NonNullable<ReturnType<typeof ikFindTwoBoneChain>>
  armBones: THREE.Bone[]
  playingArm: THREE.Quaternion[]
  waitingArm: THREE.Quaternion[]
  handBones: THREE.Bone[]
  playingFingers: THREE.Quaternion[]
  waitingFingers: THREE.Quaternion[]
  anchor: THREE.Object3D
  aimHand: ReturnType<typeof createHandAimer>
}

const findObject = (model: THREE.Object3D, name: string): THREE.Object3D => {
  const found = model.getObjectByName(name)
  if (!found) throw new Error(`The character has no ${name} bone`)
  return found
}

/**
 * Prepares one arm: its chain, and its fingers in both the playing pose they hold now and the
 * waiting pose, worked out once here because posing a hand allocates.
 * @param options - The rig and which hand, with its waiting spec and finger pose
 * @returns The arm, with its fingers back in the playing pose
 */
const prepareArm = (options: {
  model: THREE.Object3D
  bones: THREE.Bone[]
  restQuaternions: Map<string, THREE.Quaternion>
  side: HandSide
  spec: WaitingHandSpec
  pose: HandPoseDefinition
}): WaitingArm => {
  const { model, bones, restQuaternions, side, spec, pose } = options
  const hand = findObject(model, `mixamorig${side}Hand`)
  if (!(hand instanceof THREE.Bone)) throw new Error(`mixamorig${side}Hand is not a bone`)
  const chain = ikFindTwoBoneChain(hand)
  if (!chain) throw new Error(`${side} hand has no arm to solve`)
  const handBones = bones.filter(
    (bone) => bone.name.startsWith(`mixamorig${side}Hand`) && bone !== hand
  )
  const playingFingers = handBones.map((bone) => bone.quaternion.clone())
  applyHandPose(bones, side, pose, restQuaternions)
  const waitingFingers = handBones.map((bone) => bone.quaternion.clone())
  handBones.forEach((bone, index) => bone.quaternion.copy(playingFingers[index]))
  const directionBone = findObject(model, `mixamorig${side}Hand${HAND_DIRECTION_BONE}`)
  const armBones = [chain.root, chain.mid, chain.end]
  return {
    spec,
    chain,
    armBones,
    playingArm: armBones.map(() => new THREE.Quaternion()),
    waitingArm: armBones.map(() => new THREE.Quaternion()),
    handBones,
    playingFingers,
    waitingFingers,
    anchor: findObject(model, spec.anchorBone),
    aimHand: createHandAimer(
      hand,
      directionBone,
      model.getObjectByName(
        `mixamorig${side}Hand${HAND_DIRECTION_BONE_FINGER}${FINGER_TIP_JOINT}`
      ) ?? directionBone
    )
  }
}

/** Blends the character into its waiting pose while the song loads, and back out after. */
export type WaitingPose = {
  /**
   * Puts the fingers back in their playing pose, before the playing hands are solved.
   */
  restore: () => void
  /**
   * Eases toward waiting or playing and lays the waiting pose over the playing one by that much.
   * Call after the playing hands are solved.
   * @param isWaiting - Whether the song is still loading
   * @param delta - Seconds since the last frame
   */
  blend: (isWaiting: boolean, delta: number) => void
}

/**
 * Builds the waiting pose: the right palm held out to the audience and the left hand cupped
 * over the headphone.
 * @param options - The character, its bones and their rest pose, and its height
 * @returns The pose, to restore and blend every frame
 */
export const createWaitingPose = (options: {
  model: THREE.Object3D
  bones: THREE.Bone[]
  restQuaternions: Map<string, THREE.Quaternion>
  characterHeight: number
}): WaitingPose => {
  const { model, characterHeight } = options
  const arms = [
    prepareArm({
      ...options,
      side: 'Right',
      spec: WAITING_STOP_HAND,
      pose: WAITING_STOP_HAND_POSE
    }),
    prepareArm({ ...options, side: 'Left', spec: WAITING_EAR_HAND, pose: WAITING_EAR_HAND_POSE })
  ]
  // Pre-allocated: written every frame, and the loop allocates nothing.
  const bodyTurn = new THREE.Quaternion()
  const wrist = new THREE.Vector3()
  const pole = new THREE.Vector3()
  const direction = new THREE.Vector3()
  const curl = new THREE.Vector3()
  let weight = 0

  const inBodyFrame = (target: THREE.Vector3, values: readonly number[]): THREE.Vector3 =>
    target.set(values[0], values[1], values[2]).applyQuaternion(bodyTurn)

  const solveArm = (arm: WaitingArm): void => {
    const { spec, chain } = arm
    arm.anchor
      .getWorldPosition(wrist)
      .addScaledVector(inBodyFrame(direction, spec.reach), characterHeight)
    pole.copy(model.position).addScaledVector(inBodyFrame(direction, spec.pole), characterHeight)
    ikSolveTwoBoneChain(chain, wrist, pole)
    chain.root.updateMatrixWorld(true)
    arm.aimHand(inBodyFrame(direction, spec.direction).normalize(), inBodyFrame(curl, spec.curl))
  }

  const layArm = (arm: WaitingArm): void => {
    arm.armBones.forEach((bone, index) => arm.playingArm[index].copy(bone.quaternion))
    solveArm(arm)
    arm.armBones.forEach((bone, index) => {
      arm.waitingArm[index].copy(bone.quaternion)
      bone.quaternion.copy(arm.playingArm[index]).slerp(arm.waitingArm[index], weight)
    })
    arm.handBones.forEach((bone, index) => bone.quaternion.slerp(arm.waitingFingers[index], weight))
    arm.chain.root.updateMatrixWorld(true)
  }

  const restore = (): void => {
    if (weight === 0) return
    arms.forEach((arm) =>
      arm.handBones.forEach((bone, index) => bone.quaternion.copy(arm.playingFingers[index]))
    )
  }

  const blend = (isWaiting: boolean, delta: number): void => {
    const goal = isWaiting ? 1 : 0
    weight += (goal - weight) * (1 - Math.exp(-WAITING_BLEND_SPEED * delta))
    if (Math.abs(goal - weight) < BLEND_SETTLED) weight = goal
    if (weight === 0) return
    model.getWorldQuaternion(bodyTurn)
    arms.forEach(layArm)
  }

  return { restore, blend }
}
