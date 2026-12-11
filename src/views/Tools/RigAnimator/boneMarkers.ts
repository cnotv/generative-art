import * as THREE from 'three'
import {
  BONE_MARKER_COLOR_DEFAULT,
  BONE_MARKER_COLOR_SELECTED,
  BONE_MARKER_COLOR_LINE,
  BONE_MARKER_DEPTH_FALLOFF,
  BONE_MARKER_HIT_RADIUS_MULTIPLIER,
  BONE_MARKER_MIN_SCALE,
  BONE_MARKER_RADIUS_FRACTION
} from './config'

const MARKER_NAME_PREFIX = 'bone-marker:'
const MARKER_SEGMENTS = 8
/** Each marker's line to its parent bone, so showing and hiding a marker takes its line along. */
const lineOfMarker = new WeakMap<THREE.Mesh, THREE.Line>()

/**
 * How far the rig's bones spread in world space, so markers and the position panel field can
 * scale to match any model.
 * @param bones The rig's bones, with up-to-date world matrices
 * @returns The length of the bones' bounding box diagonal.
 */
export const computeRigDiagonal = (bones: THREE.Bone[]): number => {
  const box = new THREE.Box3()
  bones.forEach((bone) => box.expandByPoint(bone.getWorldPosition(new THREE.Vector3())))
  return box.getSize(new THREE.Vector3()).length()
}

/**
 * How many Bone ancestors sit between this bone and the skeleton's root (root itself is 0).
 * @param bone The bone.
 * @returns Its depth in the hierarchy.
 */
const boneDepth = (bone: THREE.Bone): number =>
  bone.parent instanceof THREE.Bone ? boneDepth(bone.parent) + 1 : 0

/**
 * Draw the bone as a line from its parent's joint to its own. It hangs off the parent so it
 * follows the pose, and ends at the bone's local offset, which a rotation never changes.
 * @param bone The bone to connect
 * @param marker The bone's marker, which the line is kept with
 */
const addLineToParent = (bone: THREE.Bone, marker: THREE.Mesh): void => {
  if (!(bone.parent instanceof THREE.Bone)) return
  const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), bone.position])
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({ color: BONE_MARKER_COLOR_LINE, depthTest: false })
  )
  line.name = `bone-line:${bone.name}`
  line.renderOrder = 998
  bone.parent.add(line)
  lineOfMarker.set(marker, line)
}

/**
 * Show or hide every marker together with its line to the parent bone.
 * @param markers The rig's bone markers
 * @param visible Whether they render
 */
export const setBoneMarkersVisible = (markers: THREE.Mesh[], visible: boolean): void => {
  markers.forEach((marker) => {
    marker.visible = visible
    const line = lineOfMarker.get(marker)
    if (line) line.visible = visible
  })
}

/**
 * Resize how the markers are drawn. Picking ignores it: a pointer still hits a marker within the
 * same reach as at normal size, so a small drawing stays easy to grab.
 * @param markers The rig's bone markers
 * @param size Multiplier on the drawn radius
 */
export const setBoneMarkerSize = (markers: THREE.Mesh[], size: number): void => {
  markers.forEach((marker) => marker.scale.setScalar(size))
}

/**
 * Add a small clickable marker to every bone, parented to the bone itself so it tracks the
 * bone's pose automatically without any per-frame syncing. Sized as a fraction of the rig's
 * own spread so it reads at any model scale, and shrinking with hierarchy depth so a root
 * joint reads larger than the fingertip several bones below it.
 * @param bones The rig's bones to mark, with up-to-date world matrices
 * @returns The created markers, in the same order as the bones
 */
export const createBoneMarkers = (bones: THREE.Bone[]): THREE.Mesh[] => {
  const baseRadius = computeRigDiagonal(bones) * BONE_MARKER_RADIUS_FRACTION

  return bones.map((bone) => {
    const depthScale = Math.max(BONE_MARKER_MIN_SCALE, BONE_MARKER_DEPTH_FALLOFF ** boneDepth(bone))
    const geometry = new THREE.SphereGeometry(
      baseRadius * depthScale,
      MARKER_SEGMENTS,
      MARKER_SEGMENTS
    )
    const material = new THREE.MeshBasicMaterial({
      color: BONE_MARKER_COLOR_DEFAULT,
      depthTest: false
    })
    const marker = new THREE.Mesh(geometry, material)
    marker.name = `${MARKER_NAME_PREFIX}${bone.name}`
    marker.renderOrder = 999
    bone.add(marker)
    addLineToParent(bone, marker)
    return marker
  })
}

/**
 * Recolour every marker so only the selected bone's marker stands out.
 * @param markers The rig's bone markers
 * @param selectedBoneName The bone currently selected, or an empty string for none
 */
export const highlightBoneMarker = (markers: THREE.Mesh[], selectedBoneName: string): void => {
  markers.forEach((marker) => {
    const material = marker.material as THREE.MeshBasicMaterial
    const isSelected = marker.name === `${MARKER_NAME_PREFIX}${selectedBoneName}`
    material.color.setHex(isSelected ? BONE_MARKER_COLOR_SELECTED : BONE_MARKER_COLOR_DEFAULT)
  })
}

/**
 * Resolve a pointer ray to the bone whose marker it passes closest to, within
 * `BONE_MARKER_HIT_RADIUS_MULTIPLIER` of that marker's drawn radius. Ranked by distance from the
 * ray rather than from the camera: where enlarged hit areas overlap, as across a hand, the
 * marker actually under the pointer wins instead of whichever neighbour sits nearer the lens.
 * @param markers The rig's bone markers
 * @param raycaster A raycaster already set from the pointer and camera
 * @returns The picked bone's name, or null when the ray passed outside every hit area
 */
export const pickBoneMarker = (
  markers: THREE.Mesh[],
  raycaster: THREE.Raycaster
): string | null => {
  const markerCentre = new THREE.Vector3()
  const markerScale = new THREE.Vector3()
  const closest = markers.reduce<{ name: string; distance: number } | null>((best, marker) => {
    marker.getWorldPosition(markerCentre)
    marker.getWorldScale(markerScale)
    const drawnRadius =
      ((marker.geometry as THREE.SphereGeometry).parameters.radius *
        Math.max(markerScale.x, markerScale.y, markerScale.z)) /
      marker.scale.x
    const distance = raycaster.ray.distanceToPoint(markerCentre)
    if (distance > drawnRadius * BONE_MARKER_HIT_RADIUS_MULTIPLIER) return best
    return best && best.distance <= distance ? best : { name: marker.name, distance }
  }, null)
  return closest ? closest.name.replace(MARKER_NAME_PREFIX, '') : null
}
