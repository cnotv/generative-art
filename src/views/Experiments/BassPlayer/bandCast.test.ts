import { describe, expect, it, vi } from 'vitest'
import { createBandCast } from './bandCast'

const setup = (load = vi.fn(async (_member: string, id: string) => `${id} player`)) => {
  const onError = vi.fn()
  const cast = createBandCast<string>({ load, onError })
  cast.add('bass', 'built-in', 'built-in player')
  return { cast, load, onError }
}

describe('createBandCast', () => {
  it('keeps the player before on stage until the chosen one has loaded', async () => {
    const { cast } = setup()
    const worn = cast.wear('bass', 'rocker')
    expect(cast.shown('bass')).toBe('built-in player')
    await worn
    expect(cast.shown('bass')).toBe('rocker player')
  })

  it('loads a character once for each member who wears it', async () => {
    const { cast, load } = setup()
    await Promise.all([
      cast.wear('bass', 'peter'),
      cast.wear('bass', 'peter'),
      cast.wear('drums', 'peter')
    ])
    expect(load.mock.calls).toEqual([
      ['bass', 'peter'],
      ['drums', 'peter']
    ])
  })

  it('shows the latest choice, not the last to load', async () => {
    const { cast } = setup()
    await Promise.all([cast.wear('bass', 'daren'), cast.wear('bass', 'built-in')])
    expect(cast.shown('bass')).toBe('built-in player')
  })

  it('reports a failed load with what is still on stage', async () => {
    const { cast, onError } = setup(
      vi.fn(async (): Promise<string> => {
        throw new Error('no bones')
      })
    )
    await cast.wear('bass', 'broken')
    expect(cast.shown('bass')).toBe('built-in player')
    expect(onError).toHaveBeenCalledWith('bass', 'built-in', new Error('no bones'))
  })
})
