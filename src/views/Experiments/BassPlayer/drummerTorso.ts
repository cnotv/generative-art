import * as THREE from 'three'
import { DRUM_KIT, TORSO_BONES, TORSO_MOTION } from './config'
import type { DrumPiece } from './types'

const WORLD_UP = new THREE.Vector3(0, 1, 0)
const WORLD_RIGHT = new THREE.Vector3(1, 0, 0)
const WORLD_FORWARD = new THREE.Vector3(0, 0, 1)

/** The drummer's torso, turning toward the piece being played and leaning into each stroke. */
export type DrummerTorso = {
  /**
   * Notes which piece was struck, so the torso turns toward it.
   * @param piece - The piece struck
   */
  turnToward: (piece: Exclude<DrumPiece, 'kick'>) => void
  /**
   * Poses the torso for one frame. Call after the nod has set the spine, before the arms are solved.
   * @param strokeDepth - How far through the latest stroke, from 0 at rest to 1 on the strike
   * @param delta - Seconds since the last frame
   */
  step: (strokeDepth: number, delta: number) => void
}

const findBone = (model: THREE.Object3D, name: string): THREE.Bone => {
  const bone = model.getObjectByName(name)
  if (!(bone instanceof THREE.Bone)) throw new Error(`The character has no ${name} bone`)
  return bone
}

/**
 * Builds the torso motion: the chest turns about the vertical toward whichever piece was struck
 * last and settles back to square when nothing is, and leans forward on each stroke.
 * @param model - The character, seated
 * @returns The torso, to step every frame
 */
export const createDrummerTorso = (model: THREE.Object3D): DrummerTorso => {
  const bones = TORSO_BONES.map((name) => findBone(model, name))
  const restQuaternions = bones.map((bone) => bone.quaternion.clone())
  const worldTurn = new THREE.Quaternion()
  const leanTurn = new THREE.Quaternion()
  const parentWorld = new THREE.Quaternion()
  const parentInverse = new THREE.Quaternion()
  const localTurn = new THREE.Quaternion()
  let goalTwist = 0
  let currentTwist = 0
  let currentLean = 0
  let secondsSinceHit = Number.POSITIVE_INFINITY

  const turnToward = (piece: Exclude<DrumPiece, 'kick'>): void => {
    const { gain, limit } = TORSO_MOTION
    goalTwist = THREE.MathUtils.clamp(DRUM_KIT[piece].position[0] * gain, -limit, limit)
    secondsSinceHit = 0
  }

  const rollTurn = new THREE.Quaternion()
  const rotateInWorld = (bone: THREE.Bone, twist: number, lean: number): void => {
    bone.parent?.updateWorldMatrix(true, false)
    bone.parent?.getWorldQuaternion(parentWorld)
    worldTurn
      .setFromAxisAngle(WORLD_UP, twist)
      .multiply(leanTurn.setFromAxisAngle(WORLD_RIGHT, lean))
      // Leaning over toward the piece as well as turning to it.
      .multiply(rollTurn.setFromAxisAngle(WORLD_FORWARD, -twist * TORSO_MOTION.roll))
    parentInverse.copy(parentWorld).invert()
    localTurn.copy(parentInverse).multiply(worldTurn).multiply(parentWorld)
    bone.quaternion.premultiply(localTurn)
  }

  const step = (strokeDepth: number, delta: number): void => {
    const { followSpeed, settleSeconds, lean } = TORSO_MOTION
    secondsSinceHit += delta
    const settled = goalTwist * Math.exp(-secondsSinceHit / settleSeconds)
    const ease = 1 - Math.exp(-followSpeed * delta)
    currentTwist += (settled - currentTwist) * ease
    currentLean += (lean * strokeDepth - currentLean) * ease
    bones.forEach((bone, index) => {
      bone.quaternion.copy(restQuaternions[index])
      rotateInWorld(bone, currentTwist / bones.length, currentLean / bones.length)
    })
  }

  return { turnToward, step }
}
