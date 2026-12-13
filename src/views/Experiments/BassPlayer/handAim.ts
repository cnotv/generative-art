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

/**
 * Rolls a finger about the line from its knuckle to its tip until its middle joint arches the
 * given way. Aiming a curled finger takes the shortest turn, which can leave it bent sideways
 * and looking twisted; this keeps the tip where it is and only squares the bend.
 * @param base - The finger's knuckle
 * @param tip - Its last joint
 * @param arch - The way the middle joint should stick out, in world space
 */
export const squareFingerBend = (base: THREE.Bone, tip: THREE.Bone, arch: THREE.Vector3): void => {
  const [middle] = base.children
  if (!middle || !base.parent) return
  const origin = base.getWorldPosition(new THREE.Vector3())
  const chord = tip.getWorldPosition(new THREE.Vector3()).sub(origin).normalize()
  const current = middle.getWorldPosition(new THREE.Vector3()).sub(origin).projectOnPlane(chord)
  const goal = arch.clone().projectOnPlane(chord)
  const angle = Math.atan2(chord.dot(current.clone().cross(goal)), current.dot(goal))
  const parentWorld = base.parent.getWorldQuaternion(new THREE.Quaternion())
  base.quaternion
    .premultiply(parentWorld)
    .premultiply(new THREE.Quaternion().setFromAxisAngle(chord, angle))
    .premultiply(parentWorld.invert())
}

/**
 * Where a resting fingertip goes: from its own knuckle, the same way the pressing finger points
 * from its own. Fingers aimed at separately measured spots drift apart and cross; parallel ones
 * stay as far apart as their knuckles.
 * @param knuckle - The resting finger's knuckle
 * @param leadKnuckle - The pressing finger's knuckle
 * @param leadTip - The pressing fingertip
 * @param target - Receives the resting fingertip
 * @returns The target
 */
export const parallelTip = (
  knuckle: THREE.Vector3,
  leadKnuckle: THREE.Vector3,
  leadTip: THREE.Vector3,
  target: THREE.Vector3
): THREE.Vector3 => target.subVectors(leadTip, leadKnuckle).add(knuckle)
