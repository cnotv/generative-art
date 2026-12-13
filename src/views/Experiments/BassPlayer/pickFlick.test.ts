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
  it('swings a fingertip across the strings, opposite ways for opposite angles', () => {
    expect(fingertipAfter([0.6]).y).toBeGreaterThan(0.2)
    expect(fingertipAfter([-0.6]).y).toBeLessThan(-0.2)
  })

  it('returns to the picking pose rather than adding up', () => {
    expect(fingertipAfter([0.6, 0.6, 0]).distanceTo(new THREE.Vector3(0, 0, -1))).toBeLessThan(1e-6)
  })
})
