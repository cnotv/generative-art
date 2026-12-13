import { describe, expect, it } from 'vitest'
import { createHeadNod } from './headNod'

const FRAME = 1 / 60
const BEAT_SECONDS = 60 / 105

const play = (accentAt: (frame: number) => number, seconds: number): number[] => {
  const nod = createHeadNod(1.5)
  return Array.from({ length: Math.round(seconds / FRAME) }, (_, frame) =>
    nod.step(accentAt(frame), FRAME)
  )
}

const everyBeat =
  (division: number, accent: number) =>
  (frame: number): number => {
    const time = frame * FRAME
    const interval = BEAT_SECONDS / division
    return time % interval < FRAME ? accent : 0
  }

const lastSeconds = (frames: number[], seconds: number): number[] =>
  frames.slice(-Math.round(seconds / FRAME))

describe('createHeadNod', () => {
  it('swings clearly both ways on a kick every beat', () => {
    // Arrange
    const kick = everyBeat(1, 1)

    // Act
    const frames = lastSeconds(play(kick, 8), 3)

    // Assert
    expect(Math.max(...frames)).toBeGreaterThan(0.75)
    expect(Math.min(...frames)).toBeLessThan(-0.5)
  })

  it('barely moves for a steady wash of quiet hi hats', () => {
    // Arrange
    const hats = everyBeat(4, 0.35)

    // Act
    const frames = lastSeconds(play(hats, 8), 3)

    // Assert
    expect(Math.max(...frames.map(Math.abs))).toBeLessThan(0.2)
  })

  it('never jerks: its speed changes no faster than a smooth full swing of its own', () => {
    // Arrange
    const kick = everyBeat(1, 1)
    // A full swing at two hertz changes speed by (2 pi 2)^2 per second squared, about 0.044 a frame.
    const smoothSwingLimit = 0.08

    // Act
    const frames = play(kick, 8)
    const speeds = frames.slice(1).map((value, index) => value - frames[index])
    const largestSpeedChange = Math.max(
      ...speeds.slice(1).map((speed, index) => Math.abs(speed - speeds[index]))
    )

    // Assert
    expect(largestSpeedChange).toBeLessThan(smoothSwingLimit)
  })

  it('rests at zero in silence', () => {
    // Arrange
    const silence = (): number => 0

    // Act
    const frames = play(silence, 2)

    // Assert
    expect(frames.every((value) => value === 0)).toBe(true)
  })
})
