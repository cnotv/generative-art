import type { TransportState } from './types'

/** What the transport needs of Strudel's playback. */
type Player = {
  evaluateCode: (code: string) => Promise<{ success: boolean }>
  pausePlayback: () => void
  resumePlayback: () => Promise<void>
  stopPlayback: () => Promise<void>
}

type TransportOptions = {
  load: () => Promise<Player>
  /** The chosen song's code. */
  code: () => string | undefined
  onChange: (state: TransportState) => void
}

/** The player's buttons: what is playing, paused or stopped. */
export type Transport = {
  state: () => TransportState
  /** Starts the song from its beginning, or asks for it again while it loads. */
  start: () => Promise<void>
  /** The play button: pauses what plays, carries on what is paused, starts otherwise. */
  toggle: () => Promise<void>
  /** Silences the song and forgets where it was. */
  stop: () => Promise<void>
  /** A playing song gives way to the new one at once; a paused one is dropped. */
  changeSong: () => Promise<void>
}

/**
 * Builds the transport over Strudel's playback.
 * @param options - How to load Strudel, which code to play and who to tell of changes
 * @returns The transport
 */
export const createTransport = ({ load, code, onChange }: TransportOptions): Transport => {
  let state: TransportState = 'stopped'
  let player: Player | null = null
  /** Rises on every stop, so a song still loading from before it knows it is not wanted. */
  let stops = 0

  const become = (next: TransportState): void => {
    state = next
    onChange(next)
  }

  const start = async (): Promise<void> => {
    const song = code()
    if (song === undefined) return
    const asked = stops
    become('loading')
    player = await load()
    if (asked !== stops) return
    const { success } = await player.evaluateCode(song)
    if (asked !== stops) {
      await player.stopPlayback()
      return
    }
    become(success ? 'playing' : 'stopped')
  }

  const stop = async (): Promise<void> => {
    stops += 1
    become('stopped')
    await player?.stopPlayback()
  }

  const toggle = async (): Promise<void> => {
    if (state === 'playing') {
      player?.pausePlayback()
      become('paused')
    } else if (state === 'paused') {
      become('playing')
      await player?.resumePlayback()
    } else await start()
  }

  const changeSong = async (): Promise<void> => {
    if (state === 'paused') await stop()
    else if (state !== 'stopped') await start()
  }

  return { state: () => state, start, toggle, stop, changeSong }
}
