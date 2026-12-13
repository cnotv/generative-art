import * as THREE from 'three'
import {
  applyHandPose,
  ikFindTwoBoneChain,
  ikSolveOneBoneAim,
  ikSolveTwoBoneChain
} from '@webgamekit/rig'
import type { HandSide, TwoBoneIkChain } from '@webgamekit/rig'
import {
  DRUM_COLORS,
  DRUM_HAND_SPEED,
  DRUM_KIT,
  FOREARM_TWIST_SHARE,
  DRUM_LEFT_ELBOW_POLE,
  DRUM_LEFT_LEG_SPLAY,
  DRUM_RIGHT_ELBOW_POLE,
  HIPS_BONE,
  KICK_FOOT_ANGLE,
  KNEE_BEND_SIGN,
  PALM_TILT,
  LEG_SIDES,
  SEATED_HIP_BEND,
  STICK_GRIP_OFFSET,
  STICK_GRIP_POSE,
  STICK_LENGTH,
  STICK_RADIUS,
  STICK_REST_LIFT,
  STICK_SPLAY,
  STICK_WRIST_REACH,
  STRIKE_DOWN_SECONDS,
  STRIKE_RISE_SPEED
} from './config'
import { turnFootOut } from './footTurnOut'
import { buildDrumKit } from './drumKit'
import { createDrummerTorso } from './drummerTorso'
import { createUpperBodyNod } from './upperBodyNod'
import type { DrumHit, DrumKitModel, DrumPiece, NodStyle, RestMotion } from './types'

const X_AXIS = new THREE.Vector3(1, 0, 0)
const UP = new THREE.Vector3(0, 1, 0)
const STICK_SEGMENTS = 8
/** The stick narrows to this much of its width at the tip. */
const STICK_TIP_TAPER = 0.7
/** The wooden bead at a stick's tip is this much wider than the shaft there. */
const STICK_BEAD_SCALE = 0.9
/** How far below the hip joint the seat sits, in character heights: the flesh of the seat. */
const SEAT_BELOW_HIPS = 0.065
const HAND_SIDES: HandSide[] = ['Left', 'Right']

type StruckPiece = Exclude<DrumPiece, 'kick'>

const findBone = (model: THREE.Object3D, name: string): THREE.Bone => {
  const bone = model.getObjectByName(name)
  if (!(bone instanceof THREE.Bone)) throw new Error(`The character has no ${name} bone`)
  return bone
}

/**
 * How far through a stroke a stick or the kick foot is: it comes down onto the piece quickly,
 * then rises back slowly, from 0 at rest to 1 on the strike.
 * @param secondsSinceStrike - Time since the strike started
 * @returns How far down, from 0 to 1
 */
export const strokeDepth = (secondsSinceStrike: number): number =>
  secondsSinceStrike < STRIKE_DOWN_SECONDS
    ? secondsSinceStrike / STRIKE_DOWN_SECONDS
    : Math.exp(-(secondsSinceStrike - STRIKE_DOWN_SECONDS) * STRIKE_RISE_SPEED)

/** The seated pose, held every frame: whatever resets the legs between frames is overridden. */
type Seat = { hold: () => void; foot: THREE.Bone; footRest: THREE.Quaternion }

/**
 * Seats the character: each thigh tips forward to level and its shin turns back to hang straight
 * down, so the feet stay flat, and the hips drop by what the thigh no longer reaches down.
 * @param model - The character
 * @returns The seat to hold every frame, and the right foot's seated rest for the kick
 */
const sit = (model: THREE.Object3D): Seat => {
  const hips = findBone(model, HIPS_BONE)
  const turn = new THREE.Quaternion()
  const angle = KNEE_BEND_SIGN * SEATED_HIP_BEND
  const legs = LEG_SIDES.flatMap((side) => {
    const thigh = findBone(model, `mixamorig${side}UpLeg`)
    const shin = findBone(model, `mixamorig${side}Leg`)
    return [
      {
        bone: thigh,
        seated: thigh.quaternion.clone().multiply(turn.setFromAxisAngle(X_AXIS, angle))
      },
      {
        bone: shin,
        seated: shin.quaternion.clone().multiply(turn.setFromAxisAngle(X_AXIS, -angle))
      }
    ]
  })
  // Measured and placed in world space: an imported skeleton's bones may be in other units, and
  // its hips may hang off a turned parent.
  model.updateMatrixWorld(true)
  // The left leg sits a little further out, clear of the kick drum.
  const leftThigh = findBone(model, 'mixamorigLeftUpLeg')
  legs.forEach(({ bone, seated }) => bone.quaternion.copy(seated))
  model.updateMatrixWorld(true)
  turnFootOut(leftThigh, DRUM_LEFT_LEG_SPLAY)
  legs.find(({ bone }) => bone === leftThigh)?.seated.copy(leftThigh.quaternion)
  const thighLength = Math.max(
    ...LEG_SIDES.map((side) =>
      findBone(model, `mixamorig${side}UpLeg`)
        .getWorldPosition(new THREE.Vector3())
        .distanceTo(findBone(model, `mixamorig${side}Leg`).getWorldPosition(new THREE.Vector3()))
    )
  )
  const seatedHips = hips.getWorldPosition(new THREE.Vector3())
  seatedHips.y -= thighLength * (1 - Math.cos(SEATED_HIP_BEND))
  hips.parent?.worldToLocal(seatedHips)
  const hold = (): void => {
    legs.forEach(({ bone, seated }) => bone.quaternion.copy(seated))
    hips.position.copy(seatedHips)
  }
  hold()
  const foot = findBone(model, 'mixamorigRightFoot')
  return { hold, foot, footRest: foot.quaternion.clone() }
}

/** A hand's own bones, from which its palm's facing is read, and how they rest. */
type Palm = {
  hand: THREE.Bone
  forearm: THREE.Object3D
  middle: THREE.Bone
  middleTip: THREE.Bone
  handRest: THREE.Quaternion
  forearmRest: THREE.Quaternion
}

// Scratch space for rolling a hand; written every frame, and the loop allocates nothing.
const palmAlong = new THREE.Vector3()
const palmNormal = new THREE.Vector3()
const palmGoal = new THREE.Vector3()
const palmCross = new THREE.Vector3()
const palmRoll = new THREE.Quaternion()
const boneWorld = new THREE.Quaternion()
const boneParentWorld = new THREE.Quaternion()
const handPosition = new THREE.Vector3()
const jointPosition = new THREE.Vector3()

/**
 * Collects the bones that say which way a hand's palm faces.
 * @param model - The character, its hand already closed on the grip
 * @param side - Which hand
 * @returns The palm
 */
const findPalm = (model: THREE.Object3D, side: HandSide): Palm => {
  const hand = findBone(model, `mixamorig${side}Hand`)
  const forearm = hand.parent ?? hand
  return {
    hand,
    forearm,
    middle: findBone(model, `mixamorig${side}HandMiddle1`),
    middleTip: findBone(model, `mixamorig${side}HandMiddle3`),
    handRest: hand.quaternion.clone(),
    forearmRest: forearm.quaternion.clone()
  }
}

/**
 * How far the hand has to turn about its own length for the palm to face down and a little
 * inward, as in a matched grip. The palm's side is where the closed fingers curl to, which reads
 * the same on either hand.
 * @param palm - The hand's bones
 * @param centreX - The drummer's x, to tell inward from outward
 * @returns The angle, in radians, about the wrist to knuckle line, left in `palmAlong`
 */
const palmRollAngle = ({ hand, middle, middleTip }: Palm, centreX: number): number => {
  hand.getWorldPosition(handPosition)
  middle.getWorldPosition(jointPosition)
  palmAlong.subVectors(jointPosition, handPosition).normalize()
  middleTip.getWorldPosition(palmNormal).sub(jointPosition)
  const inward = Math.sign(centreX - handPosition.x)
  palmGoal.set(inward * Math.sin(PALM_TILT), -Math.cos(PALM_TILT), 0)
  palmNormal.addScaledVector(palmAlong, -palmNormal.dot(palmAlong))
  palmGoal.addScaledVector(palmAlong, -palmGoal.dot(palmAlong))
  palmCross.crossVectors(palmNormal, palmGoal)
  return Math.atan2(palmAlong.dot(palmCross), palmNormal.dot(palmGoal))
}

/**
 * Turns a bone about `palmAlong`, in world space.
 * @param bone - The forearm or the hand
 * @param angle - How far, in radians
 */
const twistBone = (bone: THREE.Object3D, angle: number): void => {
  bone.getWorldQuaternion(boneWorld)
  bone.parent?.getWorldQuaternion(boneParentWorld)
  palmRoll.setFromAxisAngle(palmAlong, angle)
  bone.quaternion.copy(boneParentWorld.invert().multiply(palmRoll.multiply(boneWorld)))
  bone.updateMatrixWorld(true)
}

/**
 * Turns the palm down the way an arm does it: the forearm takes most of the turn and the wrist
 * the rest, so neither joint's skin is wrung.
 * @param palm - The hand's bones
 * @param centreX - The drummer's x
 */
const rollPalmDown = (palm: Palm, centreX: number): void => {
  twistBone(palm.forearm, palmRollAngle(palm, centreX) * FOREARM_TWIST_SHARE)
  twistBone(palm.hand, palmRollAngle(palm, centreX))
}

/** One arm with its stick: the chain, the tip it aims and where it is headed. */
type StickArm = {
  side: HandSide
  chain: TwoBoneIkChain
  tip: THREE.Bone
  pole: THREE.Vector3
  piece: StruckPiece
  point: THREE.Vector3
  secondsSinceStrike: number
  palm: Palm
}

/**
 * Lays a stick along the hand, from just behind the palm past the fingers, and marks its tip
 * with a bone the arm solver can aim.
 * @param model - The character, seated
 * @param side - Which hand
 * @param characterHeight - The character's height in world units
 * @param material - The stick's finish
 * @returns The bone at the stick's tip, attached to the hand
 */
const holdStick = (
  model: THREE.Object3D,
  side: HandSide,
  characterHeight: number,
  material: THREE.Material
): THREE.Bone => {
  model.updateMatrixWorld(true)
  const hand = findBone(model, `mixamorig${side}Hand`)
  const knuckle = findBone(model, `mixamorig${side}HandMiddle1`)
  const worldOf = (name: string): THREE.Vector3 =>
    findBone(model, `mixamorig${side}Hand${name}`).getWorldPosition(new THREE.Vector3())
  // The stick is pinched between the thumb's pad and the index finger's middle joint.
  const grip = worldOf('Thumb3').add(worldOf('Index2')).multiplyScalar(0.5)
  const towardThumb = worldOf('Index1').sub(worldOf('Pinky1')).normalize()
  // Slanted across the palm: the tip out past the thumb, the butt under the little finger's side.
  const along = knuckle
    .getWorldPosition(new THREE.Vector3())
    .sub(hand.getWorldPosition(new THREE.Vector3()))
    .normalize()
    .addScaledVector(towardThumb, STICK_SPLAY)
    .normalize()
  const length = STICK_LENGTH * characterHeight
  const start = grip.clone().addScaledVector(along, -STICK_GRIP_OFFSET * characterHeight)
  const geometry = new THREE.CylinderGeometry(
    STICK_RADIUS * characterHeight * STICK_TIP_TAPER,
    STICK_RADIUS * characterHeight,
    length,
    STICK_SEGMENTS
  )
  const stick = new THREE.Mesh(geometry, material)
  stick.castShadow = true
  stick.position.copy(start).addScaledVector(along, length / 2)
  stick.quaternion.setFromUnitVectors(UP, along)
  const bead = new THREE.Mesh(
    new THREE.SphereGeometry(
      STICK_RADIUS * characterHeight * STICK_BEAD_SCALE,
      STICK_SEGMENTS,
      STICK_SEGMENTS
    ),
    material
  )
  bead.position.y = length / 2
  stick.add(bead)
  model.parent?.add(stick)
  hand.attach(stick)
  const tip = new THREE.Bone()
  tip.position.copy(start).addScaledVector(along, length)
  model.parent?.add(tip)
  hand.attach(tip)
  return tip
}

/** The drummer's rig and kit, posed every frame to strike whatever drums are sounding. */
export type DrummerRig = {
  kit: DrumKitModel
  /**
   * Poses the drummer for one frame.
   * @param hits - The pieces struck since the last frame
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   */
  update: (hits: readonly DrumHit[], accent: number, delta: number, rest: RestMotion) => void
}

/**
 * Which hand strikes a piece: its own, unless that hand already strikes something this frame.
 * @param piece - The piece struck
 * @param busy - The hands already striking this frame
 * @returns The hand
 */
const handFor = (piece: StruckPiece, busy: Set<HandSide>): HandSide => {
  const own = DRUM_KIT[piece].hand
  if (!busy.has(own)) return own
  return own === 'Left' ? 'Right' : 'Left'
}

/**
 * Seats a Mixamo character behind a drum kit with a stick in each hand and drives it from the
 * drum sounds: each stroke comes down onto its piece and rises again, the right foot presses the
 * kick, and the head and upper spine nod to the whole mix.
 * @param model - The character, in the scene at its final scale and place
 * @param nodStyle - How the drummer moves their head and body to the music
 * @returns The rig, with the kit it built, to update every frame
 */
export const createDrummerRig = (model: THREE.Object3D, nodStyle: NodStyle): DrummerRig => {
  const characterHeight = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y
  const bones = model
    .getObjectsByProperty('isBone', true)
    .filter((bone): bone is THREE.Bone => bone instanceof THREE.Bone)
  const restQuaternions = new Map(bones.map((bone) => [bone.name, bone.quaternion.clone()]))
  HAND_SIDES.forEach((side) => applyHandPose(bones, side, STICK_GRIP_POSE, restQuaternions))
  const kickFoot = sit(model)
  model.updateMatrixWorld(true)
  const hipsHeight = findBone(model, HIPS_BONE).getWorldPosition(new THREE.Vector3()).y
  const footOnKit = findBone(model, 'mixamorigRightFoot')
    .getWorldPosition(new THREE.Vector3())
    .sub(model.position)
    .divideScalar(characterHeight)
  const kit = buildDrumKit((hipsHeight - model.position.y) / characterHeight - SEAT_BELOW_HIPS, [
    footOnKit.x,
    footOnKit.z
  ])
  kit.group.position.copy(model.position)
  kit.group.scale.setScalar(characterHeight)
  model.parent?.add(kit.group)
  kit.group.updateMatrixWorld(true)

  const stickMaterial = new THREE.MeshStandardMaterial({ color: DRUM_COLORS.stick, roughness: 0.6 })
  const poles: Record<HandSide, THREE.Vector3> = {
    Left: new THREE.Vector3(...DRUM_LEFT_ELBOW_POLE).multiplyScalar(characterHeight),
    Right: new THREE.Vector3(...DRUM_RIGHT_ELBOW_POLE).multiplyScalar(characterHeight)
  }
  const arms = HAND_SIDES.map((side): StickArm => {
    const chain = ikFindTwoBoneChain(findBone(model, `mixamorig${side}Hand`))
    if (!chain) throw new Error(`${side} hand has no arm to solve`)
    const piece: StruckPiece = side === 'Left' ? 'hihat' : 'snare'
    return {
      side,
      chain,
      tip: holdStick(model, side, characterHeight, stickMaterial),
      pole: poles[side],
      piece,
      point: kit.hitPoint(piece, new THREE.Vector3()),
      secondsSinceStrike: Number.POSITIVE_INFINITY,
      palm: findPalm(model, side)
    }
  })
  const upperBodyNod = createUpperBodyNod(model, nodStyle)
  const tapFoot = model.getObjectByName('mixamorigLeftFoot') ?? new THREE.Object3D()
  const tapFootRest = tapFoot.quaternion.clone()
  const torso = createDrummerTorso(model)
  let secondsSinceStroke = Number.POSITIVE_INFINITY
  const footTurn = new THREE.Quaternion()
  let secondsSinceKick = Number.POSITIVE_INFINITY

  // Pre-allocated: written every frame, and the loop allocates nothing.
  const goal = new THREE.Vector3()
  const tipTarget = new THREE.Vector3()
  const wristTarget = new THREE.Vector3()
  const shoulder = new THREE.Vector3()
  const poleWorld = new THREE.Vector3()
  const busy = new Set<HandSide>()

  const strike = (hits: readonly DrumHit[]): void => {
    busy.clear()
    hits.forEach(({ piece }) => {
      if (piece === 'kick') {
        secondsSinceKick = 0
        return
      }
      const side = handFor(piece, busy)
      busy.add(side)
      const arm = arms.find((candidate) => candidate.side === side)
      if (!arm) return
      arm.piece = piece
      arm.secondsSinceStrike = 0
      secondsSinceStroke = 0
      torso.turnToward(piece)
      kit.ring(piece)
    })
  }

  /**
   * Swings one stick: its tip goes to the piece, lifted between strokes, and the wrist hangs back
   * toward the shoulder so the forearm and stick make one line down onto the drum.
   * @param arm - The arm to pose
   * @param delta - Seconds since the last frame
   */
  const swing = (arm: StickArm, delta: number): void => {
    arm.secondsSinceStrike += delta
    arm.point.lerp(kit.hitPoint(arm.piece, goal), 1 - Math.exp(-DRUM_HAND_SPEED * delta))
    const lift = STICK_REST_LIFT * characterHeight * (1 - strokeDepth(arm.secondsSinceStrike))
    tipTarget.copy(arm.point).addScaledVector(UP, lift)
    arm.chain.root.getWorldPosition(shoulder)
    wristTarget
      .subVectors(shoulder, tipTarget)
      .normalize()
      .multiplyScalar(STICK_WRIST_REACH * characterHeight)
      .add(tipTarget)
    arm.palm.forearm.quaternion.copy(arm.palm.forearmRest)
    arm.palm.hand.quaternion.copy(arm.palm.handRest)
    ikSolveTwoBoneChain(arm.chain, wristTarget, poleWorld.copy(model.position).add(arm.pole))
    arm.chain.root.updateMatrixWorld(true)
    ikSolveOneBoneAim(arm.chain.end, arm.tip, tipTarget)
    rollPalmDown(arm.palm, model.position.x)
    // Rolling swings the stick's tip off the piece, so the wrist aims it once more.
    ikSolveOneBoneAim(arm.chain.end, arm.tip, tipTarget)
    arm.chain.end.updateMatrixWorld(true)
  }

  const update = (
    hits: readonly DrumHit[],
    accent: number,
    delta: number,
    rest: RestMotion
  ): void => {
    strike(hits)
    kickFoot.hold()
    upperBodyNod.step(accent, delta, rest)
    // The right foot is on the kick pedal, so the drummer keeps time with the left.
    tapFoot.quaternion.copy(tapFootRest).multiply(footTurn.setFromAxisAngle(X_AXIS, rest.toeLift))
    turnFootOut(tapFoot, rest.turnOut)
    secondsSinceKick += delta
    secondsSinceStroke += delta
    torso.step(Math.max(strokeDepth(secondsSinceStroke), strokeDepth(secondsSinceKick)), delta)
    kit.pressPedal(strokeDepth(secondsSinceKick))
    kit.swingCymbals(delta)
    kickFoot.foot.quaternion
      .copy(kickFoot.footRest)
      .multiply(
        footTurn.setFromAxisAngle(X_AXIS, KICK_FOOT_ANGLE * (1 - strokeDepth(secondsSinceKick)))
      )
    model.updateMatrixWorld(true)
    arms.forEach((arm) => swing(arm, delta))
  }

  return { kit, update }
}
