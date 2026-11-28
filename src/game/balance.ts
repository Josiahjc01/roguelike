import economyJson from './data/json/economy.json'
import { Big } from './num/Big'

export const BASE_TAP = economyJson.player.base_stats.tap_damage
export const BASE_HP = economyJson.player.base_stats.castle_hp
export const BASE_CRIT = economyJson.player.base_stats.crit_chance
export const BASE_CRIT_MULT = economyJson.player.base_stats.crit_mult
export const BASE_REPAIR_PCT = economyJson.player.base_stats.repair_pct
export const BASE_TOWER_DPS = economyJson.player.base_stats.tower_dps

export const CRIT_CAP = economyJson.caps.crit_chance.hard_cap
export const CRIT_MULT_CAP = economyJson.caps.crit_mult.hard_cap
export const MULTI_TAP_CAP = economyJson.caps.multi_tap_chance.hard_cap
export const ARMOR_PIERCE_CAP = economyJson.caps.armor_pierce.hard_cap
export const CASTLE_ARMOR_CAP = economyJson.caps.castle_armor_pct.hard_cap
export const MOAT_SLOW_CAP = economyJson.caps.moat_slow.hard_cap
export const AUTO_TAP_CAP = economyJson.caps.auto_tap_rate.hard_cap
export const LUCK_CAP = economyJson.caps.luck.hard_cap
export const MAX_TAPS_PER_SECOND = economyJson.tuning.maxTapsPerSecond
export const TAP_RATE_SOFT_CAP_START = economyJson.tuning.tapRateSoftCapStart
export const TAP_RATE_SOFT_CAP_FACTOR = economyJson.tuning.tapRateSoftCapFactor

export const SLOW_RADIUS = 120
export const LIGHTNING_INTERVAL = 4.6
export const SHOP_DWELL_S = 9.3
export const FRESH_TAP_MS = 200 // 5 taps/sec reference human

export type GrowthSegment = {
  from_wave: number
  growth: number
  growth_accel_per_wave?: number
}

export function evalPiecewiseGrowth(
  base: number,
  segments: GrowthSegment[],
  wave: number,
  bossEvery = 0,
  bossStep = 1,
): Big {
  let factor = 1
  for (let k = 2; k <= wave; k++) {
    let seg = segments[0]
    for (const s of segments) {
      if (s.from_wave <= k) seg = s
    }
    const accel = seg.growth_accel_per_wave ?? 0
    const g = seg.growth + accel * Math.max(0, k - seg.from_wave)
    factor *= g
    if (bossEvery > 0 && bossStep !== 1 && (k - 1) % bossEvery === 0) {
      factor *= bossStep
    }
  }
  return Big.from(base).times(factor).max(1).round()
}

export function crownsFor(input: { clearedWaves: number; bosses: number; crownMult?: number }): Big {
  const w = Math.max(0, input.clearedWaves)
  if (w <= 0 && input.bosses <= 0) return Big.zero
  const mult = input.crownMult ?? 1
  const raw = Math.floor(
    mult * (Math.pow(w / economyJson.prestige.divisor, economyJson.prestige.exponent) + input.bosses * economyJson.prestige.per_boss),
  )
  return Big.from(Math.max(0, raw))
}

export function upgradeCost(baseCost: number, growth: number, level: number): Big {
  return Big.from(baseCost).times(Big.from(growth).pow(level)).max(1).round()
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n))
}

export function applySoftHardCap(
  value: number,
  opts: { soft_cap?: number; soft_factor?: number; hard_cap?: number; hard_min?: number },
): number {
  let v = value
  if (opts.soft_cap !== undefined && opts.soft_factor !== undefined && v > opts.soft_cap) {
    v = opts.soft_cap + (v - opts.soft_cap) * opts.soft_factor
  }
  if (opts.hard_cap !== undefined) v = Math.min(opts.hard_cap, v)
  if (opts.hard_min !== undefined) v = Math.max(opts.hard_min, v)
  return v
}

/** Speed multiplier after slows. Never drops below half, and fliers can ignore it. */
export function slowMultiplier(resist: number, globalSlow: number, zoneSlow: number, inZone: boolean): number {
  if (resist >= 1) return 1
  const raw = (globalSlow + (inZone ? zoneSlow : 0)) * (1 - resist)
  return 1 - clamp(raw, 0, 0.5)
}
