import * as THREE from 'three'
import { ikApplyWorldDirectionToBone } from '@webgamekit/rig'

/**
 * Turns a hand to a goal orientation, both in world space.
 * @param direction - Which way the fingers should point, normalized
 * @param curl - Which way the fingers should curl, the palm's side
 */
export type HandAimer = (direction: THREE.Vector3, curl: THREE.Vector3) => void

/**
 * Builds the hand turner: it points the fingers' way, then rolls the hand about that line until
 * the fingers curl toward the goal. The curl is read off the hand, the middle fingertip's offset
 * from its knuckle square to the hand's direction, rather than assumed.
 * @param hand - The hand bone to turn
 * @param directionBone - The knuckle whose offset from the wrist is the hand's direction
 * @param curlTip - The fingertip whose offset from that knuckle is the curl
 * @returns The turner, which allocates nothing per call
 */
export const createHandAimer = (
  hand: THREE.Bone,
  directionBone: THREE.Object3D,
  curlTip: THREE.Object3D
): HandAimer => {
  const handWorld = new THREE.Vector3()
  const currentDirection = new THREE.Vector3()
  const currentCurl = new THREE.Vector3()
  const goalCurl = new THREE.Vector3()

  const readDirection = (): THREE.Vector3 => {
    hand.getWorldPosition(handWorld)
    return directionBone.getWorldPosition(currentDirection).sub(handWorld).normalize()
  }

  return (direction, curl) => {
    ikApplyWorldDirectionToBone(hand, readDirection(), direction)
    hand.updateMatrixWorld(true)
    curlTip
      .getWorldPosition(currentCurl)
      .sub(directionBone.getWorldPosition(handWorld))
      .projectOnPlane(readDirection())
      .normalize()
    goalCurl.copy(curl).projectOnPlane(currentDirection).normalize()
    ikApplyWorldDirectionToBone(hand, currentCurl, goalCurl)
    hand.updateMatrixWorld(true)
  }
}
