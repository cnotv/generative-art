import * as THREE from 'three'
import { disposeObject } from '@webgamekit/threejs'
import { BASS_COLORS, BASS_DIMENSIONS, FRET_PRESS_POSITION, THUMB_BEHIND_NECK } from './config'
import { fretDistanceFromNut } from './fretboard'
import type { BassModel, FretPosition } from './types'

const BODY_OUTLINE_POINTS = 48
/** The body narrows toward the neck, the way a bass's lower bout outweighs its upper one. */
const BODY_WAIST_NARROWING = 0.3
const STRING_COUNT = 4
const STRING_SEGMENTS = 6
const PEG_SEGMENTS = 8
const PEG_RADIUS_TO_WIDTH = 0.12
const PEG_SPREAD_TO_STRINGS = 1.6
const PICKUP_WIDTH_TO_NECK = 1.4
const BRIDGE_WIDTH_TO_NECK = 1.2

const {
  bodyLength,
  bodyWidth,
  bodyThickness,
  neckStart,
  nutX,
  bridgeX,
  neckWidth,
  neckThickness,
  fretboardThickness,
  headstockLength,
  headstockWidth,
  stringSpacing,
  stringRadius,
  stringHeight,
  fretCount,
  fretWidth,
  pickupX,
  pickupLength
} = BASS_DIMENSIONS

const scaleLength = nutX - bridgeX
const frontZ = bodyThickness / 2
const fretboardTopZ = frontZ + fretboardThickness
const stringZ = fretboardTopZ + stringHeight

const stringY = (stringIndex: number): number =>
  ((STRING_COUNT - 1) / 2 - stringIndex) * stringSpacing

const fretX = (fret: number): number => nutX - fretDistanceFromNut(fret, scaleLength)

const lambert = (color: number): THREE.MeshLambertMaterial =>
  new THREE.MeshLambertMaterial({ color })

const boxAt = (
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material
): THREE.Mesh => {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material)
  mesh.position.set(...position)
  mesh.castShadow = true
  return mesh
}

const buildBody = (): THREE.Mesh => {
  const halfLength = bodyLength / 2
  const halfWidth = bodyWidth / 2
  const outline = Array.from({ length: BODY_OUTLINE_POINTS }, (_, index) => {
    const angle = (index / BODY_OUTLINE_POINTS) * Math.PI * 2
    const x = Math.cos(angle) * halfLength
    const towardNeck = (x / halfLength + 1) / 2
    return new THREE.Vector2(
      x,
      Math.sin(angle) * halfWidth * (1 - BODY_WAIST_NARROWING * towardNeck)
    )
  })
  const geometry = new THREE.ExtrudeGeometry(new THREE.Shape(outline), {
    depth: bodyThickness,
    bevelEnabled: false
  })
  geometry.translate(0, 0, -bodyThickness / 2)
  const body = new THREE.Mesh(geometry, lambert(BASS_COLORS.body))
  body.castShadow = true
  return body
}

const buildFrets = (): THREE.InstancedMesh => {
  const frets = new THREE.InstancedMesh(
    new THREE.BoxGeometry(fretWidth, neckWidth, fretWidth),
    lambert(BASS_COLORS.fret),
    fretCount
  )
  const placement = new THREE.Matrix4()
  Array.from({ length: fretCount }, (_, index) => index + 1).forEach((fret, index) => {
    frets.setMatrixAt(index, placement.makeTranslation(fretX(fret), 0, fretboardTopZ))
  })
  return frets
}

const buildStrings = (): THREE.Mesh[] =>
  Array.from({ length: STRING_COUNT }, (_, stringIndex) => {
    const geometry = new THREE.CylinderGeometry(
      stringRadius,
      stringRadius,
      scaleLength,
      STRING_SEGMENTS
    )
    geometry.rotateZ(Math.PI / 2)
    const string = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color: BASS_COLORS.string })
    )
    string.position.set((nutX + bridgeX) / 2, stringY(stringIndex), stringZ)
    return string
  })

const buildPegs = (material: THREE.Material): THREE.Mesh[] =>
  Array.from({ length: STRING_COUNT }, (_, stringIndex) => {
    const radius = headstockWidth * PEG_RADIUS_TO_WIDTH
    const peg = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, neckThickness, PEG_SEGMENTS),
      material
    )
    peg.rotateX(Math.PI / 2)
    peg.position.set(
      nutX + ((stringIndex + 1) / (STRING_COUNT + 1)) * headstockLength,
      stringY(stringIndex) * PEG_SPREAD_TO_STRINGS,
      frontZ
    )
    return peg
  })

/**
 * Builds a four string bass from primitives: an extruded body, neck, fretboard with frets at
 * their equal tempered places, headstock, pegs, pickup, bridge and strings. It is one unit
 * long from the body's centre to the headstock tip, so the caller sizes it to the player.
 * @returns The bass, and the points on it a fretting and a plucking hand reach for
 */
export const buildBassModel = (): BassModel => {
  const group = new THREE.Group()
  group.name = 'bass'
  const hardware = lambert(BASS_COLORS.hardware)
  const neckLength = nutX - neckStart

  const strings = buildStrings()
  group.add(
    buildBody(),
    boxAt(
      [neckLength, neckWidth, neckThickness],
      [neckStart + neckLength / 2, 0, frontZ - neckThickness / 2],
      lambert(BASS_COLORS.neck)
    ),
    boxAt(
      [neckLength, neckWidth, fretboardThickness],
      [neckStart + neckLength / 2, 0, frontZ + fretboardThickness / 2],
      lambert(BASS_COLORS.fretboard)
    ),
    boxAt(
      [headstockLength, headstockWidth, neckThickness],
      [nutX + headstockLength / 2, 0, frontZ - neckThickness / 2],
      lambert(BASS_COLORS.neck)
    ),
    boxAt(
      [pickupLength, neckWidth * PICKUP_WIDTH_TO_NECK, stringHeight],
      [pickupX, 0, frontZ],
      hardware
    ),
    boxAt(
      [pickupLength, neckWidth * BRIDGE_WIDTH_TO_NECK, stringHeight],
      [bridgeX, 0, frontZ],
      hardware
    ),
    buildFrets(),
    ...buildPegs(hardware),
    ...strings
  )

  const fretPoint = (position: FretPosition, target: THREE.Vector3): THREE.Vector3 => {
    const fret = Math.max(1, position.fret)
    return target.set(
      THREE.MathUtils.lerp(fretX(fret - 1), fretX(fret), FRET_PRESS_POSITION),
      stringY(position.stringIndex),
      stringZ
    )
  }
  const pluckPoint = (stringIndex: number, target: THREE.Vector3): THREE.Vector3 =>
    target.set(pickupX + pickupLength, stringY(stringIndex), stringZ)

  const thumbPoint = (fret: number, target: THREE.Vector3): THREE.Vector3 => {
    const clampedFret = Math.max(1, fret)
    return target.set(
      (fretX(clampedFret - 1) + fretX(clampedFret)) / 2,
      0,
      frontZ - neckThickness - THUMB_BEHIND_NECK
    )
  }

  return { group, strings, fretPoint, pluckPoint, thumbPoint, dispose: () => disposeObject(group) }
}
