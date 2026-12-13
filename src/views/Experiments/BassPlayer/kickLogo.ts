import * as THREE from 'three'
import { KICK_LOGO } from './config'

const CANVAS_SIZE = 1024
const RING_WIDTH = 34
const RING_INSET = 40
const OUTLINE_WIDTH = 14
const SHADOW_BLUR = 8
const SHADOW_OFFSET = 5

/**
 * Draws one letter on the arch: turned to stand on the circle, upright at the top.
 * @param context - The canvas
 * @param letter - The letter
 * @param angle - Where on the circle, in radians, from the top
 */
const drawLetterOnArch = (
  context: CanvasRenderingContext2D,
  letter: string,
  angle: number
): void => {
  context.save()
  context.translate(CANVAS_SIZE / 2, CANVAS_SIZE / 2)
  context.rotate(angle)
  context.translate(0, -KICK_LOGO.arcRadius)
  context.transform(1, 0, KICK_LOGO.uprightShear, 1, 0, 0)
  context.strokeText(letter, 0, 0)
  context.fillText(letter, 0, 0)
  context.restore()
}

/**
 * Draws the kick head: a cream head with a red ring and the band name arched across it, each
 * letter turned to follow the curve and spaced by its own width.
 * @returns The canvas to use as the head's texture
 */
const drawKickHead = (): HTMLCanvasElement => {
  const canvas = document.createElement('canvas')
  canvas.width = CANVAS_SIZE
  canvas.height = CANVAS_SIZE
  const context = canvas.getContext('2d')
  if (!context) return canvas
  context.fillStyle = KICK_LOGO.headColor
  context.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)
  context.strokeStyle = KICK_LOGO.ringColor
  context.lineWidth = RING_WIDTH
  context.beginPath()
  context.arc(CANVAS_SIZE / 2, CANVAS_SIZE / 2, CANVAS_SIZE / 2 - RING_INSET, 0, Math.PI * 2)
  context.stroke()
  context.font = KICK_LOGO.font
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.lineJoin = 'round'
  context.lineWidth = OUTLINE_WIDTH
  context.strokeStyle = KICK_LOGO.outlineColor
  context.fillStyle = KICK_LOGO.letterColor
  context.shadowColor = 'rgba(0, 0, 0, 0.3)'
  context.shadowBlur = SHADOW_BLUR
  context.shadowOffsetY = SHADOW_OFFSET
  const letters = [...KICK_LOGO.text]
  const spans = letters.map(
    (letter) => (context.measureText(letter).width * KICK_LOGO.letterSpacing) / KICK_LOGO.arcRadius
  )
  const total = spans.reduce((sum, span) => sum + span, 0)
  const centres = spans.map(
    (span, index) => spans.slice(0, index).reduce((sum, before) => sum + before, 0) + span / 2
  )
  letters.forEach((letter, index) => drawLetterOnArch(context, letter, centres[index] - total / 2))
  return canvas
}

/**
 * Builds the kick drum's front head carrying the band name.
 * @param radius - The head's radius, in the kick's own units
 * @returns The head, a disc facing along +z, and its texture to free
 */
export const buildKickLogoHead = (radius: number): { head: THREE.Mesh; texture: THREE.Texture } => {
  const texture = new THREE.CanvasTexture(drawKickHead())
  texture.colorSpace = THREE.SRGBColorSpace
  const head = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 48),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6 })
  )
  head.name = 'kick-logo'
  return { head, texture }
}
