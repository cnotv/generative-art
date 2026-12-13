import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  BLANK_TEXTURE,
  BONE_NAME_TABLES,
  FBX_ALPHA_TEST,
  REQUIRED_HUMAN_BONES,
  VRM_BONE_NAMES
} from './config'
import type { RestBone, VrmHumanBone } from './types'
import type { OptionCredit } from '@/stores/viewConfig'
import { readCredit } from './modelCredit'

/**
 * Turns one bone to face a world orientation, leaving every joint below it where it was.
 * @param bone - The bone, its parents already turned
 * @param orientation - The world orientation it should have
 */
const turnBone = (bone: THREE.Object3D, orientation: THREE.Quaternion): void => {
  if (!bone.parent) return
  const local = bone.parent
    .getWorldQuaternion(new THREE.Quaternion())
    .invert()
    .multiply(orientation)
  const undo = local.clone().invert().multiply(bone.quaternion)
  bone.quaternion.copy(local)
  bone.children.forEach((child) => {
    child.position.applyQuaternion(undo)
    child.quaternion.premultiply(undo)
  })
}

/**
 * Lets bones be turned without the skin moving: a file need not be stored in its bind pose, so
 * what each bone does to the skin now is kept, rather than the skin bound again.
 * @param model - The model, standing where it will stand
 * @returns The function to call once the bones are turned
 */
const holdSkin = (model: THREE.Object3D): (() => void) => {
  const meshes = model.getObjectsByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh[]
  const held = [...new Set(meshes.map((mesh) => mesh.skeleton))].map((skeleton) => ({
    skeleton,
    worlds: skeleton.bones.map((bone) => bone.matrixWorld.clone())
  }))
  return () => {
    model.updateMatrixWorld(true)
    held.forEach(({ skeleton, worlds }) =>
      skeleton.bones.forEach((bone, index) => {
        skeleton.boneInverses[index].premultiply(
          bone.matrixWorld.clone().invert().multiply(worlds[index])
        )
      })
    )
  }
}

/**
 * The joint a rig bone of the arm or hand points at.
 * @param name - The bone's rig name
 * @returns The next joint's rig name, or nothing for a bone that is left as it stands
 */
const nextJoint = (name: string): string | undefined => {
  if (/(Left|Right)Arm$/.test(name)) return name.replace(/Arm$/, 'ForeArm')
  if (name.endsWith('ForeArm')) return name.replace(/ForeArm$/, 'Hand')
  if (/(Left|Right)Hand$/.test(name)) return `${name}Middle1`
  const joint = name.match(/Hand[A-Za-z]+([1-3])$/)?.[1]
  return joint ? `${name.slice(0, -1)}${Number(joint) + 1}` : undefined
}

/**
 * The turn that faces one way along and across a hand.
 * @param along - From the wrist to the middle knuckle
 * @param across - From one side of the knuckles to the other
 * @returns The orientation of the two
 */
const facing = (along: THREE.Vector3, across: THREE.Vector3): THREE.Quaternion => {
  const forward = along.clone().normalize()
  const side = across.clone().addScaledVector(forward, -across.dot(forward)).normalize()
  return new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(forward, side, forward.clone().cross(side))
  )
}

/**
 * The turn that lays a bone of the loaded model along the built-in one's. A hand is also rolled
 * until its knuckles line up, so the palm faces the same way.
 * @param joint - The bone, already under its rig name
 * @param root - The character
 * @param reference - The built-in character's rest bones
 * @returns The turn in world space, or nothing when either skeleton lacks the joints for it
 */
const turnOnto = (
  joint: THREE.Object3D,
  root: THREE.Object3D,
  reference: Map<string, RestBone>
): THREE.Quaternion | undefined => {
  const next = nextJoint(joint.name)
  const isHand = /(Left|Right)Hand$/.test(joint.name)
  const spanOf = (from: string, to: string) => {
    const [start, end] = [root.getObjectByName(from), root.getObjectByName(to)]
    const [restStart, restEnd] = [reference.get(from), reference.get(to)]
    if (!start || !end || !restStart || !restEnd) return undefined
    return {
      actual: end
        .getWorldPosition(new THREE.Vector3())
        .sub(start.getWorldPosition(new THREE.Vector3())),
      wanted: restEnd.position.clone().sub(restStart.position)
    }
  }
  const along = next ? spanOf(joint.name, next) : undefined
  if (!along) return undefined
  const across = isHand ? spanOf(`${joint.name}Pinky1`, `${joint.name}Index1`) : undefined
  return across
    ? facing(along.wanted, across.wanted).multiply(facing(along.actual, across.actual).invert())
    : new THREE.Quaternion().setFromUnitVectors(along.actual.normalize(), along.wanted.normalize())
}

/**
 * Poses the model's arms and fingers as the built-in character rests, skin and all: the rig's
 * turns are about each bone's own axes, which only fit a limb that lies the same way.
 * @param root - The character, its bones under their rig names
 * @param joints - Those bones, parents before children
 * @param reference - The built-in character's rest bones
 */
const poseAsReference = (
  root: THREE.Object3D,
  joints: readonly THREE.Object3D[],
  reference: Map<string, RestBone>
): void => {
  joints.forEach((joint) => {
    const turn = turnOnto(joint, root, reference)
    if (!turn || !joint.parent) return
    joint.quaternion.copy(
      joint.parent
        .getWorldQuaternion(new THREE.Quaternion())
        .invert()
        .multiply(turn.multiply(joint.getWorldQuaternion(new THREE.Quaternion())))
    )
    joint.updateMatrixWorld(true)
  })
}

/**
 * Shrinks a hand that is larger for its arm than the built-in one's: the instrument's neck and
 * the wrist's place beside it are sized for that hand, and a larger one goes through the wood.
 * @param root - The character, its bones under their rig names
 * @param reference - The built-in character's rest bones
 */
const fitHands = (root: THREE.Object3D, reference: Map<string, RestBone>): void => {
  ;['Left', 'Right'].forEach((side) => {
    const names = ['ForeArm', 'Hand', 'HandMiddle1'].map((part) => `mixamorig${side}${part}`)
    const bones = names.map((name) => root.getObjectByName(name))
    const rests = names.map((name) => reference.get(name)?.position)
    const [elbow, wrist, knuckle] = bones.map((node) => node?.getWorldPosition(new THREE.Vector3()))
    const [restElbow, restWrist, restKnuckle] = rests
    if (!elbow || !wrist || !knuckle || !restElbow || !restWrist || !restKnuckle) return
    const wanted = restWrist.distanceTo(restKnuckle) / restElbow.distanceTo(restWrist)
    const actual = wrist.distanceTo(knuckle) / elbow.distanceTo(wrist)
    if (actual > wanted) bones[1]?.scale.multiplyScalar(wanted / actual)
  })
  root.updateMatrixWorld(true)
}

/**
 * A bone name as the tables spell it, as it is and without the number some sites add to it.
 * @param name - The bone's name in the file
 * @returns Both spellings, the untouched one first
 */
const spellingsOf = (name: string): string[] =>
  [name, name.replace(/_\d+$/, '')].map((spelling) =>
    spelling
      .toLowerCase()
      .replace(/^mixamorig\d*/, '')
      .replace(/[^\da-z]/g, '')
  )

/**
 * Reads a skeleton's humanoid bones off their names, for files that carry no humanoid map, by
 * whichever naming convention knows the most of them.
 * @param model - The loaded model
 * @returns Every bone whose name is known
 */
export const readHumanBones = (model: THREE.Object3D): VrmHumanBone[] => {
  const bones = model.getObjectsByProperty('isBone', true)
  const readings = BONE_NAME_TABLES.map((table) =>
    bones.flatMap((node) => {
      const humanBone = spellingsOf(node.name)
        .map((spelling) => table[spelling])
        .find(Boolean)
      return humanBone ? [{ humanBone, node }] : []
    })
  )
  return readings.reduce((best, reading) => (reading.length > best.length ? reading : best))
}

/**
 * Whether the character looks away from the audience: facing it, its left is toward +x.
 * @param humanBones - The character's humanoid bones
 * @returns True when the left hand or leg is on the -x side of the right one
 */
const isFacingAway = (humanBones: readonly VrmHumanBone[]): boolean => {
  const acrossOf = (humanBone: string): number | undefined =>
    humanBones
      .find((entry) => entry.humanBone === humanBone)
      ?.node.getWorldPosition(new THREE.Vector3()).x
  const left = acrossOf('leftHand') ?? acrossOf('leftUpperLeg')
  const right = acrossOf('rightHand') ?? acrossOf('rightUpperLeg')
  return left !== undefined && right !== undefined && left < right
}

/**
 * The rig hangs the bass, the strap and the nod on three spine bones. A skeleton with two gets
 * them moved up one, and a bare bone marks the lowest one's place.
 * @param names - The rig name of each node, changed in place
 */
const fillSpine = (names: Map<THREE.Object3D, string>): void => {
  const nodeOf = (name: string) => [...names].find(([, rigName]) => rigName === name)?.[0]
  const hips = nodeOf('mixamorigHips')
  const spine = nodeOf('mixamorigSpine')
  const chest = nodeOf('mixamorigSpine1')
  if (nodeOf('mixamorigSpine2') || !hips || !spine || !chest) return
  const marker = new THREE.Bone()
  hips.add(marker)
  marker.position.copy(hips.worldToLocal(spine.getWorldPosition(new THREE.Vector3())))
  names.set(marker, 'mixamorigSpine').set(spine, 'mixamorigSpine1').set(chest, 'mixamorigSpine2')
}

/**
 * Fingertips are not humanoid bones: the joint past each last one stands for Mixamo's fourth,
 * and a file without one gets it, a little shorter than the joint before.
 * @param names - The rig name of each node, changed in place
 */
const fillFingertips = (names: Map<THREE.Object3D, string>): void => {
  const lastJoints = [...names].filter(([, name]) => /Hand[A-Za-z]+3$/.test(name))
  lastJoints.forEach(([node, name]) => {
    const tip = node.children[0] ?? new THREE.Bone()
    if (tip.parent !== node) {
      node.add(tip)
      tip.position.copy(node.position).multiplyScalar(0.8)
    }
    names.set(tip, `${name.slice(0, -1)}4`)
  })
}

/**
 * Scales the character to stand as tall at the head as the built-in one, on the same floor with
 * its hips over the middle, wherever its own origin was. A skeleton with no head bone is
 * measured at the hips.
 * @param root - The group round the model, turned to face the audience
 * @param humanBones - The model's humanoid bones
 * @param reference - The built-in character's rest bones
 */
const standOnStage = (
  root: THREE.Object3D,
  humanBones: readonly VrmHumanBone[],
  reference: Map<string, RestBone>
): void => {
  const positionOf = (humanBone: string): THREE.Vector3 | undefined =>
    humanBones
      .find((entry) => entry.humanBone === humanBone)
      ?.node.getWorldPosition(new THREE.Vector3())
  const hips = positionOf('hips')
  if (!hips) throw new Error('The character has no hips bone')
  const head = positionOf('head')
  const top = (head && reference.get('mixamorigHead')) || reference.get('mixamorigHips')
  const topY = (head && reference.has('mixamorigHead') ? head : hips).y
  const floor = reference.get('mixamorigLeftFoot')?.position.y ?? 0
  const foot = positionOf('leftFoot')?.y ?? 0
  const scale = ((top?.position.y ?? topY) - floor) / (topY - foot) || 1
  root.scale.setScalar(scale)
  root.position.set(-hips.x * scale, floor - foot * scale, -hips.z * scale)
}

/**
 * Gives a hand without fingers the built-in character's, unseen, for the rig to hold on to.
 * @param root - The character, its bones already renamed and turned
 * @param reference - The built-in character's rest bones
 */
const fillFingers = (root: THREE.Object3D, reference: Map<string, RestBone>): void => {
  // Sorted, so that each joint is made after the one it hangs from.
  const fingerNames = [...reference.keys()]
    .filter((name) => /Hand[A-Za-z]+[1-4]$/.test(name))
    .sort()
  fingerNames.forEach((name) => {
    if (root.getObjectByName(name)) return
    const joint = Number(name.slice(-1))
    const parentName =
      joint === 1 ? name.replace(/(Hand)[A-Za-z]+1$/, '$1') : `${name.slice(0, -1)}${joint - 1}`
    const parent = root.getObjectByName(parentName)
    const from = reference.get(parentName)
    const to = reference.get(name)
    if (!parent || !from || !to) return
    const finger = new THREE.Bone()
    finger.name = name
    parent.add(finger)
    parent.updateWorldMatrix(true, false)
    const goal = parent.getWorldPosition(new THREE.Vector3()).add(to.position).sub(from.position)
    finger.position.copy(parent.worldToLocal(goal))
    finger.updateMatrixWorld(true)
    turnBone(finger, to.orientation)
  })
}

/**
 * Makes a loaded skeleton answer to the bass rig: the built-in Mixamo character's bone names and
 * axes, facing the audience, as tall. The mesh is bound again afterwards, so turning
 * the bones does not deform it.
 * @param scene - The loaded model
 * @param humanBones - Its humanoid bones
 * @param reference - The built-in character's rest bones by name
 * @returns The character, to add to the scene at the origin
 */
export const conformToRig = (
  scene: THREE.Object3D,
  humanBones: readonly VrmHumanBone[],
  reference: Map<string, RestBone>
): THREE.Group => {
  const root = new THREE.Group()
  root.add(scene)
  root.updateMatrixWorld(true)
  if (isFacingAway(humanBones)) root.rotation.y = Math.PI
  root.updateMatrixWorld(true)
  standOnStage(root, humanBones, reference)
  root.updateMatrixWorld(true)
  const names = new Map(
    humanBones.flatMap(({ humanBone, node }) =>
      VRM_BONE_NAMES[humanBone] ? [[node, VRM_BONE_NAMES[humanBone]] as const] : []
    )
  )
  fillSpine(names)
  fillFingertips(names)

  const joints: THREE.Object3D[] = []
  // Parents before children, so each turn starts from parents already turned.
  scene.traverse((node) => {
    const name = names.get(node)
    if (!name) return
    node.name = name
    joints.push(node)
  })
  root.updateMatrixWorld(true)
  poseAsReference(root, joints, reference)
  fitHands(root, reference)
  // From here the bones only change their axes, and the skin stays in the pose just given.
  const releaseSkin = holdSkin(root)
  joints.forEach((node) => {
    const orientation = reference.get(node.name)?.orientation
    if (!orientation) return
    turnBone(node, orientation)
    node.updateMatrixWorld(true)
  })

  fillFingers(root, reference)
  releaseSkin()
  return new THREE.Group().add(root)
}

/**
 * Every material lit by the stage lamps, keeping its own look: a VRM's unlit ones would ignore
 * them, and an FBX's cut-out textures need their cut-off.
 * @param material - A material as the file ships it
 * @param alphaTest - The cut-off for a material that sets none
 * @returns The same look, lit
 */
const toLitMaterial = (material: THREE.Material, alphaTest: number): THREE.Material => {
  const source = material as THREE.MeshBasicMaterial
  const { map, color, transparent, side, vertexColors } = source
  // Some downloads paint through the glow channel alone, over a black base colour.
  const { emissive, emissiveMap } = material as THREE.MeshStandardMaterial
  return new THREE.MeshLambertMaterial({
    map,
    color,
    vertexColors,
    emissive,
    emissiveMap,
    transparent: transparent && !alphaTest,
    alphaTest: source.alphaTest || alphaTest,
    side
  })
}

/**
 * The picked texture an FBX means by a path: by file name, else by the shorter name VRoid
 * exports are often renamed to, with the model and variant numbers gone.
 * @param asked - The path the FBX has for the texture
 * @param picked - The object URL of each picked file, by name
 * @returns The texture's object URL, if it was picked
 */
export const findTexture = (asked: string, picked: Map<string, string>): string | undefined => {
  const name = asked.split(/[/\\]/).pop() ?? ''
  const short = name.replace(/^F\d\d(_\d+)+_/, '')
  const candidates = [name, short, short.replace('_00', ''), short.replace(/(_\d+)+\./, '.')]
  return picked.get(candidates.find((candidate) => picked.has(candidate)) ?? '')
}

const gltfLoader = new GLTFLoader()
// three.js dropped this older material extension, and many downloads still use it for colour.
gltfLoader.register((parser) => ({
  name: 'KHR_materials_pbrSpecularGlossiness',
  extendMaterialParams: async (index: number, parameters: THREE.MeshStandardMaterialParameters) => {
    const extension = parser.json.materials[index].extensions?.KHR_materials_pbrSpecularGlossiness
    if (!extension) return
    if (extension.diffuseFactor) {
      parameters.color = new THREE.Color().fromArray(extension.diffuseFactor)
    }
    if (extension.diffuseTexture) {
      await parser.assignTexture(parameters, 'map', extension.diffuseTexture, THREE.SRGBColorSpace)
    }
  }
}))
/** The picked textures by file name; an FBX asks for them by the paths they had when exported. */
const textureUrls = new Map<string, string>()
const fbxManager = new THREE.LoadingManager()
fbxManager.setURLModifier((url) =>
  /^(blob|data):/.test(url) ? url : (findTexture(url, textureUrls) ?? BLANK_TEXTURE)
)
const fbxLoader = new FBXLoader(fbxManager)

type LoadedFile = {
  scene: THREE.Object3D
  humanBones: VrmHumanBone[]
  title?: string
  credit?: OptionCredit
  alphaTest: number
}

const readGltf = async (buffer: ArrayBuffer): Promise<LoadedFile> => {
  const gltf = await gltfLoader.parseAsync(buffer, '')
  const vrm = gltf.parser.json.extensions?.VRM
  const mapped = vrm?.humanoid?.humanBones as { bone: string; node: number }[] | undefined
  const humanBones = mapped
    ? await Promise.all(
        mapped.map(async ({ bone, node }) => ({
          humanBone: bone,
          node: (await gltf.parser.getDependency('node', node)) as THREE.Object3D
        }))
      )
    : readHumanBones(gltf.scene)
  const credit = readCredit(gltf.parser.json)
  return { scene: gltf.scene, humanBones, title: vrm?.meta?.title, credit, alphaTest: 0 }
}

const readFbx = (buffer: ArrayBuffer): LoadedFile => {
  const scene = fbxLoader.parse(buffer, '')
  return { scene, humanBones: readHumanBones(scene), alphaTest: FBX_ALPHA_TEST }
}

/**
 * Loads a VRM, GLB or FBX from the visitor's disk as a character the bass rig can drive.
 * @param url - The model's object URL
 * @param textures - The object URL of each texture picked with it, by file name
 * @param reference - The built-in character's rest bones by name
 * @returns The character and the title its file gives it, if it does
 */
export const loadCharacter = async (
  url: string,
  textures: Record<string, string>,
  reference: Map<string, RestBone>
): Promise<{ model: THREE.Group; title?: string; credit?: OptionCredit }> => {
  textureUrls.clear()
  Object.entries(textures).forEach(([name, textureUrl]) => textureUrls.set(name, textureUrl))
  const buffer = await (await fetch(url)).arrayBuffer()
  // Read off the file itself, as an object URL carries no extension.
  const isGltf = new TextDecoder().decode(buffer.slice(0, 4)) === 'glTF'
  const { scene, humanBones, title, credit, alphaTest } = isGltf
    ? await readGltf(buffer)
    : readFbx(buffer)
  if (scene.getObjectsByProperty('isBone', true).length === 0) {
    throw new Error('This model has no skeleton, so it cannot be posed. Rig it first.')
  }
  const found = new Set(humanBones.map(({ humanBone }) => humanBone))
  const missing = REQUIRED_HUMAN_BONES.filter((humanBone) => !found.has(humanBone))
  if (missing.length > 0) {
    throw new Error(`This model is missing the bones: ${missing.join(', ')}`)
  }
  const model = conformToRig(scene, humanBones, reference)
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    child.castShadow = true
    child.frustumCulled = false
    child.material = Array.isArray(child.material)
      ? child.material.map((material) => toLitMaterial(material, alphaTest))
      : toLitMaterial(child.material, alphaTest)
  })
  return { model, title, credit }
}
