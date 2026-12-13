import { CYMBAL_ROCK_ANGLE, CYMBAL_ROCK_DECAY, CYMBAL_ROCK_FREQUENCY } from './config'

/**
 * How far a struck cymbal is tipped: it dips under the stick, swings back past level and dies down.
 * @param secondsSinceHit - Seconds since the stick landed, infinite when it never has
 * @returns The extra tilt in radians
 */
export const cymbalRock = (secondsSinceHit: number): number =>
  Number.isFinite(secondsSinceHit)
    ? CYMBAL_ROCK_ANGLE *
      Math.exp(-CYMBAL_ROCK_DECAY * secondsSinceHit) *
      Math.sin(2 * Math.PI * CYMBAL_ROCK_FREQUENCY * secondsSinceHit)
    : 0
