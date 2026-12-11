import * as THREE from 'three'
import { disposeObject } from '@webgamekit/threejs'
import {
  DRUM_COLORS,
  DRUM_KIT,
  DRUM_SHELL_DEPTH,
  DRUM_STOOL,
  INSTRUMENT_CHROME,
  KICK_DRUM
} from './config'
import type { DrumKitModel, DrumPiece } from './types'

const ROUND_SEGMENTS = 28
const STAND_RADIUS = 0.004
const CYMBAL_THICKNESS = 0.003
const HEAD_THICKNESS = 0.002
const STOOL_POST_RADIUS = 0.012
/** The kick's front head sits just inside its shell. */
const KICK_HEAD_INSET = 0.98
/** Lifts each head off its shell so they never z-fight. */
const HEAD_LIFT = 0.0005
/**
 * Where on its face a stick lands, as a fraction of the radius toward the drummer: drums near
 * their middle, cymbals near their rim.
 */
const DRUM_STRIKE_SPOT = 0.3
const CYMBAL_STRIKE_SPOT = 0.7

type StruckPiece = Exclude<DrumPiece, 'kick'>

const shadowed = <T extends THREE.Mesh>(mesh: T): T => {
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

const cylinder = (radius: number, height: number, material: THREE.Material, y = 0): THREE.Mesh => {
  const mesh = shadowed(
    new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, ROUND_SEGMENTS), material)
  )
  mesh.position.y = y
  return mesh
}

type KitMaterials = Record<Exclude<keyof typeof DRUM_COLORS, 'stick'>, THREE.Material>

const buildMaterials = (): KitMaterials => ({
  shell: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.shell, roughness: 0.35 }),
  head: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.head, roughness: 0.7 }),
  cymbal: new THREE.MeshStandardMaterial({
    color: DRUM_COLORS.cymbal,
    metalness: 0.6,
    roughness: 0.35
  }),
  hardware: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.hardware, ...INSTRUMENT_CHROME }),
  stool: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.stool, roughness: 0.8 })
})

/**
 * One drum or cymbal on its stand: the stand rises straight from the floor, the piece sits on
 * top tilted toward the drummer, its head (or the cymbal's face) at the piece's own origin.
 * @param piece - Which piece
 * @param materials - The kit's finishes
 * @returns The stand and the tilted piece, whose head is the strike surface
 */
const buildPiece = (
  piece: StruckPiece,
  materials: KitMaterials
): { stand: THREE.Mesh; head: THREE.Group } => {
  const { position, radius, tilt, cymbal } = DRUM_KIT[piece]
  const [x, y, z] = position
  const stand = cylinder(STAND_RADIUS, y, materials.hardware, y / 2)
  stand.position.x = x
  stand.position.z = z
  const head = new THREE.Group()
  head.name = piece
  head.position.set(x, y, z)
  head.rotation.x = -tilt
  if (cymbal) {
    head.add(cylinder(radius, CYMBAL_THICKNESS, materials.cymbal, -CYMBAL_THICKNESS / 2))
  } else {
    head.add(
      cylinder(radius, DRUM_SHELL_DEPTH, materials.shell, -DRUM_SHELL_DEPTH / 2 - HEAD_LIFT),
      cylinder(radius, HEAD_THICKNESS, materials.head, -HEAD_THICKNESS / 2)
    )
  }
  return { stand, head }
}

const buildKick = (materials: KitMaterials): THREE.Group => {
  const kick = new THREE.Group()
  kick.name = 'kick'
  kick.position.set(...KICK_DRUM.position)
  kick.rotation.x = Math.PI / 2
  kick.add(
    cylinder(KICK_DRUM.radius, KICK_DRUM.depth, materials.shell),
    cylinder(
      KICK_DRUM.radius * KICK_HEAD_INSET,
      HEAD_THICKNESS,
      materials.head,
      -KICK_DRUM.depth / 2
    )
  )
  return kick
}

const buildStool = (seatHeight: number, materials: KitMaterials): THREE.Group => {
  const stool = new THREE.Group()
  stool.name = 'stool'
  stool.add(
    cylinder(STOOL_POST_RADIUS, seatHeight, materials.hardware, seatHeight / 2),
    cylinder(
      DRUM_STOOL.radius,
      DRUM_STOOL.thickness,
      materials.stool,
      seatHeight - DRUM_STOOL.thickness / 2
    )
  )
  return stool
}

/**
 * Builds a drum kit from primitives round a stool: snare, hi-hat, two rack toms, a floor tom,
 * crash and ride on their stands, and the kick lying on its side in front. It is built in
 * character heights from the drummer's feet, so the caller scales it to the drummer.
 * @param seatHeight - The stool's seat height, in character heights, to fit the seated drummer
 * @returns The kit, and where on it each stick lands
 */
export const buildDrumKit = (seatHeight: number): DrumKitModel => {
  const group = new THREE.Group()
  group.name = 'drum-kit'
  const materials = buildMaterials()
  const pieces = (Object.keys(DRUM_KIT) as StruckPiece[]).map((piece) => ({
    piece,
    ...buildPiece(piece, materials)
  }))
  group.add(
    buildKick(materials),
    buildStool(seatHeight, materials),
    ...pieces.flatMap(({ stand, head }) => [stand, head])
  )
  const heads = new Map(pieces.map(({ piece, head }) => [piece, head]))

  const hitPoint = (piece: StruckPiece, target: THREE.Vector3): THREE.Vector3 => {
    const head = heads.get(piece)
    const { radius, cymbal } = DRUM_KIT[piece]
    target.set(0, 0, -radius * (cymbal ? CYMBAL_STRIKE_SPOT : DRUM_STRIKE_SPOT))
    return head ? head.localToWorld(target) : target
  }

  return { group, hitPoint, dispose: () => disposeObject(group) }
}
