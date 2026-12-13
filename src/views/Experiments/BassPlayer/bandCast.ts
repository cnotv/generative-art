import type { BandMember } from './types'

type BandCastOptions<Player> = {
  /** Builds a member wearing a character for the first time. */
  load: (member: BandMember, id: string) => Promise<Player>
  /** Told of a failed load, with the character the member still wears. */
  onError: (member: BandMember, stillWorn: string | undefined, error: unknown) => void
}

/** Every character each band member has worn, and which one stands on stage. */
export type BandCast<Player> = {
  /** Gives a member a player that is already built, worn at once. */
  add: (member: BandMember, id: string, player: Player) => void
  /** Dresses a member as a character, loading it the first time. */
  wear: (member: BandMember, id: string) => Promise<void>
  /** The member's player on stage. */
  shown: (member: BandMember) => Player | undefined
  /** Every player the member has, on stage or not. */
  all: (member: BandMember) => Player[]
}

/**
 * Keeps who wears what. Loads run one after another, as the loader shares its picked textures.
 * @param options - How to build a player, and what to do when that fails
 * @returns The cast
 */
export const createBandCast = <Player>({
  load,
  onError
}: BandCastOptions<Player>): BandCast<Player> => {
  const players = new Map<BandMember, Map<string, Player>>()
  const wanted = new Map<BandMember, string>()
  const worn = new Map<BandMember, string>()
  let queue = Promise.resolve()

  const playersOf = (member: BandMember): Map<string, Player> => {
    const own = players.get(member) ?? new Map<string, Player>()
    players.set(member, own)
    return own
  }

  /**
   * The latest choice goes on stage as soon as it is built.
   * @param member - Who to dress
   */
  const dress = (member: BandMember): void => {
    const id = wanted.get(member)
    if (id !== undefined && playersOf(member).has(id)) worn.set(member, id)
  }

  const add = (member: BandMember, id: string, player: Player): void => {
    playersOf(member).set(id, player)
    wanted.set(member, id)
    dress(member)
  }

  const wear = (member: BandMember, id: string): Promise<void> => {
    wanted.set(member, id)
    if (playersOf(member).has(id)) dress(member)
    else {
      queue = queue.then(async () => {
        try {
          if (!playersOf(member).has(id)) playersOf(member).set(id, await load(member, id))
          dress(member)
        } catch (error) {
          onError(member, worn.get(member), error)
        }
      })
    }
    return queue
  }

  const shown = (member: BandMember): Player | undefined =>
    playersOf(member).get(worn.get(member) ?? '')

  const all = (member: BandMember): Player[] => [...playersOf(member).values()]

  return { add, wear, shown, all }
}
