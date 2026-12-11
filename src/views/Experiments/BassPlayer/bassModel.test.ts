import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { buildBassModel } from './bassModel'
import { BASS_DIMENSIONS, BASS_TUNER_X, BASS_TUNER_Y } from './config'

const worldBox = (object: THREE.Object3D): THREE.Box3 => {
  object.updateWorldMatrix(true, true)
  return new THREE.Box3().setFromObject(object)
}

describe('buildBassModel', () => {
  const bass = buildBassModel()
  const playedStrings = bass.strings.map(worldBox)

  it('runs every string from the nut on to its own tuner post on the headstock', () => {
    const headstockStrings = bass.group.getObjectByName('headstockStrings')?.children ?? []
    expect(headstockStrings).toHaveLength(bass.strings.length)
    headstockStrings.forEach((string, stringIndex) => {
      const box = worldBox(string)
      expect(box.min.x).toBeCloseTo(playedStrings[stringIndex].max.x, 2)
      expect(box.max.x).toBeCloseTo(BASS_DIMENSIONS.nutX + BASS_TUNER_X[stringIndex], 2)
      expect(box.max.y).toBeCloseTo(BASS_TUNER_Y, 2)
    })
  })

  it('rests every string on a nut and on a bridge saddle, so none floats', () => {
    const nut = worldBox(bass.group.getObjectByName('nut') as THREE.Object3D)
    const saddles = bass.group.getObjectByName('saddles') as THREE.InstancedMesh
    expect(saddles.count).toBe(bass.strings.length)
    playedStrings.forEach((string, stringIndex) => {
      expect(nut.max.z).toBeCloseTo(string.min.z, 3)
      const placement = new THREE.Matrix4()
      saddles.getMatrixAt(stringIndex, placement)
      const saddleBox = new THREE.Box3()
        .setFromBufferAttribute(saddles.geometry.attributes.position as THREE.BufferAttribute)
        .applyMatrix4(placement)
      expect(saddleBox.max.z).toBeCloseTo(string.min.z, 3)
      expect(
        saddleBox.containsPoint(
          new THREE.Vector3(string.min.x, string.getCenter(new THREE.Vector3()).y, saddleBox.min.z)
        )
      ).toBe(true)
    })
  })
})
