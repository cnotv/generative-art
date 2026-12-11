import * as THREE from 'three'
import { HEAD_NOD_ANGLE, NECK_BONE, SPINE_BONE, SPINE_SWAY_ANGLE } from './config'
import { createHeadNod } from './headNod'

const X_AXIS = new THREE.Vector3(1, 0, 0)

/** Nods a character's head and sways its upper spine with the mix. */
export type UpperBodyNod = {
  /**
   * Poses the neck and spine for one frame.
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   * @returns The nod, from -1 to 1, for anything else that moves with it
   */
  step: (accent: number, delta: number) => number
}

const findBone = (model: THREE.Object3D, name: string): THREE.Object3D => {
  const bone = model.getObjectByName(name)
  if (!bone) throw new Error(`The character has no ${name} bone`)
  return bone
}

/**
 * Builds the nod: the smooth, normalized follower turns the neck and upper spine forward from
 * where they rest.
 * @param model - The character
 * @returns The nod, to step every frame
 */
export const createUpperBodyNod = (model: THREE.Object3D): UpperBodyNod => {
  const neck = findBone(model, NECK_BONE)
  const spine = findBone(model, SPINE_BONE)
  const neckRest = neck.quaternion.clone()
  const spineRest = spine.quaternion.clone()
  const headNod = createHeadNod()
  const beatTurn = new THREE.Quaternion()

  const step = (accent: number, delta: number): number => {
    const nod = headNod.step(accent, delta)
    neck.quaternion.copy(neckRest).multiply(beatTurn.setFromAxisAngle(X_AXIS, HEAD_NOD_ANGLE * nod))
    spine.quaternion
      .copy(spineRest)
      .multiply(beatTurn.setFromAxisAngle(X_AXIS, SPINE_SWAY_ANGLE * nod))
    return nod
  }

  return { step }
}
