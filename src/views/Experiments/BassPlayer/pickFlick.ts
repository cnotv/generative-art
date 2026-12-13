import * as THREE from 'three'
import { PICK_FLICK_JOINTS } from './config'

/**
 * Bends the ends of the picking thumb and index together, so the pick they pinch strikes through
 * the string on its own, on top of the hand's movement.
 * @param angle - How far to bend, in radians, about the strings' own direction
 */
export type PickFlick = (angle: number) => void

/** A finger joint curls about its own x axis, as the hand poses bend it. */
const HINGE = new THREE.Vector3(1, 0, 0)

/**
 * Builds the flick from the joints as the picking pose left them. Each joint only curls further,
 * about its own hinge, on whichever stroke comes closest to a turn about the strings: a turn
 * about the strings themselves wrings a finger that lies at an angle to them, and uncurling past
 * the picking pose bends it backwards.
 * @param model - The character, its right hand already in the picking pose
 * @param instrument - The instrument, whose neck the flick turns about
 * @returns The flick, which allocates nothing per call
 */
export const createPickFlick = (model: THREE.Object3D, instrument: THREE.Object3D): PickFlick => {
  const joints = PICK_FLICK_JOINTS.flatMap((name) => {
    const bone = model.getObjectByName(name)
    return bone ? [{ bone, rest: bone.quaternion.clone() }] : []
  })
  const strings = new THREE.Vector3()
  const hinge = new THREE.Vector3()
  const turn = new THREE.Quaternion()
  const world = new THREE.Quaternion()

  return (angle) => {
    strings.set(1, 0, 0).transformDirection(instrument.matrixWorld)
    joints.forEach(({ bone, rest }) => {
      bone.quaternion.copy(rest)
      bone.updateWorldMatrix(true, false)
      hinge.copy(HINGE).applyQuaternion(bone.getWorldQuaternion(world))
      const way = hinge.dot(strings) < 0 ? -1 : 1
      bone.quaternion.multiply(turn.setFromAxisAngle(HINGE, Math.max(0, way * angle) / 2))
      bone.updateMatrixWorld(true)
    })
  }
}
