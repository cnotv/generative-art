import { describe, expect, it } from 'vitest'
import { choosePluckSlot, fretPressLift } from './plucking'

describe('choosePluckSlot', () => {
  it.each([
    ['a slow note plays the index again', 0, 0.6, 0],
    ['a slow note after the middle goes back to the index', 1, 0.6, 0],
    ['a fast note after the index alternates to the middle', 0, 0.12, 1],
    ['a fast note after the middle alternates back to the index', 1, 0.12, 0]
  ])('%s', (_label, previousSlot, secondsSincePrevious, expected) => {
    // Arrange, Act
    const slot = choosePluckSlot(previousSlot, secondsSincePrevious)

    // Assert
    expect(slot).toBe(expected)
  })
})

describe('fretPressLift', () => {
  it.each([
    ['lifted as the note starts', 0, 1],
    ['pressed down through the middle of the note', 0.5, 0],
    ['lifting again as the note ends', 1, 1]
  ])('is %s', (_label, progress, expected) => {
    // Arrange, Act
    const lift = fretPressLift(progress)

    // Assert
    expect(lift).toBeCloseTo(expected)
  })

  it('comes down smoothly, never jumping', () => {
    // Arrange
    const progresses = Array.from({ length: 101 }, (_, index) => index / 100)

    // Act
    const lifts = progresses.map(fretPressLift)
    const largestStep = Math.max(
      ...lifts.slice(1).map((lift, index) => Math.abs(lift - lifts[index]))
    )

    // Assert
    expect(largestStep).toBeLessThan(0.2)
  })
})
