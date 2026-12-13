import * as THREE from 'three'
import {
  INSTRUMENT_BODY_HALF_WIDTH,
  INSTRUMENT_MAX_LIFT,
  INSTRUMENT_NECK_HALF_WIDTH,
  INSTRUMENT_SKIN_GAP
} from './config'
import type { StringedInstrumentDimensions } from './types'

/** The body ends about here along the instrument; past it, only the neck can touch. */
const BODY_END_X = 0.25
const BODY_START_X = -0.27
const HEADSTOCK_LENGTH = 0.16
/** Arms reach across an instrument on purpose; only what holds it up is in its way. */
const TORSO_BONE = /(Hips|Spine\d?|UpLeg)$/

/**
 * How far forward an instrument has to move for its back to clear the body under it.
 * @param points - Points of the body, in the instrument's own space
 * @param dimensions - The instrument's sizes
 * @returns The distance along the instrument's front, in its own unit
 */
export const liftClearOfBody = (
  points: readonly THREE.Vector3[],
  { nutX, bodyThickness }: StringedInstrumentDimensions
): number => {
  const back = -bodyThickness / 2 - INSTRUMENT_SKIN_GAP
  const lift = points.reduce((furthest, { x, y, z }) => {
    const halfWidth = x < BODY_END_X ? INSTRUMENT_BODY_HALF_WIDTH : INSTRUMENT_NECK_HALF_WIDTH
    const isUnder = x > BODY_START_X && x < nutX + HEADSTOCK_LENGTH && Math.abs(y) < halfWidth
    return isUnder ? Math.max(furthest, z - back) : furthest
  }, 0)
  return Math.min(lift, INSTRUMENT_MAX_LIFT)
}

/**
 * The posed skin of a character's torso and thighs.
 * @param model - The character
 * @param space - What to give the points relative to
 * @returns Every vertex that follows one of those bones most
 */
export const readTorsoPoints = (model: THREE.Object3D, space: THREE.Object3D): THREE.Vector3[] => {
  model.updateMatrixWorld(true)
  space.updateMatrixWorld(true)
  const meshes = model.getObjectsByProperty('isSkinnedMesh', true) as THREE.SkinnedMesh[]
  return meshes.flatMap((mesh) => {
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes
    return Array.from({ length: position.count }, (_, vertex) => vertex).flatMap((vertex) => {
      const weights = [0, 1, 2, 3].map((slot) => skinWeight.getComponent(vertex, slot))
      const slot = weights.indexOf(Math.max(...weights))
      const bone = mesh.skeleton.bones[skinIndex.getComponent(vertex, slot)]
      if (!bone || !TORSO_BONE.test(bone.name)) return []
      const point = mesh.getVertexPosition(vertex, new THREE.Vector3())
      return [space.worldToLocal(point.applyMatrix4(mesh.matrixWorld))]
    })
  })
}
