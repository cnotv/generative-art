import * as THREE from 'three'
import { disposeObject } from '@webgamekit/threejs'
import {
  BASS_BODY_OUTLINE,
  BASS_CHROME,
  BASS_COLORS,
  BASS_CONTROL_PLATE,
  BASS_DIMENSIONS,
  BASS_FINISH,
  BASS_HEADSTOCK_OUTLINE,
  BASS_INLAY_FRETS,
  BASS_KNOB_COUNT,
  BASS_WOOD_FINISH,
  BASS_TUNER_X,
  BASS_TUNER_Y,
  FRET_PRESS_POSITION,
  THUMB_BEHIND_NECK
} from './config'
import { fretDistanceFromNut } from './fretboard'
import type { BassModel, FretPosition, NeckPoint } from './types'

const OUTLINE_SMOOTH_POINTS = 120
const BEVEL_SEGMENTS = 3
const STRING_COUNT = 4
const STRING_SEGMENTS = 6
const ROUND_SEGMENTS = 16
const PICKUP_WIDTH_TO_NECK = 1.3
const BRIDGE_WIDTH_TO_NECK = 1.25
const BRIDGE_LENGTH = 0.05
const SADDLE_LENGTH = 0.007
const SADDLE_WIDTH_TO_SPACING = 0.7
/** How far behind its saddle each string is anchored, and how high above the body. */
const ANCHOR_DISTANCE = 0.034
const ANCHOR_HEIGHT = 0.007
/** Where on a tuner post the string winds, as a share of the post's height. */
const WINDING_HEIGHT_TO_POST = 0.8
const NUT_LENGTH = 0.006
/** A real bass's string spacing as a share of its scale length, the unit hands were measured in. */
const REAL_STRING_PITCH = 0.022
const PLATE_THICKNESS = 0.003
const KNOB_RADIUS_TO_PLATE = 0.32
const KNOB_HEIGHT = 0.012
const DOUBLE_INLAY_FRET = 12
const DOUBLE_INLAY_SPREAD = 1.6
const TUNER_POST_HEIGHT = 0.012
const TUNER_KEY_THICKNESS = 0.004
/** Lifts the inlays off the board so they never z-fight with it. */
const INLAY_LIFT = 0.0002
const KNOB_TAPER = 1.1
const PICKUP_HEIGHT_TO_STRING = 0.8
const HEADSTOCK_THICKNESS_TO_NECK = 0.6

const {
  bodyThickness,
  bodyBevel,
  neckStart,
  nutX,
  bridgeX,
  neckWidth,
  neckThickness,
  fretboardThickness,
  stringSpacing,
  stringRadius,
  stringHeight,
  fretCount,
  fretWidth,
  neckPickupX,
  bridgePickupX,
  pickupLength,
  pluckX,
  inlayRadius,
  tunerRadius,
  tunerKeyLength
} = BASS_DIMENSIONS

const scaleLength = nutX - bridgeX
const frontZ = bodyThickness / 2
const fretboardTopZ = frontZ + fretboardThickness
const stringZ = fretboardTopZ + stringHeight
const anchorZ = frontZ + ANCHOR_HEIGHT
const Y_AXIS = new THREE.Vector3(0, 1, 0)

const stringY = (stringIndex: number): number =>
  ((STRING_COUNT - 1) / 2 - stringIndex) * stringSpacing

const fretX = (fret: number): number => nutX - fretDistanceFromNut(fret, scaleLength)

const lacquer = (color: number, finish: typeof BASS_FINISH): THREE.MeshPhysicalMaterial =>
  new THREE.MeshPhysicalMaterial({ color, ...finish })

const matte = (color: number): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.6 })

const shadowed = <T extends THREE.Mesh>(mesh: T): T => {
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

const boxAt = (
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material
): THREE.Mesh => {
  const mesh = shadowed(new THREE.Mesh(new THREE.BoxGeometry(...size), material))
  mesh.position.set(...position)
  return mesh
}

/**
 * A flat, rounded edged slab cut from a smoothed outline, its back face at `backZ`.
 * @param outline - Points round the shape, in the bass's unit
 * @param thickness - The slab's depth, bevel included
 * @param backZ - Where its back face sits
 * @param material - Its finish
 * @returns The slab
 */
const slabFromOutline = (
  outline: [number, number][],
  thickness: number,
  backZ: number,
  material: THREE.Material
): THREE.Mesh => {
  const curve = new THREE.CatmullRomCurve3(
    outline.map(([x, y]) => new THREE.Vector3(x, y, 0)),
    true,
    'centripetal'
  )
  const shape = new THREE.Shape(
    curve.getPoints(OUTLINE_SMOOTH_POINTS).map(({ x, y }) => new THREE.Vector2(x, y))
  )
  const bevel = Math.min(bodyBevel, thickness / 3)
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: BEVEL_SEGMENTS
  })
  geometry.translate(0, 0, backZ + bevel)
  return shadowed(new THREE.Mesh(geometry, material))
}

const buildFrets = (material: THREE.Material): THREE.InstancedMesh => {
  const frets = new THREE.InstancedMesh(
    new THREE.BoxGeometry(fretWidth, neckWidth, fretWidth),
    material,
    fretCount
  )
  const placement = new THREE.Matrix4()
  Array.from({ length: fretCount }, (_, index) => index + 1).forEach((fret, index) => {
    frets.setMatrixAt(index, placement.makeTranslation(fretX(fret), 0, fretboardTopZ))
  })
  frets.castShadow = true
  return frets
}

const buildInlays = (): THREE.InstancedMesh => {
  const dots = BASS_INLAY_FRETS.flatMap((fret) => {
    const x = (fretX(fret - 1) + fretX(fret)) / 2
    return fret === DOUBLE_INLAY_FRET
      ? [
          [x, stringSpacing * DOUBLE_INLAY_SPREAD],
          [x, -stringSpacing * DOUBLE_INLAY_SPREAD]
        ]
      : [[x, 0]]
  })
  const geometry = new THREE.CircleGeometry(inlayRadius, ROUND_SEGMENTS)
  const inlays = new THREE.InstancedMesh(geometry, matte(BASS_COLORS.inlay), dots.length)
  const placement = new THREE.Matrix4()
  dots.forEach(([x, y], index) => {
    inlays.setMatrixAt(index, placement.makeTranslation(x, y, fretboardTopZ + INLAY_LIFT))
  })
  return inlays
}

/**
 * A straight piece of string between two points, in the bass's unit.
 * @param from - One end
 * @param to - The other end
 * @param material - The string's material, shared by all its pieces
 * @param name - What the piece is called in the scene
 * @returns The piece
 */
const stringPiece = (
  from: THREE.Vector3,
  to: THREE.Vector3,
  material: THREE.Material,
  name: string
): THREE.Mesh => {
  const span = to.clone().sub(from)
  const piece = new THREE.Mesh(
    new THREE.CylinderGeometry(stringRadius, stringRadius, span.length(), STRING_SEGMENTS),
    material
  )
  piece.position.copy(from).addScaledVector(span, 0.5)
  piece.quaternion.setFromUnitVectors(Y_AXIS, span.normalize())
  piece.name = name
  return piece
}

/**
 * Each string from its anchor on the bridge plate, up over its saddle, along the neck, over the
 * nut and down to its tuner post, the lowest string to the tuner nearest the nut. The three
 * pieces of a string share one material, so lighting the string lights all of it.
 * @returns The sounding length of every string, and the pieces beyond the saddle and the nut
 */
const buildStrings = (): { sounding: THREE.Mesh[]; ends: THREE.Mesh[] } => {
  const strings = Array.from({ length: STRING_COUNT }, (_, stringIndex) => {
    const material = new THREE.MeshBasicMaterial({ color: BASS_COLORS.string })
    const saddle = new THREE.Vector3(bridgeX, stringY(stringIndex), stringZ)
    const nut = new THREE.Vector3(nutX, stringY(stringIndex), stringZ)
    const anchor = new THREE.Vector3(bridgeX - ANCHOR_DISTANCE, stringY(stringIndex), anchorZ)
    const post = new THREE.Vector3(
      nutX + BASS_TUNER_X[stringIndex],
      BASS_TUNER_Y,
      frontZ + TUNER_POST_HEIGHT * WINDING_HEIGHT_TO_POST
    )
    return {
      sounding: stringPiece(saddle, nut, material, `string-${stringIndex}-sounding`),
      ends: [
        stringPiece(anchor, saddle, material, `string-${stringIndex}-bridge`),
        stringPiece(nut, post, material, `string-${stringIndex}-head`)
      ]
    }
  })
  return {
    sounding: strings.map((string) => string.sounding),
    ends: strings.flatMap((string) => string.ends)
  }
}

/**
 * A chrome bridge: a plate screwed to the body, a saddle under each string at the end of the
 * scale, and the raised tail the strings are anchored through.
 * @param chrome - The bridge's finish
 * @returns The plate, the saddles and the tail
 */
const buildBridge = (chrome: THREE.Material): THREE.Mesh[] => {
  const width = neckWidth * BRIDGE_WIDTH_TO_NECK
  const saddleHeight = stringZ - stringRadius - frontZ - PLATE_THICKNESS
  return [
    boxAt(
      [BRIDGE_LENGTH, width, PLATE_THICKNESS],
      [bridgeX - BRIDGE_LENGTH / 2 + SADDLE_LENGTH, 0, frontZ + PLATE_THICKNESS / 2],
      chrome
    ),
    ...Array.from({ length: STRING_COUNT }, (_, stringIndex) =>
      boxAt(
        [SADDLE_LENGTH, stringSpacing * SADDLE_WIDTH_TO_SPACING, saddleHeight],
        [bridgeX, stringY(stringIndex), frontZ + PLATE_THICKNESS + saddleHeight / 2],
        chrome
      )
    ),
    boxAt(
      [SADDLE_LENGTH, width, anchorZ - frontZ + stringRadius],
      [bridgeX - ANCHOR_DISTANCE, 0, (anchorZ + stringRadius + frontZ) / 2],
      chrome
    )
  ]
}

const placeInstances = (
  mesh: THREE.InstancedMesh,
  placements: { position: THREE.Vector3; scale?: THREE.Vector3 }[],
  rotation: THREE.Quaternion
): THREE.InstancedMesh => {
  const matrix = new THREE.Matrix4()
  const unitScale = new THREE.Vector3(1, 1, 1)
  placements.forEach(({ position, scale }, index) =>
    mesh.setMatrixAt(index, matrix.compose(position, rotation, scale ?? unitScale))
  )
  mesh.castShadow = true
  return mesh
}

const FACING_FRONT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(1, 0, 0),
  Math.PI / 2
)

/**
 * Four tuners in a row on the bass side of the headstock: a post on the face, a key off the edge.
 * @param chrome - The tuners' finish
 * @returns The posts and the keys
 */
const buildTuners = (chrome: THREE.Material): THREE.InstancedMesh[] => {
  const postRadius = tunerRadius / 2
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(postRadius, postRadius, TUNER_POST_HEIGHT, ROUND_SEGMENTS),
    chrome,
    BASS_TUNER_X.length
  )
  const keys = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(tunerRadius, tunerRadius, TUNER_KEY_THICKNESS, ROUND_SEGMENTS),
    chrome,
    BASS_TUNER_X.length
  )
  const keyStretch = new THREE.Vector3(1, 1, tunerKeyLength / (tunerRadius * 2))
  return [
    placeInstances(
      posts,
      BASS_TUNER_X.map((tunerX) => ({
        position: new THREE.Vector3(nutX + tunerX, BASS_TUNER_Y, frontZ + TUNER_POST_HEIGHT / 2)
      })),
      FACING_FRONT
    ),
    placeInstances(
      keys,
      BASS_TUNER_X.map((tunerX) => ({
        position: new THREE.Vector3(
          nutX + tunerX,
          BASS_TUNER_Y + tunerKeyLength,
          frontZ - neckThickness / 2
        ),
        scale: keyStretch
      })),
      FACING_FRONT
    )
  ]
}

/**
 * The chrome plate on the treble side with its volume, volume and tone knobs.
 * @param chrome - The plate's finish
 * @returns The plate, placed on the body
 */
const buildControlPlate = (chrome: THREE.Material): THREE.Group => {
  const { x, y, length, width, turn } = BASS_CONTROL_PLATE
  const plate = new THREE.Group()
  plate.position.set(x, y, frontZ)
  plate.rotation.z = turn
  const knobRadius = width * KNOB_RADIUS_TO_PLATE
  const knobs = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(knobRadius, knobRadius * KNOB_TAPER, KNOB_HEIGHT, ROUND_SEGMENTS),
    chrome,
    BASS_KNOB_COUNT
  )
  plate.add(
    boxAt([length, width, PLATE_THICKNESS], [0, 0, PLATE_THICKNESS / 2], chrome),
    placeInstances(
      knobs,
      Array.from({ length: BASS_KNOB_COUNT }, (_, index) => ({
        position: new THREE.Vector3(
          ((index + 1) / (BASS_KNOB_COUNT + 1) - 1 / 2) * length,
          0,
          PLATE_THICKNESS + KNOB_HEIGHT / 2
        )
      })),
      FACING_FRONT
    )
  )
  return plate
}

/**
 * Builds a four string offset waist jazz bass from primitives: a clearcoated body with rounded
 * edges, a maple neck and its fretboard with dot inlays and frets at their equal tempered places,
 * a flared headstock with four tuners in a row, two single coil pickups, a chrome bridge and
 * control plate, and the strings strung from the bridge to the tuners. It is one unit long from the body's centre to the headstock
 * tip, so the caller sizes it to the player.
 * @returns The bass, and the points on it a fretting and a plucking hand reach for
 */
export const buildBassModel = (): BassModel => {
  const group = new THREE.Group()
  group.name = 'bass'
  const chrome = new THREE.MeshStandardMaterial({ color: BASS_COLORS.chrome, ...BASS_CHROME })
  const neckFinish = lacquer(BASS_COLORS.neck, BASS_WOOD_FINISH)
  const pickupMaterial = matte(BASS_COLORS.pickup)
  const neckLength = nutX - neckStart
  const pickup = (x: number): THREE.Mesh =>
    boxAt(
      [pickupLength, neckWidth * PICKUP_WIDTH_TO_NECK, stringHeight * PICKUP_HEIGHT_TO_STRING],
      [x, 0, frontZ + (stringHeight * PICKUP_HEIGHT_TO_STRING) / 2],
      pickupMaterial
    )

  const strings = buildStrings()
  const nutHeight = stringZ - stringRadius - frontZ
  group.add(
    slabFromOutline(
      BASS_BODY_OUTLINE,
      bodyThickness,
      -bodyThickness / 2,
      lacquer(BASS_COLORS.body, BASS_FINISH)
    ),
    boxAt(
      [neckLength, neckWidth, neckThickness],
      [neckStart + neckLength / 2, 0, frontZ - neckThickness / 2],
      neckFinish
    ),
    boxAt(
      [neckLength, neckWidth, fretboardThickness],
      [neckStart + neckLength / 2, 0, frontZ + fretboardThickness / 2],
      lacquer(BASS_COLORS.fretboard, BASS_WOOD_FINISH)
    ),
    slabFromOutline(
      BASS_HEADSTOCK_OUTLINE.map(([x, y]) => [nutX + x, y]),
      neckThickness * HEADSTOCK_THICKNESS_TO_NECK,
      frontZ - neckThickness * HEADSTOCK_THICKNESS_TO_NECK,
      neckFinish
    ),
    pickup(neckPickupX),
    pickup(bridgePickupX),
    boxAt(
      [NUT_LENGTH, neckWidth, nutHeight],
      [nutX, 0, frontZ + nutHeight / 2],
      matte(BASS_COLORS.inlay)
    ),
    ...buildBridge(chrome),
    buildControlPlate(chrome),
    buildFrets(chrome),
    buildInlays(),
    ...buildTuners(chrome),
    ...strings.sounding,
    ...strings.ends
  )

  const fretPoint = (position: FretPosition, target: THREE.Vector3): THREE.Vector3 => {
    const fret = Math.max(1, position.fret)
    return target.set(
      THREE.MathUtils.lerp(fretX(fret - 1), fretX(fret), FRET_PRESS_POSITION),
      stringY(position.stringIndex),
      stringZ
    )
  }
  const neckPoint = ([along, string]: NeckPoint, target: THREE.Vector3): THREE.Vector3 =>
    target.set(nutX - along * scaleLength, stringY(string), stringZ)

  const knucklePoint = (
    [along, string]: NeckPoint,
    stringIndex: number,
    target: THREE.Vector3
  ): THREE.Vector3 =>
    target.set(
      nutX - along * scaleLength,
      stringY(stringIndex) - (string - stringIndex) * REAL_STRING_PITCH * scaleLength,
      stringZ
    )

  const pluckPoint = (stringIndex: number, target: THREE.Vector3): THREE.Vector3 =>
    target.set(pluckX, stringY(stringIndex), stringZ)

  const thumbPoint = (fret: number, target: THREE.Vector3): THREE.Vector3 => {
    const clampedFret = Math.max(1, fret)
    return target.set(
      (fretX(clampedFret - 1) + fretX(clampedFret)) / 2,
      0,
      frontZ - neckThickness - THUMB_BEHIND_NECK
    )
  }

  return {
    group,
    strings: strings.sounding,
    fretPoint,
    neckPoint,
    knucklePoint,
    pluckPoint,
    thumbPoint,
    dispose: () => disposeObject(group)
  }
}
