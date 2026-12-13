import * as THREE from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  BLANK_TEXTURE,
  BONE_NAME_ALIASES,
  FBX_ALPHA_TEST,
  REQUIRED_HUMAN_BONES,
  VRM_BONE_NAMES
} from './config'
import type { VrmHumanBone } from './types'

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

const readSkinnedMeshes = (model: THREE.Object3D): THREE.SkinnedMesh[] =>
  model.getObjectsByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh[]

/**
 * Reads a skeleton's humanoid bones off their names, for files that carry no humanoid map.
 * @param model - The loaded model
 * @returns Every bone whose name is known
 */
export const readHumanBones = (model: THREE.Object3D): VrmHumanBone[] => {
  const found: VrmHumanBone[] = []
  model.traverse((node) => {
    const humanBone = BONE_NAME_ALIASES[node.name.toLowerCase().replace(/[^\da-z]/g, '')]
    if (humanBone && node instanceof THREE.Bone) found.push({ humanBone, node })
  })
  return found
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
 * Makes a loaded skeleton answer to the bass rig: the built-in Mixamo character's bone names and
 * axes, facing the audience, as tall at the hips. The mesh is bound again afterwards, so turning
 * the bones does not deform it.
 * @param scene - The loaded model
 * @param humanBones - Its humanoid bones
 * @param reference - The built-in character's rest orientation per bone name, in world space
 * @param hipsHeight - The built-in character's hips height in world units
 * @returns The character, to add to the scene at the origin
 */
export const conformToRig = (
  scene: THREE.Object3D,
  humanBones: readonly VrmHumanBone[],
  reference: Map<string, THREE.Quaternion>,
  hipsHeight: number
): THREE.Group => {
  const root = new THREE.Group()
  root.add(scene)
  const hips = humanBones.find(({ humanBone }) => humanBone === 'hips')?.node
  if (!hips) throw new Error('The character has no hips bone')
  root.updateMatrixWorld(true)
  if (isFacingAway(humanBones)) root.rotation.y = Math.PI
  root.scale.setScalar(hipsHeight / hips.getWorldPosition(new THREE.Vector3()).y)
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
    if (names.has(node)) joints.push(node)
  })
  joints.forEach((node) => {
    const name = names.get(node) as string
    node.name = name
    const orientation = reference.get(name)
    if (!orientation) return
    turnBone(node, orientation)
    node.updateMatrixWorld(true)
  })

  root.updateMatrixWorld(true)
  readSkinnedMeshes(root).forEach((mesh) => {
    mesh.skeleton.calculateInverses()
    mesh.bind(mesh.skeleton, mesh.matrixWorld)
  })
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
  const { map, color, transparent, side } = source
  return new THREE.MeshLambertMaterial({
    map,
    color,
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
  return { scene: gltf.scene, humanBones, title: vrm?.meta?.title, alphaTest: 0 }
}

const readFbx = (buffer: ArrayBuffer): LoadedFile => {
  const scene = fbxLoader.parse(buffer, '')
  return { scene, humanBones: readHumanBones(scene), alphaTest: FBX_ALPHA_TEST }
}

/**
 * Loads a VRM, GLB or FBX from the visitor's disk as a character the bass rig can drive.
 * @param url - The model's object URL
 * @param textures - The object URL of each texture picked with it, by file name
 * @param reference - The built-in character's rest orientation per bone name, in world space
 * @param hipsHeight - The built-in character's hips height in world units
 * @returns The character and the title its file gives it, if it does
 */
export const loadCharacter = async (
  url: string,
  textures: Record<string, string>,
  reference: Map<string, THREE.Quaternion>,
  hipsHeight: number
): Promise<{ model: THREE.Group; title?: string }> => {
  textureUrls.clear()
  Object.entries(textures).forEach(([name, textureUrl]) => textureUrls.set(name, textureUrl))
  const buffer = await (await fetch(url)).arrayBuffer()
  // Read off the file itself, as an object URL carries no extension.
  const isGltf = new TextDecoder().decode(buffer.slice(0, 4)) === 'glTF'
  const { scene, humanBones, title, alphaTest } = isGltf ? await readGltf(buffer) : readFbx(buffer)
  const found = new Set(humanBones.map(({ humanBone }) => humanBone))
  const missing = REQUIRED_HUMAN_BONES.filter((humanBone) => !found.has(humanBone))
  if (missing.length > 0) {
    throw new Error(`This model is missing the bones: ${missing.join(', ')}`)
  }
  const model = conformToRig(scene, humanBones, reference, hipsHeight)
  model.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return
    child.castShadow = true
    child.frustumCulled = false
    child.material = Array.isArray(child.material)
      ? child.material.map((material) => toLitMaterial(material, alphaTest))
      : toLitMaterial(child.material, alphaTest)
  })
  return { model, title }
}
