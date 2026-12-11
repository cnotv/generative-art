import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { handPoseRequiredBoneNames } from '@webgamekit/rig'
import { LEARNED_FRET_HAND_POSES } from './config'
import { createFretHandShaper } from './fretHandShape'
import type { HandDigit } from './types'

const buildLeftHand = (): { model: THREE.Group; bones: THREE.Bone[] } => {
  const model = new THREE.Group()
  const bones = handPoseRequiredBoneNames('Left').map((name) => {
    const bone = new THREE.Bone()
    bone.name = name
    model.add(bone)
    return bone
  })
  return { model, bones }
}

describe('createFretHandShaper', () => {
  it.each([0, 1, 2, 3])(
    'settles the fingers into the shape learned for string %i',
    (stringIndex) => {
      // Arrange
      const { model, bones } = buildLeftHand()
      const restQuaternions = new Map(bones.map((bone) => [bone.name, new THREE.Quaternion()]))
      const shaper = createFretHandShaper(model, bones, restQuaternions)
      const posed = new Map<string, THREE.Quaternion>()
      const posedJoint = (digit: HandDigit, joint: number): THREE.Quaternion => {
        const rotation = posed.get(`${digit}${joint}`) ?? new THREE.Quaternion()
        posed.set(`${digit}${joint}`, rotation)
        return rotation
      }

      // Act
      Array.from({ length: 60 }).forEach(() => shaper.shape(stringIndex, 0.1, posedJoint))

      // Assert
      const learned = LEARNED_FRET_HAND_POSES[stringIndex]
      expect(new THREE.Quaternion().angleTo(posedJoint('Index', 2))).toBeCloseTo(
        learned.index[1],
        3
      )
      expect(new THREE.Quaternion().angleTo(posedJoint('Pinky', 3))).toBeCloseTo(
        learned.pinky[2],
        3
      )
      expect(new THREE.Quaternion().angleTo(posedJoint('Middle', 1))).toBeCloseTo(
        learned.middle[0],
        3
      )
    }
  )

  it('eases toward a new string rather than jumping to it', () => {
    // Arrange
    const { model, bones } = buildLeftHand()
    const restQuaternions = new Map(bones.map((bone) => [bone.name, new THREE.Quaternion()]))
    const shaper = createFretHandShaper(model, bones, restQuaternions)
    const [lowString, highString] = [LEARNED_FRET_HAND_POSES[0], LEARNED_FRET_HAND_POSES[3]]

    const indexTip = new THREE.Quaternion()

    // Act
    shaper.shape(3, 1 / 60, (digit, joint) =>
      digit === 'Index' && joint === 3 ? indexTip : undefined
    )

    // Assert
    const curl = new THREE.Quaternion().angleTo(indexTip)
    expect(curl).toBeGreaterThan(Math.min(lowString.index[2], highString.index[2]))
    expect(curl).toBeLessThan(Math.max(lowString.index[2], highString.index[2]))
  })
})
