import { DRUM_SOUND_PATTERNS } from './config'
import { latestStart, readStartedHaps, soundOfHap } from './fretboard'
import type { DrumHits, DrumPiece } from './types'

/**
 * The kit piece a drum sound is played on.
 * @param sound - The sound's name, kit prefix and all
 * @returns The piece, or null when the sound is not a drum the kit has
 */
export const drumPieceOfSound = (sound: string): DrumPiece | null =>
  DRUM_SOUND_PATTERNS.find(({ pattern }) => pattern.test(sound))?.piece ?? null

/**
 * The kit pieces struck since the last start counted, each once however many sounds landed on it.
 * @param haps - The haps the Strudel drawer reports as active, from every instrument
 * @param countedUntil - The latest start already counted, in cycles
 * @param cycle - The playback position now, in cycles
 * @returns The pieces struck, and the latest start now counted
 */
export const readDrumHits = (
  haps: readonly unknown[],
  countedUntil: number,
  cycle: number
): DrumHits => {
  const started = readStartedHaps(haps, countedUntil, cycle)
  const pieces = new Set(
    started.flatMap((hap) => {
      const piece = drumPieceOfSound(soundOfHap(hap))
      return piece ? [piece] : []
    })
  )
  return {
    hits: [...pieces].map((piece) => ({ piece })),
    countedUntil: latestStart(started, countedUntil)
  }
}
