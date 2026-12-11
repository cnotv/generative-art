import * as THREE from 'three'
import { disposeObject } from '@webgamekit/threejs'
import { STAGE_LAMP_AIM, STAGE_LAMP_SHAPE, STAGE_LAMPS, STAGE_TRUSS_COLOR } from './config'

const ROUND_SEGMENTS = 20
/** The beam is smooth shaded by angle, so it needs more sides than the lamp to hide its facets. */
const BEAM_SEGMENTS = 64
/** A cut tip rather than a point, so the sides never meet in one place. */
const BEAM_TOP_RADIUS = 0.02
/** Rings along the beam, so its fade in near the lens is smooth across vertices. */
const BEAM_HEIGHT_SEGMENTS = 8
const TRUSS_THICKNESS = 0.25
const TRUSS_OVERHANG = 1.5
const HOUSING_TAPER = 0.8
const LENS_TO_HOUSING = 0.85
/**
 * The lens sits this far below the housing's open end, in housing radii. In the same plane the
 * two fight over every pixel, which flickers as the lamp turns and is worst on a phone's shallower
 * depth buffer.
 */
const LENS_DROP = 0.04
/** The lamp model points its beam down its own negative y. */
const LAMP_FORWARD = new THREE.Vector3(0, -1, 0)

type StageLamp = {
  model: THREE.Group
  beam: THREE.Mesh
  light: THREE.SpotLight
  speed: readonly number[]
  phase: number
}

const housingMaterial = (): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color: STAGE_TRUSS_COLOR })

/**
 * A soft beam: brightest where the cone faces the viewer and fading to nothing toward its
 * silhouette, so it has no hard straight edge, and dimming from the lamp to the floor.
 */
const BEAM_VERTEX_SHADER = `
  varying float vAlongBeam;
  varying float vFacing;
  void main() {
    vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
    vec3 viewNormal = normalize(normalMatrix * normal);
    vFacing = abs(dot(viewNormal, normalize(-viewPosition.xyz)));
    vAlongBeam = -position.y;
    gl_Position = projectionMatrix * viewPosition;
  }
`
const BEAM_FRAGMENT_SHADER = `
  uniform vec3 color;
  uniform float opacity;
  varying float vAlongBeam;
  varying float vFacing;
  void main() {
    float edgeFade = pow(vFacing, 2.0);
    float lengthFade = pow(1.0 - clamp(vAlongBeam, 0.0, 1.0), 1.2);
    // The beam fades in just past the lens, so the cone's tip, where every side meets and the
    // facing swings round in a fan, never shows; it read as the lamp spinning.
    lengthFade *= smoothstep(0.0, 0.12, vAlongBeam);
    gl_FragColor = vec4(color, opacity * edgeFade * lengthFade);
  }
`

/**
 * A unit beam: a cone, its tip cut just short of a point, at the lamp and its base one unit down, one unit wide, scaled
 * each frame to reach the aim point at exactly the light's own spread.
 * @param color - The lamp's gel colour
 * @returns The beam mesh
 */
const buildBeam = (color: number): THREE.Mesh => {
  const geometry = new THREE.CylinderGeometry(
    BEAM_TOP_RADIUS,
    1,
    1,
    BEAM_SEGMENTS,
    BEAM_HEIGHT_SEGMENTS,
    true
  )
  geometry.translate(0, -1 / 2, 0)
  return new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color(color) },
        opacity: { value: STAGE_LAMP_SHAPE.beamOpacity }
      },
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  )
}

/**
 * One stage lamp: a housing and glowing gel, the beam it throws, and the real spotlight at its
 * lens that lights and shadows the stage.
 * @param lamp - Its place, gel, shadow and sweep
 * @param index - Its place in the rig, which names it
 * @returns The lamp
 */
const buildLamp = (lamp: (typeof STAGE_LAMPS)[number], index: number): StageLamp => {
  const { housingRadius, housingLength, angle, penumbra, intensity } = STAGE_LAMP_SHAPE
  const model = new THREE.Group()
  model.name = `stage-lamp-${index}`
  model.position.set(...(lamp.position as [number, number, number]))

  const housingGeometry = new THREE.CylinderGeometry(
    housingRadius,
    housingRadius * HOUSING_TAPER,
    housingLength,
    ROUND_SEGMENTS
  )
  housingGeometry.translate(0, housingLength / 2, 0)
  const lensGeometry = new THREE.CircleGeometry(housingRadius * LENS_TO_HOUSING, ROUND_SEGMENTS)
  lensGeometry.rotateX(Math.PI / 2)
  lensGeometry.translate(0, -housingRadius * LENS_DROP, 0)
  const beam = buildBeam(lamp.color)
  beam.visible = lamp.showBeam
  model.add(
    new THREE.Mesh(housingGeometry, housingMaterial()),
    new THREE.Mesh(lensGeometry, new THREE.MeshBasicMaterial({ color: lamp.color })),
    beam
  )

  const light = new THREE.SpotLight(lamp.color, intensity, 0, angle, penumbra, 0)
  light.position.copy(model.position)
  if (lamp.castShadow) {
    const { shadowMapSize, shadowNear, shadowFar, shadowBias, shadowNormalBias } = STAGE_LAMP_SHAPE
    light.castShadow = true
    light.shadow.mapSize.set(shadowMapSize, shadowMapSize)
    light.shadow.camera.near = shadowNear
    light.shadow.camera.far = shadowFar
    light.shadow.bias = shadowBias
    light.shadow.normalBias = shadowNormalBias
  }
  return { model, beam, light, speed: lamp.speed, phase: lamp.phase }
}

/**
 * A bar for each row of lamps, spanning the row with a little overhang.
 * @param lamps - Every lamp, grouped into rows by their height and depth
 * @returns One truss mesh per row
 */
const buildTrusses = (lamps: typeof STAGE_LAMPS): THREE.Mesh[] => {
  const rows = Object.values(Object.groupBy(lamps, ({ position: [, y, z] }) => `${y},${z}`)).filter(
    (row) => row !== undefined
  )
  return rows.map((row) => {
    const xs = row.map(({ position: [x] }) => x)
    const [, y, z] = row[0].position
    const truss = new THREE.Mesh(
      new THREE.BoxGeometry(
        Math.max(...xs) - Math.min(...xs) + TRUSS_OVERHANG * 2,
        TRUSS_THICKNESS,
        TRUSS_THICKNESS
      ),
      housingMaterial()
    )
    truss.position.set(0, y + STAGE_LAMP_SHAPE.housingLength, z)
    return truss
  })
}

/** The stage lamps: real spotlights with their models, each sweeping on its own. */
export type StageLamps = {
  group: THREE.Group
  /**
   * Sweeps every lamp for one frame: aims its light, turns its model and stretches its beam.
   * @param delta - Seconds since the last frame
   */
  update: (delta: number) => void
  dispose: () => void
}

/**
 * Builds the lighting trusses and their lamps.
 * @returns The rig, how to sweep it, and how to free it
 */
export const buildStageLamps = (): StageLamps => {
  const group = new THREE.Group()
  group.name = 'stage-lamps'
  const lamps = STAGE_LAMPS.map(buildLamp)
  group.add(
    ...buildTrusses(STAGE_LAMPS),
    ...lamps.flatMap(({ model, light }) => [model, light, light.target])
  )
  const [centerX, centerY, centerZ] = STAGE_LAMP_AIM.center
  const [wanderX, wanderZ] = STAGE_LAMP_AIM.wander
  const toTarget = new THREE.Vector3()
  const spread = Math.tan(STAGE_LAMP_SHAPE.angle)
  let seconds = 0

  const update = (delta: number): void => {
    seconds += delta
    lamps.forEach(({ model, beam, light, speed: [speedX, speedZ], phase }) => {
      light.target.position.set(
        centerX + wanderX * Math.sin(seconds * speedX + phase),
        centerY,
        centerZ + wanderZ * Math.cos(seconds * speedZ + phase)
      )
      toTarget.subVectors(light.target.position, model.position)
      const reach = toTarget.length()
      model.quaternion.setFromUnitVectors(LAMP_FORWARD, toTarget.normalize())
      beam.scale.set(reach * spread, reach, reach * spread)
    })
  }

  update(0)
  return {
    group,
    update,
    dispose: () => {
      lamps.forEach(({ light }) => light.shadow.dispose())
      disposeObject(group)
    }
  }
}
