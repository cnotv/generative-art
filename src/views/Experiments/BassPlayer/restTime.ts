import {
  REST_AFTER_SECONDS,
  REST_BEATS_PER_CYCLE,
  REST_BLEND_SPEED,
  REST_NOD_EVERY_CYCLES,
  REST_NODS_PER_CYCLE,
  REST_TAP_ANGLE,
  REST_TAP_EVERY_CYCLES,
  REST_TURN_OUT
} from './config'
import type { RestMotion } from './types'

/**
 * Where the foot and head are for a player keeping time: in every other cycle the toes lift
 * between beats and land on them, and in one cycle out of a few the head makes slow nods.
 * @param cycle - The song's position in cycles
 * @param turn - Which cycle of the few this player nods in, so they do not all nod together
 * @returns The toe lift in radians and the nod, from 0 (upright) to 1 (down)
 */
export const restBeat = (cycle: number, turn: number): Pick<RestMotion, 'toeLift' | 'nod'> => {
  const beat = (cycle * REST_BEATS_PER_CYCLE) % 1
  const isTapping = (Math.floor(cycle) + turn) % REST_TAP_EVERY_CYCLES === 0
  const isNodding = Math.floor(cycle) % REST_NOD_EVERY_CYCLES === turn % REST_NOD_EVERY_CYCLES
  return {
    toeLift: isTapping ? REST_TAP_ANGLE * Math.sin(Math.PI * beat) : 0,
    nod: isNodding ? Math.sin(Math.PI * cycle * REST_NODS_PER_CYCLE) ** 2 : 0
  }
}

/**
 * Follows whether one player has gone quiet while the song carries on, and eases them into
 * keeping time and back out of it.
 * @param turn - Which cycle of the few this player nods in
 * @returns A step to call every frame
 */
export const createRestTime = (
  turn: number
): ((isSounding: boolean, isPlaying: boolean, cycle: number, delta: number) => RestMotion) => {
  let silentSeconds = 0
  let amount = 0
  return (isSounding, isPlaying, cycle, delta) => {
    silentSeconds = isSounding || !isPlaying ? 0 : silentSeconds + delta
    const goal = silentSeconds > REST_AFTER_SECONDS ? 1 : 0
    amount += (goal - amount) * (1 - Math.exp(-REST_BLEND_SPEED * delta))
    const { toeLift, nod } = restBeat(cycle, turn)
    return { amount, toeLift: toeLift * amount, turnOut: REST_TURN_OUT * amount, nod }
  }
}
