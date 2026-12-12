import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { squareFingerBend } from './handAim'

/** A finger along x whose middle joint bulges toward the given side, under a turned hand. */
const bentFinger = (side: THREE.Vector3) => {
  const hand = new THREE.Bone()
  hand.rotation.set(0.4, -0.7, 0.2)
  const [base, middle, tip] = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone()]
  hand.add(base)
  base.add(middle)
  middle.add(tip)
  hand.updateMatrixWorld(true)
  const toHand = hand.quaternion.clone().invert()
  middle.position.set(0.5, 0, 0).addScaledVector(side, 0.3).applyQuaternion(toHand)
  tip.position.set(0.5, 0, 0).addScaledVector(side, -0.3).applyQuaternion(toHand)
  hand.updateMatrixWorld(true)
  return { base, middle, tip }
}

describe('squareFingerBend', () => {
  it.each([
    ['sideways', new THREE.Vector3(0, 1, 0)],
    ['upside down', new THREE.Vector3(0, 0, -1)]
  ])('turns a finger bent %s until its joint arches the asked way', (_, side) => {
    const { base, middle, tip } = bentFinger(side)
    const tipBefore = tip.getWorldPosition(new THREE.Vector3())

    squareFingerBend(base, tip, new THREE.Vector3(0, 0, 1))
    base.updateMatrixWorld(true)

    const joint = middle.getWorldPosition(new THREE.Vector3())
    expect(joint.z).toBeCloseTo(0.3)
    expect(joint.y).toBeCloseTo(0)
    expect(tip.getWorldPosition(new THREE.Vector3()).distanceTo(tipBefore)).toBeLessThan(1e-6)
  })
})
