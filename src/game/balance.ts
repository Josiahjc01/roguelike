import { Big } from './num/Big'

/**
 * Phase 1 combat numbers.
 *
 * Tuned so a fresh first run — no meta ranks, tap upgrades only, about four
 * taps a second, and about nine seconds on each shop — loses the castle in
 * 5 to 7 minutes. Each later run that buys the next Keen Tap rank lasts 3 to
 * 4.5 minutes longer than the one before it. Wave HP and damage steps live
 * in src/modules/waveScaling.ts.
 * Numbers stay small: base tap is 3, crits start at 1.5x. See test/freshRun.test.ts.
 */

export const BASE_TAP = 3
export const BASE_HP = 56
export const BASE_CRIT = 0.04
export const BASE_CRIT_MULT = 1.5
export const CRIT_CAP = 0.4

/** Gold still climbs a little each wave. HP and damage steps are in waveScaling. */
export const GOLD_GROWTH = 0.05

export const ZONE_SLOW_CAP = 0.36
export const GLOBAL_SLOW_CAP = 0.12
export const SLOW_RADIUS = 120
export const LIGHTNING_INTERVAL = 4.6

export const SHOP_DWELL_S = 9.3
export const FRESH_TAP_MS = 250

export function waveScale(growth: number, wave: number): number {
  return 1 + Math.max(0, wave - 1) * growth
}

export function scaled(base: number, growth: number, wave: number): Big {
  return Big.from(base).times(waveScale(growth, wave)).max(1).round()
}

export function crownsFor(input: { clearedWaves: number; kills: number; bosses: number }): Big {
  const raw = input.clearedWaves * 4 + Math.floor(input.kills * 0.45) + input.bosses * 6
  return Big.from(Math.max(0, raw))
}

export function upgradeCost(baseCost: number, growth: number, level: number): Big {
  return Big.from(baseCost).times(Big.from(growth).pow(level)).max(1).round()
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

/** Speed multiplier after slows. Never drops below half, and fliers can ignore it. */
export function slowMultiplier(resist: number, globalSlow: number, zoneSlow: number, inZone: boolean): number {
  if (resist >= 1) return 1
  const raw = (globalSlow + (inZone ? zoneSlow : 0)) * (1 - resist)
  return 1 - clamp(raw, 0, 0.5)
}
