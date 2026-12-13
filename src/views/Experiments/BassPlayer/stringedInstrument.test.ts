import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { buildStringedInstrument } from './stringedInstrument'
import { BASS_SPEC } from './config'

const { nutX, bridgeX } = BASS_SPEC.dimensions
const STRING_INDICES = [0, 1, 2, 3]

/** Both ends of a string piece, read off the placed cylinder. */
const endsOf = (mesh: THREE.Object3D): THREE.Vector3[] => {
  const { height } = (mesh as THREE.Mesh<THREE.CylinderGeometry>).geometry.parameters
  mesh.updateMatrix()
  return [-height / 2, height / 2].map((y) => new THREE.Vector3(0, y, 0).applyMatrix4(mesh.matrix))
}

const piecesOfString = (stringIndex: number): THREE.Vector3[][] => {
  const { group } = buildStringedInstrument(BASS_SPEC)
  return group.children
    .filter((child) => child.name.startsWith(`string-${stringIndex}-`))
    .map((child) => endsOf(child))
}

describe('buildStringedInstrument strings', () => {
  it.each(STRING_INDICES)('runs string %i on past the nut to its own tuner', (stringIndex) => {
    const ends = piecesOfString(stringIndex).flat()

    expect(
      ends.some(
        (end) =>
          Math.abs(end.x - (nutX + BASS_SPEC.tunerX[stringIndex])) < 1e-4 &&
          Math.abs(end.y - BASS_SPEC.tunerY) < 1e-4
      )
    ).toBe(true)
  })

  it.each(STRING_INDICES)('anchors string %i behind its bridge saddle', (stringIndex) => {
    const ends = piecesOfString(stringIndex).flat()

    expect(Math.min(...ends.map((end) => end.x))).toBeLessThan(bridgeX - 0.01)
  })

  it.each(STRING_INDICES)('joins the pieces of string %i with no gap', (stringIndex) => {
    const ends = piecesOfString(stringIndex).flat()
    const unmatched = ends.filter(
      (end) => !ends.some((other) => other !== end && other.distanceTo(end) < 1e-4)
    )

    // Only the two outer tips, at the tuner and at the bridge, are free.
    expect(unmatched).toHaveLength(2)
  })
})

describe('neck joint', () => {
  it('has no gap to see through between the body and the neck', () => {
    const { group } = buildStringedInstrument(BASS_SPEC)
    group.updateMatrixWorld(true)
    const front = new THREE.Vector3(0, 0, -1)

    const open = Array.from({ length: 30 }, (_, index) => 0.09 + index * 0.002).filter((x) => {
      const raycaster = new THREE.Raycaster(new THREE.Vector3(x, 0, 1), front)
      return raycaster.intersectObject(group, true).length === 0
    })

    expect(open).toEqual([])
  })
})
