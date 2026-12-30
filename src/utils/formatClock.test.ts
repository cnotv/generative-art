import { describe, it, expect } from 'vitest'
import { formatClock } from './formatClock'

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [9.9, '0:09'],
    [75, '1:15'],
    [1200, '20:00'],
    [3725, '1:02:05'],
    [-3, '0:00'],
    [Number.NaN, '0:00'],
    [Number.POSITIVE_INFINITY, '0:00']
  ])('writes %d seconds as %s', (seconds, expected) => {
    const result = formatClock(seconds)

    expect(result).toBe(expected)
  })
})
