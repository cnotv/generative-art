import * as THREE from 'three'
import {
  STRAP_COLOR,
  STRAP_RAY_START,
  STRAP_SKIN_GAP,
  STRAP_SKIN_REACH,
  STRAP_WAYPOINTS,
  STRAP_WIDTH
} from './config'
import type { StringedInstrument } from './types'

const STRAP_SEGMENTS = 160

/**
 * A flat band along a path, lying on the body: its width runs square to both the path and the
 * direction out from the chest, so it wraps the shoulder and back instead of standing on edge.
 * @param path - The strap's centre line
 * @param chestCentre - A point inside the torso the band lies round
 * @param halfWidth - Half the band's width
 * @returns The band's geometry
 */
const bandAlong = (
  path: THREE.Curve<THREE.Vector3>,
  chestCentre: THREE.Vector3,
  halfWidth: number
): THREE.BufferGeometry => {
  const samples = Array.from({ length: STRAP_SEGMENTS + 1 }, (_, index) => {
    const along = index / STRAP_SEGMENTS
    const point = path.getPointAt(along)
    const outward = point.clone().sub(chestCentre).normalize()
    const across = path.getTangentAt(along).cross(outward).normalize().multiplyScalar(halfWidth)
    return [point.clone().add(across), point.clone().sub(across)]
  })
  const positions = samples.flatMap(([left, right]) => [...left.toArray(), ...right.toArray()])
  const indices = Array.from({ length: STRAP_SEGMENTS }, (_, index) => {
    const first = index * 2
    return [first, first + 1, first + 2, first + 1, first + 3, first + 2]
  }).flat()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * Where a strap waypoint rests: a ray from well outside the body, along the waypoint's direction,
 * back toward its bone, and the first surface it meets close enough to the bone to be the body,
 * lifted by the gap: hair is part of the same mesh and a ray onto the shoulder passes through it
 * first, while the shirt is close and should be rested on, not slipped under. Falls back to the bone plus
 * the offset when the ray misses.
 * @param skins - The character's skinned meshes
 * @param anchor - The bone the waypoint hangs off, in world space
 * @param offset - The waypoint's direction and distance out from the bone, in world units
 * @param characterHeight - The character's height in world units
 * @returns The waypoint on the skin, in world space
 */
const restOnSkin = (
  skins: THREE.Object3D[],
  anchor: THREE.Vector3,
  offset: THREE.Vector3,
  characterHeight: number
): THREE.Vector3 => {
  const outward = offset.clone().normalize()
  const origin = anchor.clone().addScaledVector(outward, STRAP_RAY_START * characterHeight)
  const rayLength = origin.distanceTo(anchor)
  const hit = new THREE.Raycaster(origin, outward.clone().negate(), 0, rayLength)
    .intersectObjects(skins, false)
    .find(({ point }) => point.distanceTo(anchor) < STRAP_SKIN_REACH * characterHeight)
  return hit
    ? hit.point.addScaledVector(outward, STRAP_SKIN_GAP * characterHeight)
    : anchor.clone().add(offset)
}

/**
 * Lays a leather strap from the instrument's horn button over the left shoulder and round the back to
 * its end pin, and hangs it from the same bone as the instrument so both move with the body. Built
 * once, in the pose the instrument was strapped on in.
 * @param model - The character, with the instrument already strapped on
 * @param instrument - The bass or guitar it holds
 * @param holdBone - The bone the instrument hangs from
 * @param characterHeight - The character's height in world units
 * @returns The strap mesh, already attached to the hold bone
 */
export const buildStrap = (
  model: THREE.Object3D,
  instrument: StringedInstrument,
  holdBone: THREE.Object3D,
  characterHeight: number
): THREE.Mesh => {
  model.updateMatrixWorld(true)
  const skins = model.getObjectsByProperty('isSkinnedMesh', true)
  const bodyPoints = STRAP_WAYPOINTS.map(({ bone, offset }) => {
    const anchor = model.getObjectByName(bone)
    if (!anchor) throw new Error(`The character has no ${bone} bone`)
    return restOnSkin(
      skins,
      anchor.getWorldPosition(new THREE.Vector3()),
      new THREE.Vector3(...offset).multiplyScalar(characterHeight),
      characterHeight
    )
  })
  const path = new THREE.CatmullRomCurve3([
    instrument.group.localToWorld(instrument.strapButtons[0].clone()),
    ...bodyPoints,
    instrument.group.localToWorld(instrument.strapButtons[1].clone())
  ])
  const strap = new THREE.Mesh(
    bandAlong(
      path,
      holdBone.getWorldPosition(new THREE.Vector3()),
      (STRAP_WIDTH * characterHeight) / 2
    ),
    new THREE.MeshStandardMaterial({
      color: STRAP_COLOR,
      roughness: 0.9,
      side: THREE.DoubleSide
    })
  )
  strap.name = `${instrument.group.name}-strap`
  strap.castShadow = true
  model.parent?.add(strap)
  holdBone.attach(strap)
  return strap
}
