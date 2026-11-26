import type Phaser from 'phaser'
import { INTERNAL_HEIGHT, INTERNAL_WIDTH } from '../config'
import { readSettings } from '../../modules/settings'

export function computeDisplayScale(
  viewW: number,
  viewH: number,
  preference: 'auto' | 1 | 2 | 3 | 4 = 'auto',
): { scale: number; integer: boolean } {
  if (viewW <= 0 || viewH <= 0) return { scale: 1, integer: true }
  const fit = Math.min(viewW / INTERNAL_WIDTH, viewH / INTERNAL_HEIGHT)
  const fitted = Math.floor(fit)
  if (preference !== 'auto') {
    const chosen = Math.min(preference, Math.max(1, fitted || 1))
    if (fitted >= 1) return { scale: chosen, integer: true }
  }
  if (fitted >= 1) return { scale: fitted, integer: true }
  return { scale: fit, integer: false }
}

export function layoutCanvas(game: Phaser.Game): void {
  const { scale } = computeDisplayScale(window.innerWidth, window.innerHeight, readSettings().displayScale)
  const cssW = Math.max(1, Math.round(INTERNAL_WIDTH * scale))
  const cssH = Math.max(1, Math.round(INTERNAL_HEIGHT * scale))
  const canvas = game.canvas
  canvas.style.width = `${cssW}px`
  canvas.style.height = `${cssH}px`
  canvas.style.imageRendering = 'pixelated'
  const root = document.getElementById('game-root')
  if (root) {
    root.style.width = `${cssW}px`
    root.style.height = `${cssH}px`
  }
  const rect = canvas.getBoundingClientRect()
  if (rect.width < 2 || rect.height < 2) return
  game.scale.canvasBounds.setTo(rect.left, rect.top, rect.width, rect.height)
  game.scale.displayScale.set(game.scale.baseSize.width / rect.width, game.scale.baseSize.height / rect.height)
}
