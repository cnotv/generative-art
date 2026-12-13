import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { conformToRig, findTexture, readHumanBones } from './loadCharacter'
import type { RestBone } from './types'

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

const rest = (x: number, y: number, orientation = new THREE.Quaternion()): RestBone => ({
  position: new THREE.Vector3(x, y, 0),
  orientation
})

const turned = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2)

const reference = new Map([
  ['mixamorigHips', rest(0, 2)],
  ['mixamorigLeftFoot', rest(0.2, 0)],
  ['mixamorigLeftHand', rest(1, 3, turned)],
  ['mixamorigLeftHandIndex1', rest(1.2, 3)],
  ['mixamorigLeftHandIndex2', rest(1.3, 3)]
])

/** A skeleton of bare bones, one per name, all under one group. */
const named = (...names: string[]): THREE.Group => {
  const body = new THREE.Group()
  names.forEach((name) => bone(name, 0, 0, body))
  return body
}

describe('readHumanBones', () => {
  it.each([
    ['VRoid', 'J_Bip_L_UpperArm', 'leftUpperArm'],
    ['VRChat', 'Right_elbow', 'rightLowerArm'],
    ['VRChat fingers', 'LittleFinger1_L', 'leftLittleProximal'],
    ['Mixamo', 'mixamorigLeftUpLeg', 'leftUpperLeg'],
    ['Mixamo, numbered prefix and Sketchfab suffix', 'mixamorig1Hips_02', 'hips'],
    ['Ready Player Me', 'Spine1_54', 'chest'],
    ['Unreal', 'spine_01_03', 'spine'],
    ['Unreal fingers', 'thumb_03_r_00', 'rightThumbDistal'],
    ['Rigify', 'upper_armL_010', 'leftUpperArm']
  ])('knows a %s bone: %s', (_, name, humanBone) => {
    const body = named(name)
    expect(readHumanBones(body)).toEqual([{ humanBone, node: body.children[0] }])
  })

  it.each([
    ['a lower leg to Mixamo', ['LeftUpLeg', 'LeftLeg'], 'LeftLeg', 'leftLowerLeg'],
    ['an upper leg to VRChat', ['Left_leg', 'Left_knee'], 'Left_leg', 'leftUpperLeg'],
    ['the hips to Rigify', ['spine_01', 'spine001_02', 'forearmL'], 'spine_01', 'hips']
  ])('reads a shared name as %s', (_, names, name, humanBone) => {
    const found = readHumanBones(named(...names)).find(({ node }) => node.name === name)
    expect(found?.humanBone).toBe(humanBone)
  })

  it('leaves hair and skirt bones out', () => {
    expect(readHumanBones(named('J_Sec_L_SkirtBack'))).toEqual([])
  })
})

describe('conformToRig', () => {
  const { scene, hips, hand, distal } = buildSkeleton()
  bone('J_Bip_L_Foot', 0, -1, hips)
  const root = conformToRig(scene, readHumanBones(scene), reference)

  it.each([
    'mixamorigHips',
    'mixamorigLeftHand',
    'mixamorigLeftHandIndex3',
    'mixamorigLeftHandIndex4'
  ])('has a bone called %s', (name) => {
    expect(root.getObjectByName(name)).toBeDefined()
  })

  it('turns a bone to the reference orientation', () => {
    const world = hand.getWorldQuaternion(new THREE.Quaternion())
    expect(world.angleTo(turned)).toBeCloseTo(0)
  })

  it.each([
    ['hips', () => hips, [0, 2, 0]],
    ['hand', () => hand, [1, 3, 0]],
    ['fingertip, past a turned hand', () => distal.children[0], [1.24, 3, 0]]
  ])('keeps the %s where it was, facing round and scaled to the height', (_, joint, expected) => {
    const position = joint().getWorldPosition(new THREE.Vector3())
    position.toArray().forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]))
  })

  it('leaves the skin where it was when the file is not stored in its bind pose', () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 1, body)
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0.5, 1, 0], 3))
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0], 4))
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0], 4))
    const mesh = new THREE.SkinnedMesh(geometry)
    body.add(mesh)
    body.updateMatrixWorld(true)
    mesh.bind(new THREE.Skeleton([pelvis]))
    pelvis.rotation.z = Math.PI / 2
    body.updateMatrixWorld(true)
    const vertex = (): number[] =>
      mesh.getVertexPosition(0, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld).toArray()
    const before = vertex()

    conformToRig(body, readHumanBones(body), new Map([['mixamorigHips', rest(0, 1, turned)]]))

    mesh.skeleton.update()
    vertex().forEach((value, axis) => expect(value).toBeCloseTo(before[axis]))
  })

  it('stands a model whose origin is not at its feet on the floor', () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 0, body)
    bone('LeftFoot', 0.1, -4, pelvis)
    const conformed = conformToRig(body, readHumanBones(body), reference)
    const hipsWorld = conformed
      .getObjectByName('mixamorigHips')
      ?.getWorldPosition(new THREE.Vector3())
    expect(hipsWorld?.y).toBeCloseTo(2)
  })

  it('is as tall as the built-in character at the head, however short its legs', () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 1, body)
    bone('Head', 0, 3, pelvis)
    bone('LeftFoot', 0.1, -1, pelvis)
    const conformed = conformToRig(
      body,
      readHumanBones(body),
      new Map([...reference, ['mixamorigHead', rest(0, 6)]])
    )
    const head = conformed.getObjectByName('mixamorigHead')?.getWorldPosition(new THREE.Vector3())
    expect(head?.y).toBeCloseTo(6)
  })

  it('gives a two bone spine the three the rig needs', () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 1, body)
    const spine = bone('Spine', 0, 0.2, pelvis)
    bone('Chest', 0, 0.2, spine)
    const conformed = conformToRig(body, readHumanBones(body), new Map())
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
    conformToRig(body, readHumanBones(body), new Map())
    expect(last.children.map(({ name }) => name)).toEqual(['mixamorigLeftHandIndex4'])
  })

  it('makes up the fingers of a hand that has none', () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 2, body)
    bone('LeftHand', 1, 1, pelvis)
    const conformed = conformToRig(body, readHumanBones(body), reference)
    const made = conformed
      .getObjectByName('mixamorigLeftHandIndex2')
      ?.getWorldPosition(new THREE.Vector3())
    expect(made?.x).toBeCloseTo(1.3)
    expect(made?.y).toBeCloseTo(3)
  })
})

describe('conformToRig, a model standing with its arms down', () => {
  const tPose = new Map(
    (
      [
        ['Hips', 0, 2, 0],
        ['LeftArm', 1, 4, 0],
        ['LeftForeArm', 2, 4, 0],
        ['LeftHand', 3, 4, 0],
        ['LeftHandIndex1', 3.5, 4, 0.2],
        ['LeftHandMiddle1', 3.5, 4, 0],
        ['LeftHandPinky1', 3.5, 4, -0.2]
      ] as const
    ).map(([name, x, y, z]) => [
      `mixamorig${name}`,
      { position: new THREE.Vector3(x, y, z), orientation: new THREE.Quaternion() }
    ])
  )

  /** Arm hanging straight down from the shoulder, palm toward the body, with hands twice as big. */
  const hanging = () => {
    const body = new THREE.Group()
    const pelvis = bone('Hips', 0, 2, body)
    const arm = bone('LeftArm', 1, 2, pelvis)
    const foreArm = bone('LeftForeArm', 0, -1, arm)
    const hand = bone('LeftHand', 0, -1, foreArm)
    const fingers = ['Index', 'Middle', 'Pinky'].map((digit, turn) => {
      const finger = bone(`LeftHand${digit}1`, 0, -1, hand)
      finger.position.z = 0.4 - turn * 0.4
      return finger
    })
    return { body, hand, fingers }
  }

  const { body, fingers } = hanging()
  const conformed = conformToRig(body, readHumanBones(body), tPose)
  const place = (name: string) =>
    conformed.getObjectByName(`mixamorig${name}`)!.getWorldPosition(new THREE.Vector3())
  const direction = (from: string, to: string) => place(to).sub(place(from)).normalize().toArray()

  it.each([
    ['upper arm', 'LeftArm', 'LeftForeArm', [1, 0, 0]],
    ['forearm', 'LeftForeArm', 'LeftHand', [1, 0, 0]],
    ['hand', 'LeftHand', 'LeftHandMiddle1', [1, 0, 0]],
    [
      'knuckles, turning the palm as the built-in one',
      'LeftHandPinky1',
      'LeftHandIndex1',
      [0, 0, 1]
    ]
  ])('raises the %s to where the built-in one points', (_, from, to, expected) => {
    direction(from, to).forEach((value, axis) => expect(value).toBeCloseTo(expected[axis]))
  })

  it('shrinks a hand too big for its arm to the built-in proportion', () => {
    const reach = place('LeftHandMiddle1').distanceTo(place('LeftHand'))
    const forearm = place('LeftHand').distanceTo(place('LeftForeArm'))
    expect(reach / forearm).toBeCloseTo(0.5)
    expect(fingers[1].name).toBe('mixamorigLeftHandMiddle1')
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
