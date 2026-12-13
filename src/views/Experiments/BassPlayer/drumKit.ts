import * as THREE from 'three'
import type { CoordinateTuple } from '@webgamekit/animation'
import { disposeObject } from '@webgamekit/threejs'
import {
  DRUM_COLORS,
  DRUM_KIT,
  DRUM_SHELL_DEPTH,
  DRUM_STOOL,
  INSTRUMENT_CHROME,
  KICK_DRUM,
  KICK_PEDAL
} from './config'
import { cymbalRock } from './cymbalRock'
import { buildKickLogoHead } from './kickLogo'
import type { DrumKitModel, DrumPiece } from './types'

const ROUND_SEGMENTS = 28
const STAND_RADIUS = 0.004
const CYMBAL_THICKNESS = 0.003
const HEAD_THICKNESS = 0.002
const STOOL_POST_RADIUS = 0.02
const STOOL_COLLAR_HEIGHT = 0.03
const HOOP_TUBE = 0.0022
const LUG_COUNT = 6
const LUG_WIDTH = 0.007
/** A lug is this share of the shell's depth tall, and sits this far out on its radius. */
const LUG_SHARE = 0.55
const LUG_INSET = 1.01
const BELL_SHARE = 0.22
const HIHAT_GAP = 0.012
/** A stand's legs leave its post this high and reach this far out along the floor. */
const TRIPOD_HEIGHT = 0.08
const TRIPOD_REACH = 0.1
const PEDAL_AXLE_HEIGHT = 0.09
const PEDAL_BASE_THICKNESS = 0.004
const PEDAL_POST_SIZE = 0.01
const PEDAL_AXLE_RADIUS = 0.005
const PEDAL_SPROCKET_RADIUS = 0.012
const PEDAL_CHAIN_WIDTH = 0.012
const PEDAL_CHAIN_THICKNESS = 0.003
const PEDAL_PLATE_THICKNESS = 0.006
const KICK_PEDAL_AXLE_GAP = 0.05
const BEATER_RADIUS = 0.0035
/** The kick's front head sits just inside its shell. */
const KICK_HEAD_INSET = 0.98
/** Lifts each head off its shell so they never z-fight. */
const HEAD_LIFT = 0.0005
/**
 * Where on its face a stick lands, as a fraction of the radius toward the drummer: drums near
 * their middle, cymbals near their rim.
 */
const DRUM_STRIKE_SPOT = 0.3
const CYMBAL_STRIKE_SPOT = 0.7

type StruckPiece = Exclude<DrumPiece, 'kick'>

const shadowed = <T extends THREE.Mesh>(mesh: T): T => {
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

const cylinder = (radius: number, height: number, material: THREE.Material, y = 0): THREE.Mesh => {
  const mesh = shadowed(
    new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, ROUND_SEGMENTS), material)
  )
  mesh.position.y = y
  return mesh
}

type KitMaterials = Record<Exclude<keyof typeof DRUM_COLORS, 'stick'>, THREE.Material>

const buildMaterials = (): KitMaterials => ({
  shell: new THREE.MeshStandardMaterial({
    color: DRUM_COLORS.shell,
    roughness: 0.12,
    metalness: 0.7,
    envMapIntensity: 2.5
  }),
  head: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.head, roughness: 0.7 }),
  cymbal: new THREE.MeshStandardMaterial({
    color: DRUM_COLORS.cymbal,
    metalness: 1,
    roughness: 0.14,
    envMapIntensity: 2.5
  }),
  hardware: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.hardware, ...INSTRUMENT_CHROME }),
  stool: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.stool, roughness: 0.85 }),
  rim: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.rim, ...INSTRUMENT_CHROME }),
  lug: new THREE.MeshStandardMaterial({ color: DRUM_COLORS.lug, ...INSTRUMENT_CHROME })
})

/**
 * A ring round a drum's edge: the hoop that holds the head down.
 * @param radius - The drum's radius
 * @param y - Height of the ring on the drum
 * @param material - The hoop's finish
 * @returns The ring, lying flat
 */
const hoop = (radius: number, y: number, material: THREE.Material): THREE.Mesh => {
  const ring = shadowed(
    new THREE.Mesh(new THREE.TorusGeometry(radius, HOOP_TUBE, 8, ROUND_SEGMENTS * 2), material)
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = y
  return ring
}

/**
 * Tension lugs spaced round a shell, each a small chrome block on the outside.
 * @param radius - The shell's radius
 * @param depth - The shell's depth
 * @param material - The lugs' finish
 * @returns The lugs, centred on the shell
 */
const lugsAround = (radius: number, depth: number, material: THREE.Material): THREE.Mesh[] =>
  Array.from({ length: LUG_COUNT }, (_, index) => {
    const angle = (index / LUG_COUNT) * Math.PI * 2
    const lug = shadowed(
      new THREE.Mesh(new THREE.BoxGeometry(LUG_WIDTH, depth * LUG_SHARE, LUG_WIDTH), material)
    )
    lug.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
    return lug
  })

/**
 * Three legs splayed from a post's foot, so a stand stands rather than hangs.
 * @param x - Stand position
 * @param z - Stand position
 * @param material - The hardware's finish
 * @returns The legs, resting on the floor
 */
/**
 * A thin rod between two points, for a leg that runs from a stand's post down to the floor.
 * @param top - The end by the post
 * @param bottom - The end on the floor
 * @param material - The hardware's finish
 * @returns The rod
 */
const strut = (top: THREE.Vector3, bottom: THREE.Vector3, material: THREE.Material): THREE.Mesh => {
  const direction = top.clone().sub(bottom)
  const leg = shadowed(
    new THREE.Mesh(
      new THREE.CylinderGeometry(STAND_RADIUS, STAND_RADIUS, direction.length(), 6),
      material
    )
  )
  leg.position.copy(top).add(bottom).multiplyScalar(0.5)
  leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  return leg
}

const tripodLegs = (x: number, z: number, material: THREE.Material): THREE.Mesh[] =>
  Array.from({ length: 3 }, (_, index) => {
    const angle = (index / 3) * Math.PI * 2 + 0.5
    return strut(
      new THREE.Vector3(x, TRIPOD_HEIGHT, z),
      new THREE.Vector3(x + Math.cos(angle) * TRIPOD_REACH, 0, z + Math.sin(angle) * TRIPOD_REACH),
      material
    )
  })

/**
 * A cymbal: a thin disc with a raised bell at its middle.
 * @param radius - The cymbal's radius
 * @param material - The brass finish
 * @returns The cymbal, its top face at the origin
 */
const buildCymbal = (radius: number, material: THREE.Material): THREE.Group => {
  const cymbal = new THREE.Group()
  cymbal.add(cylinder(radius, CYMBAL_THICKNESS, material, -CYMBAL_THICKNESS / 2))
  const bell = shadowed(
    new THREE.Mesh(
      new THREE.SphereGeometry(
        radius * BELL_SHARE,
        ROUND_SEGMENTS,
        10,
        0,
        Math.PI * 2,
        0,
        Math.PI / 2
      ),
      material
    )
  )
  cymbal.add(bell)
  return cymbal
}

/**
 * One drum or cymbal on its stand: the piece sits on top tilted toward the drummer, its head (or
 * the cymbal's face) at the piece's own origin. Drums get hoops and lugs; the floor tom stands
 * on its own legs and the rest on a tripod stand.
 * @param piece - Which piece
 * @param materials - The kit's finishes
 * @returns The stand and the tilted piece, whose head is the strike surface
 */
const buildPiece = (
  piece: StruckPiece,
  materials: KitMaterials
): { stand: THREE.Group; head: THREE.Group; swinger: THREE.Group } => {
  const { position, radius, tilt, cymbal } = DRUM_KIT[piece]
  const [x, y, z] = position
  const stand = new THREE.Group()
  const floorTom = piece === 'floorTom'
  if (!floorTom) {
    const post = cylinder(STAND_RADIUS, y, materials.hardware, y / 2)
    post.position.x = x
    post.position.z = z
    stand.add(post, ...tripodLegs(x, z, materials.hardware))
  } else {
    stand.add(
      ...[0, 1, 2].map((index) => {
        const angle = (index / 3) * Math.PI * 2 + 1
        const leg = cylinder(STAND_RADIUS, y, materials.hardware, y / 2)
        leg.position.x = x + Math.cos(angle) * radius * 0.85
        leg.position.z = z + Math.sin(angle) * radius * 0.85
        return leg
      })
    )
  }
  const head = new THREE.Group()
  head.name = piece
  head.position.set(x, y, z)
  head.rotation.x = -tilt
  // Rocked on its own, so the strike point the stick aims at stays where it is.
  const swinger = new THREE.Group()
  head.add(swinger)
  if (cymbal) {
    swinger.add(buildCymbal(radius, materials.cymbal))
    if (piece === 'hihat') {
      const lower = buildCymbal(radius, materials.cymbal)
      lower.position.y = -HIHAT_GAP
      lower.rotation.x = Math.PI
      swinger.add(lower)
    }
  } else {
    const body = new THREE.Group()
    body.position.y = -DRUM_SHELL_DEPTH / 2 - HEAD_LIFT
    body.add(
      cylinder(radius, DRUM_SHELL_DEPTH, materials.shell),
      hoop(radius, DRUM_SHELL_DEPTH / 2, materials.rim),
      hoop(radius, -DRUM_SHELL_DEPTH / 2, materials.rim),
      ...lugsAround(radius * LUG_INSET, DRUM_SHELL_DEPTH, materials.lug)
    )
    head.add(body, cylinder(radius, HEAD_THICKNESS, materials.head, -HEAD_THICKNESS / 2))
  }
  return { stand, head, swinger }
}

/**
 * The pedal's fixed frame: a base plate on the floor, a post either side by the drum, the axle
 * across them with its sprocket, and the block the footboard hinges on.
 * @param heelZ - Where the footboard hinges, behind the heel
 * @param axleZ - Where the axle runs
 * @param material - The metal finish
 * @returns The frame
 */
const buildPedalFrame = (heelZ: number, axleZ: number, material: THREE.Material): THREE.Group => {
  const frame = new THREE.Group()
  const halfWidth = KICK_PEDAL.plateWidth / 2 + PEDAL_POST_SIZE / 2
  const box = (size: CoordinateTuple, position: CoordinateTuple): THREE.Mesh => {
    const mesh = shadowed(new THREE.Mesh(new THREE.BoxGeometry(...size), material))
    mesh.position.set(...position)
    return mesh
  }
  const rod = (radius: number, length: number): THREE.Mesh => {
    const mesh = shadowed(
      new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 16), material)
    )
    mesh.rotation.z = Math.PI / 2
    mesh.position.set(0, PEDAL_AXLE_HEIGHT, axleZ)
    return mesh
  }
  frame.add(
    box(
      [halfWidth * 2, PEDAL_BASE_THICKNESS, axleZ - heelZ],
      [0, PEDAL_BASE_THICKNESS / 2, (axleZ + heelZ) / 2]
    ),
    box(
      [KICK_PEDAL.plateWidth, PEDAL_PLATE_THICKNESS * 2, PEDAL_POST_SIZE * 2],
      [0, PEDAL_PLATE_THICKNESS, heelZ]
    ),
    ...[-halfWidth, halfWidth].map((x) =>
      box(
        [PEDAL_POST_SIZE, PEDAL_AXLE_HEIGHT, PEDAL_POST_SIZE * 2],
        [x, PEDAL_AXLE_HEIGHT / 2, axleZ]
      )
    ),
    rod(PEDAL_AXLE_RADIUS, halfWidth * 2 + PEDAL_POST_SIZE * 2),
    rod(PEDAL_SPROCKET_RADIUS, PEDAL_CHAIN_WIDTH)
  )
  return frame
}

/**
 * The kick drum on its side facing the drummer, with a pedal in front: a footplate under the
 * right foot and a beater that swings up and onto the head.
 * @param materials - The kit's finishes
 * @param foot - Where the right foot rests, as x and z
 * @returns The drum with its pedal, and a function that presses the pedal
 */
const buildKick = (
  materials: KitMaterials,
  foot: readonly [number, number]
): { group: THREE.Group; press: (depth: number) => void } => {
  const group = new THREE.Group()
  group.name = 'kick'
  const drum = new THREE.Group()
  drum.position.set(foot[0], KICK_DRUM.position[1], KICK_DRUM.position[2])
  drum.rotation.x = Math.PI / 2
  drum.add(
    cylinder(KICK_DRUM.radius, KICK_DRUM.depth, materials.shell),
    cylinder(
      KICK_DRUM.radius * KICK_HEAD_INSET,
      HEAD_THICKNESS,
      materials.head,
      -KICK_DRUM.depth / 2
    ),
    hoop(KICK_DRUM.radius, -KICK_DRUM.depth / 2, materials.rim),
    hoop(KICK_DRUM.radius, KICK_DRUM.depth / 2, materials.rim),
    ...lugsAround(KICK_DRUM.radius * LUG_INSET, KICK_DRUM.depth, materials.lug)
  )
  const { head: logoHead } = buildKickLogoHead(KICK_DRUM.radius * KICK_HEAD_INSET)
  logoHead.rotation.x = -Math.PI / 2
  logoHead.position.y = KICK_DRUM.depth / 2 + HEAD_LIFT
  drum.add(logoHead)
  const headZ = KICK_DRUM.position[2] - KICK_DRUM.depth / 2
  const axleZ = headZ - KICK_PEDAL_AXLE_GAP
  const beaterLength = Math.hypot(headZ - axleZ, KICK_DRUM.position[1] - PEDAL_AXLE_HEIGHT) * 1.05
  const heelZ = foot[1] - KICK_PEDAL.heelBehindAnkle
  const plate = shadowed(
    new THREE.Mesh(
      new THREE.BoxGeometry(KICK_PEDAL.plateWidth, PEDAL_PLATE_THICKNESS, KICK_PEDAL.plateLength),
      materials.hardware
    )
  )
  plate.position.z = KICK_PEDAL.plateLength / 2
  const plateHinge = new THREE.Group()
  plateHinge.add(plate)
  // Hinged under the heel, wherever the seated foot came to rest, rising toward the drum.
  plateHinge.position.set(foot[0], PEDAL_PLATE_THICKNESS, heelZ)
  const chain = shadowed(
    new THREE.Mesh(
      new THREE.BoxGeometry(PEDAL_CHAIN_WIDTH, 1, PEDAL_CHAIN_THICKNESS),
      materials.lug
    )
  )
  const beaterArm = shadowed(
    new THREE.Mesh(
      new THREE.CylinderGeometry(BEATER_RADIUS, BEATER_RADIUS, beaterLength, 8),
      materials.hardware
    )
  )
  beaterArm.position.y = beaterLength / 2
  const beaterBall = shadowed(
    new THREE.Mesh(new THREE.SphereGeometry(BEATER_RADIUS * 3, 12, 8), materials.stool)
  )
  beaterBall.position.y = beaterLength
  const beaterHinge = new THREE.Group()
  beaterHinge.add(beaterArm, beaterBall)
  const pedal = new THREE.Group()
  pedal.position.set(foot[0], PEDAL_AXLE_HEIGHT, axleZ)
  pedal.add(beaterHinge)
  const frame = buildPedalFrame(heelZ, axleZ, materials.hardware)
  frame.position.x = foot[0]
  group.add(drum, pedal, frame, plateHinge, chain)
  // The chain runs from the footboard's toe up over the back of the sprocket.
  const chainTop = new THREE.Vector3(foot[0], PEDAL_AXLE_HEIGHT, axleZ - PEDAL_SPROCKET_RADIUS)
  const chainBottom = new THREE.Vector3()
  const chainSpan = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  const press = (depth: number): void => {
    plateHinge.rotation.x = -KICK_PEDAL.plateTravel * (1 - depth)
    beaterHinge.rotation.x =
      KICK_PEDAL.beaterRest + (KICK_PEDAL.beaterStrike - KICK_PEDAL.beaterRest) * depth
    chainBottom.set(0, 0, KICK_PEDAL.plateLength).applyEuler(plateHinge.rotation)
    chainBottom.add(plateHinge.position)
    chainSpan.subVectors(chainTop, chainBottom)
    chain.position.copy(chainBottom).addScaledVector(chainSpan, 0.5)
    chain.scale.y = chainSpan.length()
    chain.quaternion.setFromUnitVectors(up, chainSpan.normalize())
  }
  press(0)
  return { group, press }
}

const buildStool = (seatHeight: number, materials: KitMaterials): THREE.Group => {
  const stool = new THREE.Group()
  stool.name = 'stool'
  const legs = Array.from({ length: 3 }, (_, index) => {
    const angle = (index / 3) * Math.PI * 2 + Math.PI / 6
    return strut(
      new THREE.Vector3(0, seatHeight - DRUM_STOOL.thickness, 0),
      new THREE.Vector3(
        Math.cos(angle) * DRUM_STOOL.legSpread,
        0,
        Math.sin(angle) * DRUM_STOOL.legSpread
      ),
      materials.hardware
    )
  })
  stool.add(
    ...legs,
    cylinder(
      STOOL_POST_RADIUS,
      STOOL_COLLAR_HEIGHT,
      materials.hardware,
      seatHeight - DRUM_STOOL.thickness
    ),
    cylinder(
      DRUM_STOOL.radius,
      DRUM_STOOL.thickness,
      materials.stool,
      seatHeight - DRUM_STOOL.thickness / 2
    ),
    hoop(DRUM_STOOL.radius, seatHeight - DRUM_STOOL.thickness, materials.rim)
  )
  return stool
}

/**
 * Builds a drum kit from primitives round a stool: snare, hi-hat, two rack toms, a floor tom,
 * crash and ride on their stands, and the kick lying on its side in front. It is built in
 * character heights from the drummer's feet, so the caller scales it to the drummer.
 * @param seatHeight - The stool's seat height, in character heights, to fit the seated drummer
 * @param rightFoot - Where the seated right foot rests, as x and z, where the pedal goes
 * @returns The kit, and where on it each stick lands
 */
export const buildDrumKit = (
  seatHeight: number,
  rightFoot: readonly [number, number]
): DrumKitModel => {
  const group = new THREE.Group()
  group.name = 'drum-kit'
  const materials = buildMaterials()
  const kick = buildKick(materials, rightFoot)
  const pieces = (Object.keys(DRUM_KIT) as StruckPiece[]).map((piece) => ({
    piece,
    ...buildPiece(piece, materials)
  }))
  group.add(
    kick.group,
    buildStool(seatHeight, materials),
    ...pieces.flatMap(({ stand, head }) => [stand, head])
  )
  const heads = new Map(pieces.map(({ piece, head }) => [piece, head]))

  const hitPoint = (piece: StruckPiece, target: THREE.Vector3): THREE.Vector3 => {
    const head = heads.get(piece)
    const { radius, cymbal } = DRUM_KIT[piece]
    target.set(0, 0, -radius * (cymbal ? CYMBAL_STRIKE_SPOT : DRUM_STRIKE_SPOT))
    return head ? head.localToWorld(target) : target
  }

  const cymbals = new Map(
    pieces
      .filter(({ piece }) => DRUM_KIT[piece].cymbal)
      .map(({ piece, swinger }) => [piece, { swinger, secondsSinceHit: Number.POSITIVE_INFINITY }])
  )
  const ring = (piece: StruckPiece): void => {
    const cymbal = cymbals.get(piece)
    if (cymbal) cymbal.secondsSinceHit = 0
  }
  const swingCymbals = (delta: number): void =>
    cymbals.forEach((cymbal) => {
      cymbal.secondsSinceHit += delta
      cymbal.swinger.rotation.x = -cymbalRock(cymbal.secondsSinceHit)
    })

  return {
    group,
    hitPoint,
    ring,
    swingCymbals,
    pressPedal: kick.press,
    dispose: () => disposeObject(group)
  }
}
