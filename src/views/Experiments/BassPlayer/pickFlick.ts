import * as THREE from 'three'
import { PICK_FLICK_JOINTS } from './config'

/**
 * Bends the ends of the picking thumb and index together, so the pick they pinch strikes through
 * the string on its own, on top of the hand's movement.
 * @param angle - How far to bend, in radians, about the strings' own direction
 */
export type PickFlick = (angle: number) => void

/**
 * Builds the flick from the joints as the picking pose left them.
 * @param model - The character, its right hand already in the picking pose
 * @param instrument - The instrument, whose neck the flick turns about
 * @returns The flick, which allocates nothing per call
 */
export const createPickFlick = (model: THREE.Object3D, instrument: THREE.Object3D): PickFlick => {
  const joints = PICK_FLICK_JOINTS.flatMap((name) => {
    const bone = model.getObjectByName(name)
    return bone ? [{ bone, rest: bone.quaternion.clone() }] : []
  })
  const axis = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const parentWorld = new THREE.Quaternion()
  const localTurn = new THREE.Quaternion()

  return (angle) => {
    axis.set(1, 0, 0).transformDirection(instrument.matrixWorld)
    turn.setFromAxisAngle(axis, angle / 2)
    joints.forEach(({ bone, rest }) => {
      bone.quaternion.copy(rest)
      bone.parent?.updateWorldMatrix(true, false)
      bone.parent?.getWorldQuaternion(parentWorld)
      localTurn.copy(parentWorld).invert().multiply(turn).multiply(parentWorld)
      bone.quaternion.premultiply(localTurn)
      bone.updateMatrixWorld(true)
    })
  }
}
