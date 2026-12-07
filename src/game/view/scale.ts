import type Phaser from 'phaser'
import { INTERNAL_HEIGHT, INTERNAL_WIDTH } from '../config'
import { readSettings, type ResolutionChoice } from '../../modules/settings'

/** Parse settings resolution into CSS pixels. */
export function resolutionPixels(choice: ResolutionChoice): { w: number; h: number } {
  const [w, h] = choice.split('x').map(Number)
  return { w: w || 1280, h: h || 720 }
}

/**
 * Crisp display scale for the fixed 640×360 buffer.
 * Prefer integer nearest-neighbor zoom so 720p–4K never soft-stretch the pixel art.
 * When the window is smaller than 1×, fall back to a fit scale (still CSS pixelated).
 */
export function computeDisplayScale(
  viewW: number,
  viewH: number,
  preference: 'auto' | 1 | 2 | 3 | 4 = 'auto',
  resolution?: ResolutionChoice,
): { scale: number; integer: boolean; cssW: number; cssH: number } {
  if (viewW <= 0 || viewH <= 0) {
    return { scale: 1, integer: true, cssW: INTERNAL_WIDTH, cssH: INTERNAL_HEIGHT }
  }

  // Desktop resolution choice: pick the largest integer zoom that fits inside the chosen panel.
  if (resolution && preference === 'auto') {
    const target = resolutionPixels(resolution)
    const fit = Math.min(target.w / INTERNAL_WIDTH, target.h / INTERNAL_HEIGHT, viewW / INTERNAL_WIDTH, viewH / INTERNAL_HEIGHT)
    const fitted = Math.max(1, Math.floor(fit))
    return {
      scale: fitted,
      integer: true,
      cssW: INTERNAL_WIDTH * fitted,
      cssH: INTERNAL_HEIGHT * fitted,
    }
  }

  const fit = Math.min(viewW / INTERNAL_WIDTH, viewH / INTERNAL_HEIGHT)
  const fitted = Math.floor(fit)
  if (preference !== 'auto') {
    const chosen = Math.min(preference, Math.max(1, fitted || 1))
    if (fitted >= 1) {
      return { scale: chosen, integer: true, cssW: INTERNAL_WIDTH * chosen, cssH: INTERNAL_HEIGHT * chosen }
    }
  }
  if (fitted >= 1) {
    return { scale: fitted, integer: true, cssW: INTERNAL_WIDTH * fitted, cssH: INTERNAL_HEIGHT * fitted }
  }
  // Sub-1×: fit the window without fractional blur on the buffer (CSS still pixelated).
  return {
    scale: fit,
    integer: false,
    cssW: Math.max(1, Math.round(INTERNAL_WIDTH * fit)),
    cssH: Math.max(1, Math.round(INTERNAL_HEIGHT * fit)),
  }
}

export function layoutCanvas(game: Phaser.Game): void {
  const settings = readSettings()
  const { scale, cssW, cssH } = computeDisplayScale(
    window.innerWidth,
    window.innerHeight,
    settings.displayScale,
    settings.resolution,
  )
  const canvas = game.canvas
  canvas.style.width = `${cssW}px`
  canvas.style.height = `${cssH}px`
  canvas.style.imageRendering = 'pixelated'
  ;(canvas.style as CSSStyleDeclaration & { msInterpolationMode?: string }).msInterpolationMode = 'nearest-neighbor'
  const root = document.getElementById('game-root')
  if (root) {
    root.style.width = `${cssW}px`
    root.style.height = `${cssH}px`
  }
  // Keep the WebGL/canvas buffer locked to internal resolution (never upscale the framebuffer).
  if (game.scale.width !== INTERNAL_WIDTH || game.scale.height !== INTERNAL_HEIGHT) {
    game.scale.resize(INTERNAL_WIDTH, INTERNAL_HEIGHT)
  }
  const rect = canvas.getBoundingClientRect()
  if (rect.width < 2 || rect.height < 2) return
  game.scale.canvasBounds.setTo(rect.left, rect.top, rect.width, rect.height)
  game.scale.displayScale.set(game.scale.baseSize.width / rect.width, game.scale.baseSize.height / rect.height)
  void scale
}
