import { describe, expect, it } from 'vitest'
import { drumPieceOfSound, readDrumHits } from './drumHits'

describe('drumPieceOfSound', () => {
  it.each([
    ['bd', 'kick'],
    ['garagekit_kick', 'kick'],
    ['linndrum_bd', 'kick'],
    ['sd', 'snare'],
    ['cp', 'snare'],
    ['rim', 'snare'],
    ['garagekit_hatclosed', 'hihat'],
    ['oh', 'hihat'],
    ['garagekit_tomhi', 'highTom'],
    ['mt', 'lowTom'],
    ['lt', 'floorTom'],
    ['cr', 'crash'],
    ['rolandtr909_rd', 'ride']
  ])('plays %s on the %s', (sound, piece) => {
    expect(drumPieceOfSound(sound)).toBe(piece)
  })

  it.each(['perc', 'gm_slap_bass_1', 'fuzzbass', 'sawtooth'])('leaves %s to the mix', (sound) => {
    expect(drumPieceOfSound(sound)).toBeNull()
  })
})

describe('readDrumHits', () => {
  const hap = (s: string, begin: number) => ({ value: { s }, whole: { begin, end: begin + 0.1 } })

  it('reports each piece struck since the last count once', () => {
    const { hits, countedUntil } = readDrumHits(
      [hap('bd', 1), hap('sd', 1), hap('cp', 1.01), hap('fuzzbass', 1)],
      0.99,
      1.02
    )
    expect(hits).toEqual([{ piece: 'kick' }, { piece: 'snare' }])
    expect(countedUntil).toBe(1.01)
  })

  it('skips hits already counted', () => {
    expect(readDrumHits([hap('bd', 1)], 1, 1.02).hits).toEqual([])
  })
})
