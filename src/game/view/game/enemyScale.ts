/** Historical display multiplier tuned against 24×24 grunt cells. */
export const ENEMY_SCALE_BASE = 1.35

/** Design cell size that ENEMY_SCALE_BASE was authored against. */
export const ENEMY_DESIGN_CELL = 24

/**
 * Display scale after the 32×32 redraw pass.
 * 24-cell art keeps the old 1.35 footprint; 32-cell art is normalized so it
 * doesn't balloon vs the keep; 48-cell bosses stay imposing at base scale.
 */
export function enemyVisualScale(frameWidth: number, frameHeight = frameWidth): number {
  const cell = Math.max(1, frameWidth, frameHeight)
  if (cell <= ENEMY_DESIGN_CELL) return ENEMY_SCALE_BASE
  if (cell >= 48) return ENEMY_SCALE_BASE
  return ENEMY_SCALE_BASE * (ENEMY_DESIGN_CELL / cell)
}
