import * as THREE from 'three'
import {
  applyHandPose,
  ikFindTwoBoneChain,
  ikSolveOneBoneAim,
  ikSolveTwoBoneChain
} from '@webgamekit/rig'
import type { HandSide, TwoBoneIkChain } from '@webgamekit/rig'
import {
  FINGERTIP_SOLVE_ROUNDS,
  FINGER_LENGTH_SCALE,
  FRET_HAND_DIRECTION,
  FRET_CURL_DIRECTION,
  FRET_HAND_SPEED,
  FRET_FINGER_SPEED,
  FRET_PRESS_LIFT,
  FRET_REST_LIFT,
  HAND_DIRECTION_BONE,
  HAND_DIRECTION_BONE_FINGER,
  INSTRUMENT_COLORS,
  INSTRUMENT_HOLD_BONE,
  INSTRUMENT_HOLD_OFFSET,
  INSTRUMENT_NECK_TILT,
  INSTRUMENT_NECK_YAW,
  LEFT_ELBOW_POLE,
  LEFT_HAND_BONE,
  PLUCK_DEPTH,
  PLUCK_FINGERS,
  PLUCK_FINGER_LANES,
  PLUCK_HOVER_LIFT,
  PLUCK_HAND_DIRECTION,
  PLUCK_CURL_DIRECTION,
  PICK_COLOR,
  PICK_SIZE,
  PLUCK_STROKE_FRACTION,
  RIGHT_ELBOW_POLE,
  STRUM_FRACTION,
  STRUM_HOVER_LIFT,
  RIGHT_HAND_BONE,
  WRIST_OFFSET_LIMIT
} from './config'
import { fingeringForNotes } from './fretboard'
import { createHandAimer } from './handAim'
import { createLegBounce } from './legBounce'
import { choosePluckSlot, fretPressLift } from './plucking'
import { buildStrap } from './strap'
import { createUpperBodyNod } from './upperBodyNod'
import { createWaitingPose } from './waitingPose'
import type {
  Fingering,
  FretPosition,
  FrettingFinger,
  SoundingNote,
  StringedInstrument,
  NodStyle,
  StringedInstrumentSpec
} from './types'

const FINGER_NAMES: FrettingFinger[] = ['Index', 'Middle', 'Ring', 'Pinky']
/** Any digit the solver can aim: the four fretting fingers and the thumb. */
type HandDigit = FrettingFinger | 'Thumb'
const HAND_DIGITS: HandDigit[] = [...FINGER_NAMES, 'Thumb']
/** The thumb sits behind the middle finger, one fret above the anchor. */
const THUMB_FRET_SLOT = 1
/** The thumb sits above and a little behind the pick, in the instrument's unit. */
const THUMB_OVER_PICK: [number, number, number] = [0.004, 0, 0.014]
const FINGER_TIP_JOINT = 4
const FINGER_LAST_JOINT = 3

const findBone = (model: THREE.Object3D, name: string): THREE.Bone => {
  const bone = model.getObjectByName(name)
  if (!(bone instanceof THREE.Bone)) throw new Error(`The character has no ${name} bone`)
  return bone
}

const findChain = (model: THREE.Object3D, handName: string): TwoBoneIkChain => {
  const chain = ikFindTwoBoneChain(findBone(model, handName))
  if (!chain) throw new Error(`${handName} has no arm to solve`)
  return chain
}

const readBones = (model: THREE.Object3D): THREE.Bone[] =>
  model.getObjectsByProperty('isBone', true).filter((child) => child instanceof THREE.Bone)

/** One finger: the knuckle that aims it, the joint at its end, and the curl it rests in. */
type FingerChain = { base: THREE.Bone; tip: THREE.Bone; posedQuaternion: THREE.Quaternion }

const findFinger = (model: THREE.Object3D, side: HandSide, finger: HandDigit): FingerChain => {
  const prefix = `mixamorig${side}Hand${finger}`
  const base = findBone(model, `${prefix}1`)
  const tip = model.getObjectByName(`${prefix}${FINGER_TIP_JOINT}`)
  return {
    base,
    tip: tip instanceof THREE.Bone ? tip : findBone(model, `${prefix}${FINGER_LAST_JOINT}`),
    posedQuaternion: base.quaternion.clone()
  }
}

const Z_AXIS = new THREE.Vector3(0, 0, 1)

/**
 * A triangle with rounded corners: each corner is cut short along its two edges and joined by a
 * curve through the corner itself.
 * @param width - The base's width
 * @param length - The height, base to point
 * @param radius - How far each corner is cut back along its edges
 * @returns The outline, base centred on the origin, the point toward +Y
 */
const roundedTriangle = (width: number, length: number, radius: number): THREE.Shape => {
  const corners = [
    new THREE.Vector2(-width / 2, -length / 2),
    new THREE.Vector2(width / 2, -length / 2),
    new THREE.Vector2(0, length / 2)
  ]
  const shape = new THREE.Shape()
  corners.forEach((corner, index) => {
    const before = corners[(index + corners.length - 1) % corners.length]
    const after = corners[(index + 1) % corners.length]
    const entry = corner.clone().add(before.clone().sub(corner).setLength(radius))
    const exit = corner.clone().add(after.clone().sub(corner).setLength(radius))
    if (index === 0) shape.moveTo(entry.x, entry.y)
    else shape.lineTo(entry.x, entry.y)
    shape.quadraticCurveTo(corner.x, corner.y, exit.x, exit.y)
  })
  shape.closePath()
  return shape
}

/** The pick, and the fingertip bone that carries it. */
type HeldPick = { mesh: THREE.Mesh; tip: THREE.Bone }

/**
 * Pinches a small rounded pick on the right index fingertip, its point out past the finger along
 * the finger's own direction, carried by the fingertip bone.
 * @param model - The character, its right hand already in the picking pose
 * @param characterHeight - The character's height in world units
 * @returns The pick and the bone that carries it
 */
const holdPick = (model: THREE.Object3D, characterHeight: number): HeldPick => {
  model.updateMatrixWorld(true)
  const { tip } = findFinger(model, 'Right', 'Index')
  const { width, length, thickness, overhang, cornerRadius } = PICK_SIZE
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(
      roundedTriangle(
        width * characterHeight,
        length * characterHeight,
        cornerRadius * characterHeight
      ),
      { depth: thickness * characterHeight, bevelEnabled: false }
    ),
    new THREE.MeshStandardMaterial({ color: PICK_COLOR, roughness: 0.4 })
  )
  const base = tip.parent?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3()
  const tipPosition = tip.getWorldPosition(new THREE.Vector3())
  const along = tipPosition.clone().sub(base).normalize()
  mesh.position.copy(tipPosition).addScaledVector(along, (overhang - length / 2) * characterHeight)
  mesh.castShadow = true
  model.parent?.add(mesh)
  tip.attach(mesh)
  return { mesh, tip }
}

// Scratch space for laying the pick flat; written every frame.
const pickAlong = new THREE.Vector3()
const pickBase = new THREE.Vector3()
const pickNormal = new THREE.Vector3()
const pickSide = new THREE.Vector3()
const pickBasis = new THREE.Matrix4()
const pickWorld = new THREE.Quaternion()
const tipWorld = new THREE.Quaternion()

/**
 * Lays the pick flat: its face parallel to the strings, so it lies between the thumb above and
 * the finger below, its point along the finger.
 * @param held - The pick and its fingertip bone
 * @param instrument - The instrument whose face the pick lies parallel to
 */
const layPickFlat = ({ mesh, tip }: HeldPick, instrument: StringedInstrument): void => {
  tip.updateWorldMatrix(true, false)
  const base = tip.parent
  if (!base) return
  pickAlong
    .setFromMatrixPosition(tip.matrixWorld)
    .sub(pickBase.setFromMatrixPosition(base.matrixWorld))
  pickAlong.normalize()
  pickNormal.copy(Z_AXIS).transformDirection(instrument.group.matrixWorld)
  pickNormal.addScaledVector(pickAlong, -pickNormal.dot(pickAlong)).normalize()
  pickSide.crossVectors(pickAlong, pickNormal)
  pickWorld.setFromRotationMatrix(pickBasis.makeBasis(pickSide, pickAlong, pickNormal))
  tip.getWorldQuaternion(tipWorld)
  mesh.quaternion.copy(tipWorld.invert().multiply(pickWorld))
}

const FINGER_JOINTS_PAST_KNUCKLE = [2, 3, 4]

/**
 * Pulls every finger and thumb joint past the knuckle closer to the one before it, so the skinned
 * fingers come out shorter but no thinner.
 * @param model - The character
 */
const shortenFingers = (model: THREE.Object3D): void => {
  ;(['Left', 'Right'] as const).forEach((side) =>
    HAND_DIGITS.forEach((digit) =>
      FINGER_JOINTS_PAST_KNUCKLE.forEach((joint) => {
        model
          .getObjectByName(`mixamorig${side}Hand${digit}${joint}`)
          ?.position.multiplyScalar(FINGER_LENGTH_SCALE)
      })
    )
  )
}

/**
 * Hangs the instrument on the character's chest on its strap, sized to the character, so it follows
 * the body.
 * @param model - The character, already in the scene at its final scale
 * @param instrument - The instrument to hang
 * @param lengthToHeight - The instrument's length, as a fraction of the character's height
 * @param characterHeight - The character's height in world units
 */
const strapInstrument = (
  model: THREE.Object3D,
  instrument: StringedInstrument,
  lengthToHeight: number,
  characterHeight: number
): void => {
  model.updateMatrixWorld(true)
  const holdBone = findBone(model, INSTRUMENT_HOLD_BONE)
  holdBone.getWorldPosition(instrument.group.position)
  instrument.group.position.addScaledVector(
    new THREE.Vector3(...INSTRUMENT_HOLD_OFFSET),
    characterHeight
  )
  instrument.group.scale.setScalar(characterHeight * lengthToHeight)
  instrument.group.rotation.set(0, INSTRUMENT_NECK_YAW, INSTRUMENT_NECK_TILT, 'YZX')
  model.parent?.add(instrument.group)
  holdBone.attach(instrument.group)
  buildStrap(model, instrument, holdBone, characterHeight)
}

/** A fingertip and where it should land, in the instrument's own space. */
type FingerTarget = { finger: HandDigit; point: THREE.Vector3 }

/** Places one hand so the chosen fingertips land on their points on the instrument. */
type HandSolver = {
  /**
   * @param lead - The finger whose tip the wrist is moved for
   * @param targets - Every finger to aim at its point, the lead included
   */
  place: (lead: FingerTarget, targets: readonly FingerTarget[]) => void
}

type HandSolverOptions = {
  model: THREE.Object3D
  instrument: StringedInstrument
  side: HandSide
  handBoneName: string
  pole: THREE.Vector3
  handDirection: THREE.Vector3
  curlDirection: THREE.Vector3
  wristOffset: THREE.Vector3
  /** When set, the lead finger's knuckle lands this far from its point, instead of its tip on it. */
  knuckleOffset?: THREE.Vector3
}

/**
 * Solves one arm from the hand back. The arm's two bone IK only reaches for a wrist, so each
 * round solves the arm, turns the hand, measures where the lead finger landed (its tip, or its
 * knuckle when the hand has a knuckle offset) and moves the wrist target by the miss. The correction is kept for
 * the next frame, so a few rounds a frame are enough to settle.
 * @param options - The rig, the instrument, the arm and its hints
 * @returns The solver for that hand
 */
const createHandSolver = (options: HandSolverOptions): HandSolver => {
  const {
    model,
    instrument,
    side,
    handBoneName,
    pole,
    handDirection,
    curlDirection,
    wristOffset,
    knuckleOffset
  } = options
  const arm = findChain(model, handBoneName)
  const directionBone = findBone(model, `mixamorig${side}Hand${HAND_DIRECTION_BONE}`)
  const fingers = new Map(
    HAND_DIGITS.map((finger) => [finger, findFinger(model, side, finger)] as const)
  )
  const aimHand = createHandAimer(
    arm.end,
    directionBone,
    fingers.get(HAND_DIRECTION_BONE_FINGER)?.tip ?? directionBone
  )
  // Pre-allocated: written every frame, and the loop allocates nothing.
  const wristWorld = new THREE.Vector3()
  const poleWorld = new THREE.Vector3()
  const pointWorld = new THREE.Vector3()
  const desiredDirection = new THREE.Vector3()
  const desiredCurl = new THREE.Vector3()
  const tipLocal = new THREE.Vector3()
  const landingPoint = new THREE.Vector3()

  /** Points the fingers' way on the instrument, then rolls the hand until they curl the right way. */
  const turnHand = (): void => {
    aimHand(
      desiredDirection.copy(handDirection).transformDirection(instrument.group.matrixWorld),
      desiredCurl.copy(curlDirection).transformDirection(instrument.group.matrixWorld)
    )
  }

  const aimFingers = (targets: readonly FingerTarget[]): void =>
    targets.forEach(({ finger, point }) => {
      const chain = fingers.get(finger)
      if (!chain) return
      ikSolveOneBoneAim(
        chain.base,
        chain.tip,
        instrument.group.localToWorld(pointWorld.copy(point))
      )
      chain.base.updateMatrixWorld(true)
    })

  const place = (lead: FingerTarget, targets: readonly FingerTarget[]): void => {
    fingers.forEach((chain) => chain.base.quaternion.copy(chain.posedQuaternion))
    const leadChain = fingers.get(lead.finger)
    if (!leadChain) return
    const landingJoint = knuckleOffset ? leadChain.base : leadChain.tip
    landingPoint.copy(lead.point)
    if (knuckleOffset) landingPoint.add(knuckleOffset)
    poleWorld.copy(model.position).add(pole)
    Array.from({ length: FINGERTIP_SOLVE_ROUNDS }).forEach(() => {
      instrument.group.localToWorld(wristWorld.copy(landingPoint).add(wristOffset))
      ikSolveTwoBoneChain(arm, wristWorld, poleWorld)
      arm.root.updateMatrixWorld(true)
      turnHand()
      instrument.group.worldToLocal(landingJoint.getWorldPosition(tipLocal))
      wristOffset
        .add(tipLocal.subVectors(landingPoint, tipLocal))
        .clampLength(0, WRIST_OFFSET_LIMIT)
    })
    // Aimed only once the wrist has settled: aiming inside the rounds would let the finger
    // absorb the whole miss and leave the wrist wherever it started.
    aimFingers(targets)
  }

  return { place }
}

/**
 * Builds the two hand solvers: the left hand frets, the right hand plucks or picks, each with its
 * elbow hint, how its hand is turned and where its wrist first hangs.
 * @param model - The character
 * @param instrument - The instrument it plays
 * @param spec - The instrument's grips
 * @param characterHeight - The character's height in world units
 * @returns The fretting and the plucking hand
 */
const createHandSolvers = (
  model: THREE.Object3D,
  instrument: StringedInstrument,
  spec: StringedInstrumentSpec,
  characterHeight: number
): { fretHand: HandSolver; pluckHand: HandSolver } => ({
  fretHand: createHandSolver({
    model,
    instrument,
    side: 'Left',
    handBoneName: LEFT_HAND_BONE,
    pole: new THREE.Vector3(...LEFT_ELBOW_POLE).multiplyScalar(characterHeight),
    handDirection: new THREE.Vector3(...FRET_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...FRET_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...spec.hands.fretWristOffset),
    knuckleOffset: new THREE.Vector3(...spec.hands.fretKnuckleOffset)
  }),
  pluckHand: createHandSolver({
    model,
    instrument,
    side: 'Right',
    handBoneName: RIGHT_HAND_BONE,
    pole: new THREE.Vector3(...RIGHT_ELBOW_POLE).multiplyScalar(characterHeight),
    handDirection: new THREE.Vector3(...PLUCK_HAND_DIRECTION).normalize(),
    curlDirection: new THREE.Vector3(...PLUCK_CURL_DIRECTION).normalize(),
    wristOffset: new THREE.Vector3(...spec.hands.pluckWristOffset)
  })
})

/** The character's rig, posed every frame to play whatever instrument notes are sounding. */
export type StringPlayerRig = {
  /**
   * Poses the character for one frame.
   * @param notes - The notes the instrument plays now, lowest first
   * @param accent - How hard the whole mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   * @param isWaiting - Whether the song is still loading, which holds the waiting pose
   */
  update: (
    notes: readonly SoundingNote[],
    accent: number,
    delta: number,
    isWaiting: boolean
  ) => void
}

const smoothstep = (value: number): number => {
  const clamped = Math.min(1, Math.max(0, value))
  return clamped * clamped * (3 - 2 * clamped)
}

/**
 * How far a pick stroke has come, eased so it starts and ends gently.
 * @param rawProgress - How far through the stroke's share of the note, from 0 to 1
 * @returns The eased progress, from 0 to 1
 */
const strokeProgress = (rawProgress: number): number => smoothstep(rawProgress)

/** The stroke is done this far through it, and the pick lifts off over the rest. */
const STROKE_DONE = 0.85

/**
 * Lifts the pick off the strings only once its stroke is done.
 * @param stroke - The eased progress of the stroke, from 0 to 1
 * @returns How far the pick hovers, from 0 on the strings to 1 fully lifted
 */
const hoverAfterStroke = (stroke: number): number =>
  smoothstep((stroke - STROKE_DONE) / (1 - STROKE_DONE))

/**
 * Writes where a strum starts and ends: across the lowest to the highest string the chord uses,
 * or a short stroke across the one string when a single note sounds.
 * @param instrument - The instrument
 * @param positions - Every sounding note's string and fret
 * @param fallbackString - The string to strum when nothing sounds
 * @param start - Written with the lowest string's point
 * @param end - Written with the highest string's point
 */
const writeStrumEnds = (
  instrument: StringedInstrument,
  positions: readonly FretPosition[],
  fallbackString: number,
  start: THREE.Vector3,
  end: THREE.Vector3
): void => {
  const strings = positions.map(({ stringIndex }) => stringIndex)
  const lowest = strings.length > 0 ? Math.min(...strings) : fallbackString
  const highest = strings.length > 0 ? Math.max(...strings) : fallbackString
  const reach = lowest === highest ? PLUCK_DEPTH : 0
  instrument.pluckPoint(lowest, start)
  instrument.pluckPoint(highest, end)
  start.y += reach
  end.y -= reach
}

const pluckSweep = (progress: number): number =>
  progress < PLUCK_STROKE_FRACTION ? (2 * progress) / PLUCK_STROKE_FRACTION - 1 : 1

/**
 * Straps the instrument to a Mixamo character and drives its skeleton from the notes. The left hand
 * frets one finger per fret, each pressing fingertip on its own string at its fret; the right
 * hand alternates index and middle, each stroke sweeping the fingertip across the string; the
 * head and upper spine nod to the whole mix, hardest on the kick.
 * @param model - The character, in the scene at its final scale
 * @param instrument - The bass or guitar it plays
 * @param spec - The instrument's tuning, size and grips
 * @param nodStyle - How this player moves their head and body to the music
 * @returns The rig to update every frame
 */
export const createStringPlayerRig = (
  model: THREE.Object3D,
  instrument: StringedInstrument,
  spec: StringedInstrumentSpec,
  nodStyle: NodStyle
): StringPlayerRig => {
  const characterHeight = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()).y
  const bones = readBones(model)
  shortenFingers(model)
  const restQuaternions = new Map(bones.map((bone) => [bone.name, bone.quaternion.clone()]))
  applyHandPose(bones, 'Left', spec.hands.fretPose, restQuaternions)
  applyHandPose(bones, 'Right', spec.hands.pluckPose, restQuaternions)
  const heldPick = spec.hands.usesPick ? holdPick(model, characterHeight) : null
  strapInstrument(model, instrument, spec.lengthToHeight, characterHeight)

  const { fretHand, pluckHand } = createHandSolvers(model, instrument, spec, characterHeight)
  const waitingPose = createWaitingPose({ model, bones, restQuaternions, characterHeight })

  // Pre-allocated: written every frame, and the loop allocates nothing.
  const fretTargets: FingerTarget[] = FINGER_NAMES.map((finger) => ({
    finger,
    point: new THREE.Vector3()
  }))
  const fretGoals = FINGER_NAMES.map(() => new THREE.Vector3())
  const thumbTarget: FingerTarget = { finger: 'Thumb', point: new THREE.Vector3() }
  const fretLead: FingerTarget = { finger: 'Index', point: new THREE.Vector3() }
  const fretLeadGoal = new THREE.Vector3()
  const pluckTargets: FingerTarget[] = PLUCK_FINGERS.map((finger) => ({
    finger,
    point: new THREE.Vector3()
  }))
  const strumTargets: FingerTarget[] = [
    { finger: 'Index', point: new THREE.Vector3() },
    { finger: 'Thumb', point: new THREE.Vector3() }
  ]
  const strumStart = new THREE.Vector3()
  const strumEnd = new THREE.Vector3()
  const thumbOverPick = new THREE.Vector3(...THUMB_OVER_PICK)
  const stringMaterials = instrument.strings.map(
    (string) => string.material as THREE.MeshBasicMaterial
  )

  let fingering: Fingering = { anchorFret: 1, positions: [], presses: [] }
  let pluckedString = 0
  let pluckingSlot = 0
  let isDownStroke = false
  let secondsSinceOnset = Number.POSITIVE_INFINITY
  let previousProgress = 1
  const upperBodyNod = createUpperBodyNod(model, nodStyle)
  const legBounce = createLegBounce(model)

  instrument.fretPoint({ stringIndex: 0, fret: fingering.anchorFret }, fretLead.point)

  /**
   * Nods the head, sways the upper spine and bends the knees with the mix, through the smooth,
   * normalized follower.
   * @param accent - How hard the mix hit since the last frame, from 0 to 1
   * @param delta - Seconds since the last frame
   */
  const nodToAudio = (accent: number, delta: number): void => {
    legBounce.bend(upperBodyNod.step(accent, delta) * nodStyle.knees)
  }

  /**
   * One finger per fret: each finger either presses its note or rests lightly on the lead string
   * at its own fret, so the whole hand spans the four frets above the anchor with every fingertip
   * on the strings. The pressing finger comes down from a lift at the start of its note and
   * lifts at the end; every fingertip eases toward its spot rather than jumping.
   * @param leadStringIndex - The string the lead finger plays, which idle fingers rest on
   * @param note - The lowest note sounding, if any
   * @param delta - Seconds since the last frame
   */
  const placeFretFingers = (
    leadStringIndex: number,
    note: SoundingNote | undefined,
    delta: number
  ): void => {
    const pressLift = note ? FRET_PRESS_LIFT * fretPressLift(note.progress) : FRET_PRESS_LIFT
    const ease = 1 - Math.exp(-FRET_FINGER_SPEED * delta)
    fretTargets.forEach((target, slot) => {
      const goal = fretGoals[slot]
      const press = fingering.presses.find(({ finger }) => finger === target.finger)
      if (press) {
        instrument.fretPoint(press, goal)
        goal.setZ(goal.z + pressLift)
      } else {
        instrument.fretPoint(
          { stringIndex: leadStringIndex, fret: fingering.anchorFret + slot },
          goal
        )
        goal.setZ(goal.z + FRET_REST_LIFT)
      }
      target.point.lerp(goal, ease)
    })
  }

  const playFrets = (note: SoundingNote | undefined, delta: number): void => {
    const [leadPress] = fingering.presses
    const leadStringIndex = leadPress?.stringIndex ?? pluckedString
    placeFretFingers(leadStringIndex, note, delta)
    fretLead.finger = leadPress?.finger ?? 'Index'
    fretLeadGoal.copy(fretGoals[FINGER_NAMES.indexOf(fretLead.finger)] ?? fretLeadGoal)
    fretLead.point.lerp(fretLeadGoal, 1 - Math.exp(-FRET_HAND_SPEED * delta))
    instrument.thumbPoint(fingering.anchorFret + THUMB_FRET_SLOT, thumbTarget.point)
    fretHand.place(fretLead, [
      ...fretTargets.map((target) => (target.finger === fretLead.finger ? fretLead : target)),
      thumbTarget
    ])
  }

  /**
   * The plucking finger sweeps across its string and comes to rest past it, toward the thumb;
   * the other hovers over the same string in its own lane, so the two never cross. Slow notes
   * are all played with the index; the middle only alternates in on fast ones.
   * @param note - The lowest note sounding, if any
   * @param isOnset - Whether that note started this frame, which starts a new stroke
   * @param delta - Seconds since the last frame
   */
  const playPluck = (note: SoundingNote | undefined, isOnset: boolean, delta: number): void => {
    secondsSinceOnset += delta
    if (isOnset) {
      pluckingSlot = choosePluckSlot(pluckingSlot, secondsSinceOnset)
      secondsSinceOnset = 0
    }
    pluckTargets.forEach((target, slot) => {
      instrument.pluckPoint(pluckedString, target.point)
      target.point.x += PLUCK_FINGER_LANES[slot] ?? 0
      if (slot === pluckingSlot) {
        target.point.y += PLUCK_DEPTH * (note ? pluckSweep(note.progress) : 1)
        return
      }
      target.point.z += PLUCK_HOVER_LIFT
    })
    pluckHand.place(pluckTargets[pluckingSlot], pluckTargets)
  }

  /**
   * The pick comes down across the strings the chord uses, lowest to highest, then back up on
   * the next chord, each stroke taking the first part of the note, and hovers over the last
   * string it reached until the next. A single note is picked with a short stroke across its
   * string. The thumb sits on top of the pick.
   * @param note - The lowest note sounding, if any
   * @param isOnset - Whether that note started this frame, which starts the next stroke
   */
  const playStrum = (note: SoundingNote | undefined, isOnset: boolean): void => {
    if (isOnset) isDownStroke = !isDownStroke
    writeStrumEnds(instrument, fingering.positions, pluckedString, strumStart, strumEnd)
    const stroke = strokeProgress(note ? note.progress / STRUM_FRACTION : 1)
    const [from, to] = isDownStroke ? [strumStart, strumEnd] : [strumEnd, strumStart]
    strumTargets[0].point.lerpVectors(from, to, stroke)
    strumTargets[0].point.z += STRUM_HOVER_LIFT * hoverAfterStroke(stroke)
    strumTargets[1].point.copy(strumTargets[0].point).add(thumbOverPick)
    pluckHand.place(strumTargets[0], strumTargets)
    if (heldPick) layPickFlat(heldPick, instrument)
  }

  const update = (
    notes: readonly SoundingNote[],
    accent: number,
    delta: number,
    isWaiting: boolean
  ): void => {
    const [note] = notes
    const isOnset = note !== undefined && note.progress < previousProgress
    previousProgress = note ? note.progress : 1
    nodToAudio(accent, delta)
    if (note) {
      fingering = fingeringForNotes(
        notes.map(({ midiNote }) => midiNote),
        spec.openStringNotes,
        fingering.anchorFret
      )
      pluckedString = fingering.positions[0]?.stringIndex ?? pluckedString
    }
    stringMaterials.forEach((material, stringIndex) =>
      material.color.setHex(
        note && fingering.positions.some((position) => position.stringIndex === stringIndex)
          ? INSTRUMENT_COLORS.activeString
          : INSTRUMENT_COLORS.string
      )
    )
    model.updateMatrixWorld(true)
    waitingPose.restore()
    playFrets(note, delta)
    if (spec.hands.usesPick) playStrum(note, isOnset)
    else playPluck(note, isOnset, delta)
    waitingPose.blend(isWaiting, delta)
  }

  return { update }
}
