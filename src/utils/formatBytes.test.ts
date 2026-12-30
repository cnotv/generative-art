import { describe, it, expect } from 'vitest'
import { formatBytes } from './formatBytes'

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1536, '1.5 KB'],
    [5 * 1024 ** 2, '5.00 MB'],
    [3 * 1024 ** 3, '3.00 GB']
  ])('writes %d bytes as %s', (bytes, expected) => {
    const result = formatBytes(bytes)

    expect(result).toBe(expected)
  })
})
