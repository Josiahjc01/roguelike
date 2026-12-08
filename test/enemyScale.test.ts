import { describe, expect, it } from 'vitest'
import { enemyVisualScale, ENEMY_SCALE_BASE } from '../src/game/view/game/enemyScale'
import juice from '../src/game/data/juice.json'

describe('enemy visual scale after 32×32 standards', () => {
  it('keeps 24-cell and 48-cell footprints at the authored base', () => {
    expect(enemyVisualScale(24)).toBe(ENEMY_SCALE_BASE)
    expect(enemyVisualScale(48)).toBe(ENEMY_SCALE_BASE)
  })

  it('normalizes 32-cell redraws to the prior 24×1.35 display size', () => {
    expect(enemyVisualScale(32)).toBeCloseTo(ENEMY_SCALE_BASE * (24 / 32), 5)
    expect(32 * enemyVisualScale(32)).toBeCloseTo(24 * ENEMY_SCALE_BASE, 5)
  })

  it('ships snappier hit squash after the denser enemy redraw', () => {
    expect(juice.squash.durationMs).toBeLessThanOrEqual(60)
    expect(juice.squash.scaleX).toBeGreaterThanOrEqual(1.2)
    expect(juice.squash.scaleY).toBeLessThanOrEqual(0.82)
    expect(juice.comboFx.edgeAlpha).toBeGreaterThanOrEqual(0.14)
  })
})
