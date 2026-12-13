import { describe, expect, it } from 'vitest'
import { createRestTime, restBeat } from './restTime'

describe('restBeat', () => {
  it('lands the foot on the beat and lifts it between beats', () => {
    expect(restBeat(0.5, 0).toeLift).toBeCloseTo(0)
    expect(restBeat(0.25, 0).toeLift).toBeGreaterThan(0.08)
  })

  it('taps only every other cycle', () => {
    expect(restBeat(1.25, 0).toeLift).toBe(0)
  })

  it('nods only in its own cycle', () => {
    expect(restBeat(0.25, 0).nod).toBeCloseTo(1)
    expect(restBeat(1.25, 0).nod).toBe(0)
    expect(restBeat(1.25, 1).nod).toBeCloseTo(1)
  })
})

describe('createRestTime', () => {
  const frames = (isSounding: boolean, isPlaying: boolean) => {
    const step = createRestTime(0)
    return Array.from({ length: 300 }, () => step(isSounding, isPlaying, 0.125, 1 / 60)).at(-1)
  }

  it('keeps time once a player has been quiet in a playing song', () => {
    expect(frames(false, true)?.amount).toBeGreaterThan(0.9)
  })

  it('stays out of the way while playing or when the song is stopped', () => {
    expect(frames(true, true)?.amount).toBe(0)
    expect(frames(false, false)?.amount).toBe(0)
  })
})
