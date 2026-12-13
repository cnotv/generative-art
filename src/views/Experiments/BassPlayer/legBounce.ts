import * as THREE from 'three'
import { HIPS_BONE, KNEE_BEND_SIGN, KNEE_BOUNCE_BEND, KNEE_REST_BEND, LEG_SIDES } from './config'
import { turnFootOut } from './footTurnOut'

const X_AXIS = new THREE.Vector3(1, 0, 0)
/** The shin turns back twice as far as the thigh tips forward, so the foot lands under the hip. */
const SHIN_TO_THIGH_BEND = -2

type Leg = {
  thigh: THREE.Object3D
  shin: THREE.Object3D
  foot: THREE.Object3D
  thighRest: THREE.Quaternion
  shinRest: THREE.Quaternion
  footRest: THREE.Quaternion
  length: number
}

const findLeg = (model: THREE.Object3D, side: (typeof LEG_SIDES)[number]): Leg => {
  const [thigh, shin, foot] = ['UpLeg', 'Leg', 'Foot'].map((part) => {
    const bone = model.getObjectByName(`mixamorig${side}${part}`)
    if (!bone) throw new Error(`The character has no ${side} ${part} bone`)
    return bone
  })
  return {
    thigh,
    shin,
    foot,
    thighRest: thigh.quaternion.clone(),
    shinRest: shin.quaternion.clone(),
    footRest: foot.quaternion.clone(),
    length: shin.position.length() + foot.position.length()
  }
}

/** Bends the knees in time, keeping the feet on the floor. */
export type LegBounce = {
  /**
   * Poses the legs for one frame.
   * @param nod - The rhythm follower's swing, from -1 to 1
   * @param toeLift - How far the right foot's toes are raised to tap the beat, in radians
   * @param turnOut - How far the right foot points outward, in radians
   */
  bend: (nod: number, toeLift: number, turnOut: number) => void
}

/**
 * Builds the knee bounce: the thigh tips forward, the shin back twice as far and the foot
 * forward again, so the foot keeps its angle, and the hips drop by the height the bent leg loses,
 * which keeps the feet where they were.
 * @param model - The character
 * @returns The bounce, to call every frame
 */
export const createLegBounce = (model: THREE.Object3D): LegBounce => {
  const hips = model.getObjectByName(HIPS_BONE)
  if (!hips) throw new Error('The character has no hips bone')
  const hipsRestY = hips.position.y
  const legs = LEG_SIDES.map((side) => findLeg(model, side))
  const turn = new THREE.Quaternion()

  const bend = (nod: number, toeLift: number, turnOut: number): void => {
    const angle = KNEE_REST_BEND + (KNEE_BOUNCE_BEND * (nod + 1)) / 2
    const signed = KNEE_BEND_SIGN * angle
    legs.forEach((leg) => {
      leg.thigh.quaternion.copy(leg.thighRest).multiply(turn.setFromAxisAngle(X_AXIS, signed))
      leg.shin.quaternion
        .copy(leg.shinRest)
        .multiply(turn.setFromAxisAngle(X_AXIS, SHIN_TO_THIGH_BEND * signed))
      leg.foot.quaternion.copy(leg.footRest).multiply(turn.setFromAxisAngle(X_AXIS, signed))
    })
    const { length, foot } = legs[LEG_SIDES.indexOf('Right')]
    foot.quaternion.multiply(turn.setFromAxisAngle(X_AXIS, toeLift))
    turnFootOut(foot, -turnOut)
    hips.position.y = hipsRestY - length * (1 - Math.cos(angle))
  }

  return { bend }
}
