import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createLegBounce } from './legBounce'

const bone = (name: string, parent: THREE.Object3D, y: number): THREE.Bone => {
  const joint = new THREE.Bone()
  joint.name = name
  joint.position.y = y
  parent.add(joint)
  return joint
}

const skeleton = () => {
  const model = new THREE.Group()
  const hips = bone('mixamorigHips', model, 2)
  ;['Left', 'Right'].forEach((side) => {
    const thigh = bone(`mixamorig${side}UpLeg`, hips, 0)
    const shin = bone(`mixamorig${side}Leg`, thigh, -1)
    bone(`mixamorig${side}Foot`, shin, -1)
  })
  return { model, hips }
}

describe('createLegBounce', () => {
  it('keeps the hips over a character that has been moved since', () => {
    const { model, hips } = skeleton()
    const bounce = createLegBounce(model)
    model.position.set(3, 0, 1)
    bounce.bend(0, 0, 0)
    model.updateMatrixWorld(true)
    const place = hips.getWorldPosition(new THREE.Vector3())
    expect(place.x).toBeCloseTo(3)
    expect(place.z).toBeCloseTo(1)
    expect(place.y).toBeLessThan(2)
  })
})
