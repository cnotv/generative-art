import { describe, expect, it } from 'vitest'
import { readCredit } from './modelCredit'

describe('readCredit', () => {
  it('reads the author, licence and source a model site writes', () => {
    const extras = {
      author: 'Egunoff (https://sketchfab.com/egunoff)',
      license: 'CC-BY-4.0 (http://creativecommons.org/licenses/by/4.0/)',
      source: 'https://sketchfab.com/3d-models/daren'
    }
    expect(readCredit({ asset: { extras } })).toEqual({
      author: 'Egunoff',
      licence: 'CC-BY-4.0',
      link: 'https://sketchfab.com/3d-models/daren'
    })
  })

  it('never links an address that is not a web one', () => {
    const meta = { author: 'someone', contactInformation: 'javascript:alert(1)' }
    expect(readCredit({ extensions: { VRM: { meta } } })?.link).toBeUndefined()
  })

  it('gives nothing for a file that names no author', () => {
    expect(readCredit({ asset: {} })).toBeUndefined()
  })
})
