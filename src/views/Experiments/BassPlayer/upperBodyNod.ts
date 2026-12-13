import * as THREE from 'three'
import { NECK_BONE, SPINE_BONE } from './config'
import { createHeadNod } from './headNod'
import type { NodStyle, RestMotion } from './types'

/** The spine leans sideways by this fraction of the head's side tilt. */
const SPINE_ROLL_SHARE = 0.25

/** Nods a character's head and sways its upper spine with the mix. */
export type UpperBodyNod = {
  /**
   * Poses the neck and spine for one frame.
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   * @param rest - How far the player is into keeping time, whose slow nod then takes over
   * @returns The nod, from -1 to 1, for anything else that moves with it
   */
  step: (accent: number, delta: number, rest: RestMotion) => number
}

const findBone = (model: THREE.Object3D, name: string): THREE.Object3D => {
  const bone = model.getObjectByName(name)
  if (!bone) throw new Error(`The character has no ${name} bone`)
  return bone
}

/**
 * Builds the nod: the smooth, normalized follower turns the neck forward, to the side and about
 * its own axis, and leans the upper spine, each by the style's own angle from where they rest.
 * @param model - The character
 * @param style - How this player moves
 * @returns The nod, to step every frame
 */
export const createUpperBodyNod = (model: THREE.Object3D, style: NodStyle): UpperBodyNod => {
  const neck = findBone(model, NECK_BONE)
  const spine = findBone(model, SPINE_BONE)
  const neckRest = neck.quaternion.clone()
  const spineRest = spine.quaternion.clone()
  const headNod = createHeadNod(style.frequency)
  const turn = new THREE.Quaternion()
  const euler = new THREE.Euler()

  const step = (accent: number, delta: number, rest: RestMotion): number => {
    const followed = headNod.step(accent, delta)
    const nod = followed + (rest.nod - followed) * rest.amount
    neck.quaternion
      .copy(neckRest)
      .multiply(turn.setFromEuler(euler.set(style.pitch * nod, style.yaw * nod, style.roll * nod)))
    spine.quaternion
      .copy(spineRest)
      .multiply(
        turn.setFromEuler(euler.set(style.spine * nod, 0, style.roll * SPINE_ROLL_SHARE * nod))
      )
    return nod
  }

  return { step }
}
