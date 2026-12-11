import { ref, type ShallowRef } from 'vue'
import type * as THREE from 'three'
import { setBoneMarkerSize, setBoneMarkersVisible } from './boneMarkers'

/**
 * Owns whether the rig's bone markers render, split out of `useRigModel` to stay under its
 * function-length lint cap. Markers are recreated on every model load and auto-rig, so
 * `applyCurrentVisibility` re-syncs a freshly created set to whatever was last chosen.
 * @param boneMarkers The rig's current bone markers
 * @returns Whether markers show, a setter, and applyCurrentVisibility.
 */
export const useRigBoneMarkerVisibility = (boneMarkers: ShallowRef<THREE.Mesh[]>) => {
  const areMarkersVisible = ref(true)
  const markerSize = ref(1)

  /** Re-applies the current visibility choice, for a freshly created set of markers. */
  const applyCurrentVisibility = (): void => {
    setBoneMarkersVisible(boneMarkers.value, areMarkersVisible.value)
    setBoneMarkerSize(boneMarkers.value, markerSize.value)
  }

  const setMarkerSize = (size: number): void => {
    markerSize.value = size
    setBoneMarkerSize(boneMarkers.value, size)
  }

  const setMarkersVisible = (visible: boolean): void => {
    areMarkersVisible.value = visible
    applyCurrentVisibility()
  }

  return { areMarkersVisible, setMarkersVisible, setMarkerSize, applyCurrentVisibility }
}
