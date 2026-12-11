import * as THREE from 'three'
import { disposeObject } from '@webgamekit/threejs'
import { STAGE_LAMPS, STAGE_TRUSS_COLOR } from './config'

const ROUND_SEGMENTS = 20
const TRUSS_THICKNESS = 0.25
const TRUSS_OVERHANG = 1.5
/** Only every other lamp casts real light; the rest only glow, which keeps the shading cheap. */
const LIT_LAMP_EVERY = 2
const HOUSING_TAPER = 0.8
const LENS_TO_HOUSING = 0.85

/**
 * One stage lamp: a dark housing hung from the truss, a glowing gel, a soft beam falling forward
 * toward the stage, and on every other lamp a coloured point light that washes the floor.
 * @param x - Where it hangs along the truss
 * @param color - Its gel colour
 * @param index - Its place on the truss
 * @returns The lamp, hanging at the truss height
 */
const buildLamp = (x: number, color: number, index: number): THREE.Group => {
  const {
    y,
    z,
    housingRadius,
    housingLength,
    beamLength,
    beamRadius,
    beamOpacity,
    beamTilt,
    lightIntensity,
    lightDistance
  } = STAGE_LAMPS
  const lamp = new THREE.Group()
  lamp.position.set(x, y, z)
  lamp.rotation.x = -beamTilt

  const housingGeometry = new THREE.CylinderGeometry(
    housingRadius,
    housingRadius * HOUSING_TAPER,
    housingLength,
    ROUND_SEGMENTS
  )
  housingGeometry.translate(0, housingLength / 2, 0)
  const lensGeometry = new THREE.CircleGeometry(housingRadius * LENS_TO_HOUSING, ROUND_SEGMENTS)
  lensGeometry.rotateX(Math.PI / 2)
  const beamGeometry = new THREE.ConeGeometry(beamRadius, beamLength, ROUND_SEGMENTS, 1, true)
  beamGeometry.translate(0, -beamLength / 2, 0)

  lamp.add(
    new THREE.Mesh(housingGeometry, new THREE.MeshStandardMaterial({ color: STAGE_TRUSS_COLOR })),
    new THREE.Mesh(lensGeometry, new THREE.MeshBasicMaterial({ color })),
    new THREE.Mesh(
      beamGeometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: beamOpacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide
      })
    )
  )
  if (index % LIT_LAMP_EVERY === 0) {
    const light = new THREE.PointLight(color, lightIntensity, lightDistance)
    light.position.set(0, -beamLength / 2, 0)
    lamp.add(light)
  }
  return lamp
}

/**
 * Builds the lighting truss behind the player: a bar with a row of pastel stage lamps.
 * @returns The rig, and how to free it
 */
export const buildStageLamps = (): { group: THREE.Group; dispose: () => void } => {
  const { y, z, xs, colors, housingLength } = STAGE_LAMPS
  const group = new THREE.Group()
  group.name = 'stage-lamps'
  const span = Math.max(...xs) - Math.min(...xs) + TRUSS_OVERHANG * 2
  const truss = new THREE.Mesh(
    new THREE.BoxGeometry(span, TRUSS_THICKNESS, TRUSS_THICKNESS),
    new THREE.MeshStandardMaterial({ color: STAGE_TRUSS_COLOR })
  )
  truss.position.set(0, y + housingLength, z)
  group.add(truss, ...xs.map((x, index) => buildLamp(x, colors[index % colors.length], index)))
  return { group, dispose: () => disposeObject(group) }
}
