import { describe, it, expect } from 'vitest'
import {
  estimateBytes,
  fitFrameSize,
  outputFilename,
  parseClock,
  remainingSeconds,
  resolveTrim
} from './shrinkPlan'

describe('parseClock', () => {
  it.each([
    ['90', 90],
    ['1:30', 90],
    [' 1:02:05 ', 3725],
    ['0:01.5', 1.5]
  ])('reads %s as %d seconds', (text, expected) => {
    const result = parseClock(text)

    expect(result).toBe(expected)
  })

  it.each(['', 'abc', '1:', '1:2:3:4', '-5'])('rejects "%s"', (text) => {
    const result = parseClock(text)

    expect(result).toBeUndefined()
  })
})

describe('resolveTrim', () => {
  const durationSeconds = 75.8

  it.each([
    ['0:00', '1:15', { startSeconds: 0, endSeconds: 75.8 }, 'an untouched end keeps the last part'],
    ['0:10', '0:20', { startSeconds: 10, endSeconds: 20 }, 'a plain range'],
    ['0:10', '9:00', { startSeconds: 10, endSeconds: 75.8 }, 'an end past the video is clamped']
  ])('turns %s to %s into a range: %#', (start, end, expected) => {
    const result = resolveTrim(start, end, durationSeconds)

    expect(result).toEqual(expected)
  })

  it.each([
    ['0:20', '0:10'],
    ['0:10', '0:10'],
    ['2:00', '3:00'],
    ['later', '0:10']
  ])('rejects %s to %s', (start, end) => {
    const result = resolveTrim(start, end, durationSeconds)

    expect(result).toBeUndefined()
  })
})

describe('fitFrameSize', () => {
  it.each([
    ['landscape 4K', 3840, 2160, 720, { width: 1280, height: 720 }],
    ['portrait 1080p', 1080, 1920, 720, { width: 720, height: 1280 }],
    ['smaller than the target', 640, 360, 720, { width: 640, height: 360 }],
    ['odd dimensions, which encoders refuse', 853, 481, 720, { width: 854, height: 482 }]
  ])('fits %s', (_label, width, height, shortSide, expected) => {
    const result = fitFrameSize(width, height, shortSide)

    expect(result).toEqual(expected)
  })
})

describe('estimateBytes', () => {
  const trim = { startSeconds: 0, endSeconds: 1200 }

  it.each([
    ['video with sound', '720', true, 244_200_000],
    ['silent video', '720', false, 225_000_000],
    ['audio only', 'audio', true, 9_600_000]
  ] as const)('sizes twenty minutes of %s', (_label, mode, hasSound, expected) => {
    const result = estimateBytes({ mode, videoBitsPerSecond: 1_500_000, trim }, hasSound)

    expect(result).toBe(expected)
  })
})

describe('outputFilename', () => {
  it.each([
    ['interview.final.mov', '720', 'interview.final-720p.mp4'],
    ['interview', '1080', 'interview-1080p.mp4'],
    ['interview.mkv', 'audio', 'interview-audio.m4a']
  ] as const)('names %s saved as %s', (name, mode, expected) => {
    const result = outputFilename(name, mode)

    expect(result).toBe(expected)
  })
})

describe('remainingSeconds', () => {
  it.each([
    [0.5, 30, 30],
    [0.25, 10, 30],
    [0.01, 5, undefined]
  ])('at progress %d after %d seconds', (progress, elapsed, expected) => {
    const result = remainingSeconds(progress, elapsed)

    expect(result).toBe(expected)
  })
})
