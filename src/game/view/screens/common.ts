import type Phaser from 'phaser'
import type { RunSim } from '../../sim/sim'
import type { PointerUi } from '../ui'

/** Everything a screen drawer needs. Screens redraw from scratch (root.removeAll + ui.clear by the owner). */
export type ScreenCtx = {
  scene: Phaser.Scene
  root: Phaser.GameObjects.Container
  ui: PointerUi
  sim: RunSim | null
  /** Re-render the current screen (after a purchase, toggle, etc.). */
  redraw: () => void
  /** Close this screen (back to the menu / shop / game). */
  close: () => void
}

export function fmtTime(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${m}m`
  return `${m}m ${s % 60}s`
}
