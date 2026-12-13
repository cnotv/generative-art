import { describe, expect, it, vi } from 'vitest'
import { createTransport } from './transport'

const setup = () => {
  const playback = {
    evaluateCode: vi.fn(async () => ({ success: true })),
    pausePlayback: vi.fn(),
    resumePlayback: vi.fn(async () => undefined),
    stopPlayback: vi.fn(async () => undefined)
  }
  const onChange = vi.fn()
  const transport = createTransport({ load: async () => playback, code: () => 'song', onChange })
  return { transport, playback, onChange }
}

describe('createTransport', () => {
  it('plays, pauses and carries on from where it paused', async () => {
    const { transport, playback } = setup()
    await transport.toggle()
    await transport.toggle()
    expect(transport.state()).toBe('paused')
    await transport.toggle()
    expect(transport.state()).toBe('playing')
    expect(playback.pausePlayback).toHaveBeenCalledOnce()
    expect(playback.resumePlayback).toHaveBeenCalledOnce()
    expect(playback.evaluateCode).toHaveBeenCalledOnce()
  })

  it('starts over after a stop', async () => {
    const { transport, playback } = setup()
    await transport.toggle()
    await transport.stop()
    await transport.toggle()
    expect(playback.stopPlayback).toHaveBeenCalledOnce()
    expect(playback.evaluateCode).toHaveBeenCalledTimes(2)
    expect(playback.resumePlayback).not.toHaveBeenCalled()
  })

  it('stays stopped when stopped while the song is still loading', async () => {
    const { transport, playback } = setup()
    const starting = transport.toggle()
    await transport.stop()
    await starting
    expect(transport.state()).toBe('stopped')
    expect(playback.evaluateCode).not.toHaveBeenCalled()
  })

  it.each([
    ['playing', 0, 'playing', 2],
    ['paused', 1, 'stopped', 1]
  ])('takes a new song while %s', async (_, extraToggles, state, evaluations) => {
    const { transport, playback } = setup()
    await transport.toggle()
    if (extraToggles) await transport.toggle()
    await transport.changeSong()
    expect(transport.state()).toBe(state)
    expect(playback.evaluateCode).toHaveBeenCalledTimes(evaluations)
  })
})
