import * as THREE from 'three'
import { disposeObject } from '@webgamekit/threejs'
import { BAND_BANNER } from './config'

const CANVAS_WIDTH = 2048
const RIBBON_MARGIN = 40
const RIBBON_RADIUS = 90
const OUTLINE_WIDTH = 18
const SHADOW_BLUR = 14
const SHADOW_OFFSET = 8

/**
 * Draws the banner: a rounded ribbon with the band name across it in a red script lettering with
 * a white outline, so it reads against the dark stage.
 * @returns The canvas to use as the banner's texture
 */
const drawBanner = (): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_WIDTH
  canvas.height = Math.round((CANVAS_WIDTH * BAND_BANNER.height) / BAND_BANNER.width)
  const context = canvas.getContext('2d')
  if (!context) return canvas
  context.fillStyle = BAND_BANNER.ribbonColor
  context.beginPath()
  context.roundRect(
    RIBBON_MARGIN,
    RIBBON_MARGIN,
    canvas.width - RIBBON_MARGIN * 2,
    canvas.height - RIBBON_MARGIN * 2,
    RIBBON_RADIUS
  )
  context.fill()
  context.font = BAND_BANNER.font
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.lineJoin = 'round'
  context.lineWidth = OUTLINE_WIDTH
  context.strokeStyle = BAND_BANNER.outlineColor
  context.shadowColor = 'rgba(0, 0, 0, 0.35)'
  context.shadowBlur = SHADOW_BLUR
  context.shadowOffsetY = SHADOW_OFFSET
  context.strokeText(BAND_BANNER.text, canvas.width / 2, canvas.height / 2)
  context.shadowColor = 'transparent'
  context.fillStyle = BAND_BANNER.letterColor
  context.fillText(BAND_BANNER.text, canvas.width / 2, canvas.height / 2)
  return canvas
}

/** The banner mesh, and how to free it. */
export type BandBanner = { mesh: THREE.Mesh; dispose: () => void }

/**
 * Builds the band's banner as a flat plane hung behind the stage. It ignores the lights and the
 * fog so the name stays readable whatever the stage lamps do.
 * @returns The banner
 */
export const buildBandBanner = (): BandBanner => {
  const texture = new THREE.CanvasTexture(drawBanner())
  texture.colorSpace = THREE.SRGBColorSpace
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(BAND_BANNER.width, BAND_BANNER.height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, fog: false, toneMapped: false })
  )
  mesh.name = 'band-banner'
  mesh.position.set(...BAND_BANNER.position)
  return {
    mesh,
    dispose: () => {
      texture.dispose()
      disposeObject(mesh)
    }
  }
}
