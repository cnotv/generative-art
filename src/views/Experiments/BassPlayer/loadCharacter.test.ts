import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { conformToRig, findTexture, readHumanBones } from './loadCharacter'

const bone = (name: string, x: number, y: number, parent: THREE.Object3D): THREE.Bone => {
  const child = new THREE.Bone()
  child.name = name
  child.position.set(x, y, 0)
  parent.add(child)
  return child
}

/** A character facing away: its left hand is at -x. */
const buildSkeleton = () => {
  const scene = new THREE.Group()
  const hips = bone('J_Bip_C_Hips', 0, 1, scene)
  const hand = bone('J_Bip_L_Hand', -0.5, 0.5, hips)
  bone('J_Bip_R_Hand', 0.5, 0.5, hips)
  const distal = bone('J_Bip_L_Index3', -0.1, 0, hand)
  bone('J_Bip_L_Index3_end', -0.02, 0, distal)
  return { scene, hips, hand, distal }
}

const reference = new Map([
  ['mixamorigHips', new THREE.Quaternion()],
  [
    'mixamorigLeftHand',
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2)
  ]
])

describe('readHumanBones', () => {
  it.each([
    ['J_Bip_L_UpperArm', 'leftUpperArm'],
    ['Right_elbow', 'rightLowerArm'],
    ['LittleFinger1_L', 'leftLittleProximal'],
    ['Thumb0_R', 'rightThumbProximal'],
    ['mixamorigLeftUpLeg', 'leftUpperLeg']
  ])('knows %s as %s', (name, humanBone) => {
    const node = bone(name, 0, 0, new THREE.Group())
    expect(readHumanBones(node)).toEqual([{ humanBone, node }])
  })

  it('leaves hair and skirt bones out', () => {
    expect(readHumanBones(bone('J_Sec_L_SkirtBack', 0, 0, new THREE.Group()))).toEqual([])
  })
})

describe('conformToRig', () => {
  const { scene, hips, hand, distal } = buildSkeleton()
  const root = conformToRig(scene, readHumanBones(scene), reference, 2)

  it.each([
    'mixamorigHips',
    'mixamorigLeftHand',
    'mixamorigLeftHandIndex3',
    'mixamorigLeftHandIndex4'
  ])('has a bone called %s', (name) => {
    expect(root.getObjectByName(name)).toBeDefined()
  })

  it('turns a bone to the reference orientation', () => {
    const turned = hand.getWorldQuaternion(new THREE.Quaternion())
    expect(turned.angleTo(reference.get('mixamorigLeftHand')!)).toBeCloseTo(0)
  })

  it.each([
    ['hips', () => hips, [0, 2, 0]],
    ['hand', () => hand, [1, 3, 0]],
    ['fingertip, past a turned hand', () => distal.children[0], [1.24, 3, 0]]
  ])('keeps the %s where it was, facing round and scaled to the height', (_, joint, expected) => {
    const position = joint().getWorldPosition(new THREE.Vector3())
    position.toArray().forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]))
  })

  it('gives a two bone spine the three the rig needs', () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 1, body)
    const spine = bone('Spine', 0, 0.2, pelvis)
    bone('Chest', 0, 0.2, spine)
    const conformed = conformToRig(body, readHumanBones(body), new Map(), 1)
    const heights = ['Spine', 'Spine1', 'Spine2'].map(
      (name) =>
        conformed.getObjectByName(`mixamorig${name}`)?.getWorldPosition(new THREE.Vector3()).y
    )
    expect(heights.map((height) => Number(height?.toFixed(2)))).toEqual([1.2, 1.2, 1.4])
  })

  it('adds a fingertip where the file has none', () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 1, body)
    const last = bone('IndexFinger3_L', 0.1, 0, pelvis)
    conformToRig(body, readHumanBones(body), new Map(), 1)
    expect(last.children.map(({ name }) => name)).toEqual(['mixamorigLeftHandIndex4'])
  })
})

describe('findTexture', () => {
  const picked = new Map(
    ['Face.png', 'Hair_01.png', 'Tops.png', 'F00_000_EyeWhite_00.png'].map((name) => [name, name])
  )

  it.each([
    ['textures\\F00_000_EyeWhite_00.png', 'F00_000_EyeWhite_00.png'],
    ['F00_000_Face_00.png', 'Face.png'],
    ['F00_000_Hair_00_01.png', 'Hair_01.png'],
    ['F00_001_02_Tops_01.png', 'Tops.png'],
    ['F00_000_FaceBrow_00.png', undefined]
  ])('matches %s to %s', (asked, found) => {
    expect(findTexture(asked, picked)).toBe(found)
  })
})
