import type { HandSide } from '@webgamekit/rig'
import { DRUM_KIT } from './config'
import type { DrumPiece } from './types'

type StruckPiece = Exclude<DrumPiece, 'kick'>

/**
 * How far to the drummer's left a piece stands.
 * @param piece - The piece
 * @returns Its place along x, in character heights
 */
const across = (piece: StruckPiece): number => DRUM_KIT[piece].position[0]

/**
 * Which hand strikes each piece, never crossing the arms: two at once go to the hand on their
 * own side, and one goes to its usual hand unless that would reach past the other.
 * @param struck - The pieces struck in this frame
 * @param resting - Where each hand is now
 * @returns The hand for each piece, two at most
 */
export const assignHands = (
  struck: readonly StruckPiece[],
  resting: Readonly<Record<HandSide, StruckPiece>>
): { side: HandSide; piece: StruckPiece }[] => {
  const sorted = [...new Set(struck)].sort((first, second) => across(second) - across(first))
  if (sorted.length > 1) {
    return [
      { side: 'Left', piece: sorted[0] },
      { side: 'Right', piece: sorted[sorted.length - 1] }
    ]
  }
  return sorted.map((piece) => {
    const own = DRUM_KIT[piece].hand
    const crosses =
      own === 'Left' ? across(piece) < across(resting.Right) : across(piece) > across(resting.Left)
    const other: HandSide = own === 'Left' ? 'Right' : 'Left'
    return { side: crosses ? other : own, piece }
  })
}
