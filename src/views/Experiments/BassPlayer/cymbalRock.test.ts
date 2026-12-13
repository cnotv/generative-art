import { describe, expect, it } from 'vitest'
import { cymbalRock } from './cymbalRock'

describe('cymbalRock', () => {
  it('is level before and at the moment of a hit', () => {
    expect(cymbalRock(Number.POSITIVE_INFINITY)).toBe(0)
    expect(cymbalRock(0)).toBeCloseTo(0)
  })

  it('tips after a hit and dies down', () => {
    expect(cymbalRock(0.07)).toBeGreaterThan(0.1)
    expect(Math.abs(cymbalRock(2))).toBeLessThan(0.01)
  })
})
