import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { liftClearOfBody } from './instrumentClearance'
import { BASS_SPEC } from './config'

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

describe('liftClearOfBody', () => {
  it('leaves an instrument that is already in front of the body where it is', () => {
    expect(liftClearOfBody([at(0, 0, -0.2)], BASS_SPEC.dimensions)).toBe(0)
  })

  it.each([
    ['belly behind the body', at(0, 0.1, 0.03)],
    ['chest behind the neck', at(0.5, 0.02, 0.03)]
  ])('lifts it past a %s', (_, point) => {
    expect(liftClearOfBody([point], BASS_SPEC.dimensions)).toBeGreaterThan(0.05)
  })

  it.each([
    ['beside the neck', at(0.5, 0.12, 0.03)],
    ['past the headstock', at(1.3, 0, 0.03)],
    ['below the body', at(0, -0.4, 0.03)]
  ])('ignores what is %s', (_, point) => {
    expect(liftClearOfBody([point], BASS_SPEC.dimensions)).toBe(0)
  })
})
