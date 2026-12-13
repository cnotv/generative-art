import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { PICK_FLICK_JOINTS } from './config'
import { createPickFlick } from './pickFlick'

const fingertipAfter = (angles: number[]): THREE.Vector3 => {
  const model = new THREE.Group()
  const joint = new THREE.Bone()
  joint.name = PICK_FLICK_JOINTS[0]
  const tip = new THREE.Object3D()
  tip.position.set(0, 0, -1)
  joint.add(tip)
  model.add(joint)
  const flick = createPickFlick(model, new THREE.Group())
  angles.forEach((angle) => flick(angle))
  model.updateMatrixWorld(true)
  return tip.getWorldPosition(new THREE.Vector3())
}

describe('createPickFlick', () => {
  it('curls a fingertip on one stroke and leaves it in the picking pose on the other', () => {
    expect(fingertipAfter([0.6]).y).toBeGreaterThan(0.2)
    expect(fingertipAfter([-0.6]).y).toBeCloseTo(0)
  })

  it('bends a rolled finger only along its own curl, never twisting it sideways', () => {
    const model = new THREE.Group()
    const joint = new THREE.Bone()
    joint.name = PICK_FLICK_JOINTS[0]
    joint.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 4)
    model.add(joint)
    const rest = joint.quaternion.clone()
    createPickFlick(model, new THREE.Group())(0.6)
    const bend = rest.invert().multiply(joint.quaternion)
    expect([bend.y, bend.z]).toEqual([expect.closeTo(0), expect.closeTo(0)])
    expect(bend.x).not.toBeCloseTo(0)
  })

  it('returns to the picking pose rather than adding up', () => {
    expect(fingertipAfter([0.6, 0.6, 0]).distanceTo(new THREE.Vector3(0, 0, -1))).toBeLessThan(1e-6)
  })
})
