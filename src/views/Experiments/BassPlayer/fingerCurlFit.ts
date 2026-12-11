import * as THREE from 'three'
import { FINGER_CURL_FIT_STEPS, FINGER_CURL_RANGE } from './config'

/** A finger joint past the knuckle: its bone, its straight rest and the learned curl it scales. */
export type CurlJoint = { bone: THREE.Bone; rest: THREE.Quaternion; posed: THREE.Quaternion }

/**
 * Bends a finger's outer joints until its knuckle-to-tip span matches the knuckle's distance to a
 * target, keeping the learned shape and scaling it as a whole: zero is straight, one is the
 * learned curl, more curls further. Without it a learned curl only fits the hand it was learned
 * from, and the knuckle aim leaves the tip short of or past the string.
 */
export type FingerCurlFitter = (
  base: THREE.Bone,
  tip: THREE.Object3D,
  joints: readonly CurlJoint[],
  targetWorld: THREE.Vector3
) => void

/**
 * Builds the fitter. The span shrinks as the curl grows, so a bisection settles it.
 * @returns The fitter, which allocates nothing per call
 */
export const createFingerCurlFitter = (): FingerCurlFitter => {
  const baseWorld = new THREE.Vector3()
  const tipWorld = new THREE.Vector3()
  const [straightest, curliest] = FINGER_CURL_RANGE

  return (base, tip, joints, targetWorld) => {
    base.getWorldPosition(baseWorld)
    const reach = baseWorld.distanceTo(targetWorld)
    const spanAt = (curl: number): number => {
      joints.forEach(({ bone, rest, posed }) => bone.quaternion.slerpQuaternions(rest, posed, curl))
      base.updateMatrixWorld(true)
      return tip.getWorldPosition(tipWorld).distanceTo(baseWorld)
    }
    const bisect = (low: number, high: number, stepsLeft: number): number => {
      const middle = (low + high) / 2
      if (stepsLeft === 0) return middle
      return spanAt(middle) > reach
        ? bisect(middle, high, stepsLeft - 1)
        : bisect(low, middle, stepsLeft - 1)
    }
    spanAt(bisect(straightest, curliest, FINGER_CURL_FIT_STEPS))
  }
}
