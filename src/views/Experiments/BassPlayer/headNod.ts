import {
  NOD_ATTACK_SECONDS,
  NOD_CENTER_SECONDS,
  NOD_LEVEL_DECAY_SECONDS,
  NOD_LEVEL_FLOOR,
  NOD_LEVEL_RISE_SECONDS,
  NOD_MAX_STEP,
  NOD_RELEASE_SPEED
} from './config'

/** How gently a swing past the measured peak is rounded off instead of cut flat. */
const NOD_SOFT_CLIP = 1.2

/** Follows the mix's accents with a smooth, normalized nod. */
export type HeadNod = {
  /**
   * Advances the nod by one frame.
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   * @returns The nod, from -1 (head up) to 1 (head down), 0 at rest
   */
  step: (accent: number, delta: number) => number
}

/**
 * Builds the nod follower: each hit pushes, the push ramps in and fades, a critically damped
 * spring follows it, and the spring's swing is normalized around its own slow average by its
 * recent peak, which itself rises and falls smoothly, and rounded off past it. Every stage is continuous, so the head eases into and out of each nod.
 * @param frequency - How many swings a second the spring follows at
 * @returns The follower, at rest
 */
export const createHeadNod = (frequency: number): HeadNod => {
  const angularFrequency = 2 * Math.PI * frequency
  let drive = 0
  let push = 0
  let nod = 0
  let velocity = 0
  let center = 0
  let level = NOD_LEVEL_FLOOR

  const advance = (seconds: number): void => {
    drive *= Math.exp(-NOD_RELEASE_SPEED * seconds)
    push += (drive - push) * (1 - Math.exp(-seconds / NOD_ATTACK_SECONDS))
    velocity += (angularFrequency ** 2 * (push - nod) - 2 * angularFrequency * velocity) * seconds
    nod += velocity * seconds
    center += (nod - center) * (1 - Math.exp(-seconds / NOD_CENTER_SECONDS))
    const swing = Math.abs(nod - center)
    const settle = swing > level ? NOD_LEVEL_RISE_SECONDS : NOD_LEVEL_DECAY_SECONDS
    level = Math.max(NOD_LEVEL_FLOOR, level + (swing - level) * (1 - Math.exp(-seconds / settle)))
  }

  const step = (accent: number, delta: number): number => {
    drive = Math.max(drive, accent)
    const steps = Math.max(1, Math.ceil(delta / NOD_MAX_STEP))
    Array.from({ length: steps }).forEach(() => advance(delta / steps))
    return Math.tanh(((nod - center) / level) * NOD_SOFT_CLIP) / Math.tanh(NOD_SOFT_CLIP)
  }

  return { step }
}
