import * as THREE from 'three'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { BoneGizmoMode } from './types'

const GIZMO_SIZE = 0.7

export interface BoneGizmo {
  /** Hang the gizmo on a bone, or take it off with undefined. */
  attach: (bone: THREE.Bone | undefined) => void
  setMode: (mode: BoneGizmoMode) => void
  setCamera: (camera: THREE.Camera) => void
  /** Whether the pointer is over a handle, so the marker picking underneath should stand down. */
  isHandleUnderPointer: () => boolean
  dispose: () => void
}

/**
 * Rotation rings and move arrows on the selected bone, dragged straight on the canvas.
 * Rotation works in the bone's own axes, so a twist stays a twist however the arm is posed. The
 * orbit camera is held still while a handle drags, or the view would swing with it.
 * @param options The scene to draw in, the camera and canvas it reads, the orbit to pause, and
 *   what to run after each drag step
 * @returns The gizmo's controls
 */
export const createBoneGizmo = (options: {
  scene: THREE.Scene
  camera: THREE.Camera
  domElement: HTMLElement
  orbit: OrbitControls | null
  onChange: (bone: THREE.Object3D) => void
}): BoneGizmo => {
  const { scene, camera, domElement, orbit, onChange } = options
  const controls = new TransformControls(camera, domElement)
  const helper = controls.getHelper()
  controls.setSize(GIZMO_SIZE)
  controls.setSpace('local')
  helper.visible = false
  scene.add(helper)
  controls.addEventListener('dragging-changed', (event) => {
    if (orbit) orbit.enabled = !event.value
  })
  controls.addEventListener('objectChange', () => {
    if (controls.object) onChange(controls.object)
  })

  return {
    attach: (bone) => {
      if (bone) controls.attach(bone)
      else controls.detach()
      helper.visible = !!bone
    },
    setMode: (mode) => {
      controls.enabled = mode !== 'off'
      helper.visible = mode !== 'off' && !!controls.object
      if (mode !== 'off') controls.setMode(mode)
    },
    setCamera: (nextCamera) => {
      controls.camera = nextCamera
    },
    isHandleUnderPointer: () => controls.axis !== null,
    dispose: () => {
      scene.remove(helper)
      controls.dispose()
    }
  }
}
