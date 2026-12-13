import { describe, expect, it } from 'vitest'
import { assignHands } from './drumHands'
import { DRUM_KIT } from './config'
import type { DrumPiece } from './types'

type StruckPiece = Exclude<DrumPiece, 'kick'>
const pieces = Object.keys(DRUM_KIT) as StruckPiece[]
const xOf = (piece: StruckPiece): number => DRUM_KIT[piece].position[0]
const resting = { Left: 'hihat', Right: 'snare' } as const

describe('assignHands', () => {
  it('gives a lone hit to its own hand', () => {
    expect(assignHands(['crash'], resting)).toEqual([{ piece: 'crash', side: 'Left' }])
  })

  it('never leaves the arms crossed, whatever is struck after whatever', () => {
    const combos = pieces.flatMap((first) =>
      pieces.flatMap((second) => pieces.map((third) => [[first, second], [third]]))
    )
    combos.forEach((frames) => {
      frames.reduce<Record<'Left' | 'Right', StruckPiece>>((arms, struck) => {
        const next = assignHands(struck, arms).reduce(
          (held, { side, piece }) => ({ ...held, [side]: piece }),
          arms
        )
        expect(xOf(next.Left)).toBeGreaterThanOrEqual(xOf(next.Right))
        return next
      }, resting)
    })
  })
})
