import * as THREE from 'three'
import { HEAD_NOD_ANGLE, NECK_BONE, SPINE_BONE, SPINE_SWAY_ANGLE } from './config'
import { createHeadNod } from './headNod'
import { createLegBounce } from './legBounce'

const X_AXIS = new THREE.Vector3(1, 0, 0)

/** Nods the character's head, sways its upper spine and bends its knees with the mix. */
export type BeatNod = {
  /**
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   */
  step: (accent: number, delta: number) => void
}

/**
 * Builds the nod, driven through the smooth, normalized follower so the head never snaps.
 * @param model - The character
 * @returns The nod to step every frame, which allocates nothing
 */
export const createBeatNod = (model: THREE.Object3D): BeatNod => {
  const bone = (name: string): THREE.Bone => {
    const found = model.getObjectByName(name)
    if (!(found instanceof THREE.Bone)) throw new Error(`The character has no ${name} bone`)
    return found
  }
  const neck = bone(NECK_BONE)
  const spine = bone(SPINE_BONE)
  const neckRest = neck.quaternion.clone()
  const spineRest = spine.quaternion.clone()
  const headNod = createHeadNod()
  const legBounce = createLegBounce(model)
  // Pre-allocated: written every frame, and the loop allocates nothing.
  const beatTurn = new THREE.Quaternion()

  const step: BeatNod['step'] = (accent, delta) => {
    const nod = headNod.step(accent, delta)
    legBounce.bend(nod)
    neck.quaternion.copy(neckRest).multiply(beatTurn.setFromAxisAngle(X_AXIS, HEAD_NOD_ANGLE * nod))
    spine.quaternion
      .copy(spineRest)
      .multiply(beatTurn.setFromAxisAngle(X_AXIS, SPINE_SWAY_ANGLE * nod))
  }

  return { step }
}
