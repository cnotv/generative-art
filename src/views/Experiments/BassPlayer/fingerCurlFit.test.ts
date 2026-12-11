import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createFingerCurlFitter } from './fingerCurlFit'
import type { CurlJoint } from './fingerCurlFit'

const PHALANX = 1
const LEARNED_BEND = 0.6

/** A three phalanx finger along +y that bends about x, its outer joints posed at the learned bend. */
const buildFinger = (): { base: THREE.Bone; tip: THREE.Bone; joints: CurlJoint[] } => {
  const [base, middle, outer, tip] = Array.from({ length: 4 }, () => new THREE.Bone())
  ;[middle, outer, tip].forEach((bone) => bone.position.set(0, PHALANX, 0))
  base.add(middle)
  middle.add(outer)
  outer.add(tip)
  const posed = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), LEARNED_BEND)
  const joints = [middle, outer].map((bone) => ({
    bone,
    rest: new THREE.Quaternion(),
    posed: posed.clone()
  }))
  return { base, tip, joints }
}

describe('createFingerCurlFitter', () => {
  it.each([2.9, 2.5, 2, 1.8])(
    'curls the finger until its tip spans %f from the knuckle',
    (reach) => {
      // Arrange
      const { base, tip, joints } = buildFinger()
      const fitCurl = createFingerCurlFitter()

      // Act
      fitCurl(base, tip, joints, new THREE.Vector3(reach, 0, 0))

      // Assert
      expect(tip.getWorldPosition(new THREE.Vector3()).length()).toBeCloseTo(reach, 1)
    }
  )

  it('keeps the learned ratio between the joints while scaling it', () => {
    // Arrange
    const { base, tip, joints } = buildFinger()
    const fitCurl = createFingerCurlFitter()

    // Act
    fitCurl(base, tip, joints, new THREE.Vector3(2, 0, 0))

    // Assert
    const [middleBend, outerBend] = joints.map(({ bone }) =>
      new THREE.Quaternion().angleTo(bone.quaternion)
    )
    expect(middleBend).toBeCloseTo(outerBend, 5)
  })

  it('leaves a finger that cannot reach straight', () => {
    // Arrange
    const { base, tip, joints } = buildFinger()
    const fitCurl = createFingerCurlFitter()

    // Act
    fitCurl(base, tip, joints, new THREE.Vector3(5, 0, 0))

    // Assert
    expect(new THREE.Quaternion().angleTo(joints[0].bone.quaternion)).toBeLessThan(0.01)
  })
})
