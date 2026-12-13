import * as THREE from 'three'

const UP = new THREE.Vector3(0, 1, 0)
const parentTurn = new THREE.Quaternion()
const axis = new THREE.Vector3()
const turn = new THREE.Quaternion()

/**
 * Points a foot out to one side by turning it about the world's vertical, whichever way the leg
 * above it is bent.
 * @param foot - The foot bone, already posed for this frame
 * @param angle - Radians, positive toward the world's +x for a character facing the camera
 */
export const turnFootOut = (foot: THREE.Object3D, angle: number): void => {
  if (!foot.parent) return
  foot.parent.getWorldQuaternion(parentTurn).invert()
  axis.copy(UP).applyQuaternion(parentTurn)
  foot.quaternion.premultiply(turn.setFromAxisAngle(axis, angle))
}
