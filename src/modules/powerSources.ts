import { aggregateLegacyBonuses, emptyLegacyBonuses } from './legacyPrestige'
import { derive, type Ranks } from '../game/sim/derive'
import { session } from '../game/session'

export type PowerSourceSplit = {
  legacy: number
  crowns: number
  shop: number
  total: number
}

/**
 * Approximate combat power attribution across Legacy flats, Crown Tree, and shop levels.
 * Uses tap damage + tower DPS as a shared power currency.
 */
export function powerSourceSplit(
  meta: Ranks = session.save?.data.ranks ?? {},
  levels: Ranks = {},
  stages: Record<string, number> = session.save?.data.legacyStages ?? { legacy_heart: 1 },
): PowerSourceSplit {
  const score = (d: { tapDamage: { toNumber: () => number }; towerDps: number }) =>
    Math.max(0, d.tapDamage.toNumber()) + Math.max(0, d.towerDps)

  const none = emptyLegacyBonuses()
  const leg = aggregateLegacyBonuses(stages)
  const base = score(derive({}, {}, undefined, [], { legacy: none }))
  const withLegacy = score(derive({}, {}, undefined, [], { legacy: leg }))
  const withCrowns = score(derive(meta, {}, undefined, [], { legacy: leg }))
  const withShop = score(derive(meta, levels, undefined, [], { legacy: leg }))

  const legacy = Math.max(0, withLegacy - base)
  const crowns = Math.max(0, withCrowns - withLegacy)
  const shop = Math.max(0, withShop - withCrowns)
  const hasLegacy = Object.keys(stages).some((id) => id !== 'legacy_heart' && (stages[id] ?? 0) > 0)
  const legacyAdj = hasLegacy && legacy <= 0 ? 0.01 : legacy
  const total = legacyAdj + crowns + shop
  if (total <= 0) return { legacy: 0, crowns: 0, shop: 0, total: 0 }
  return { legacy: legacyAdj, crowns, shop, total }
}

export function powerSourcePercents(split: PowerSourceSplit): { L: number; C: number; S: number } {
  if (split.total <= 0) return { L: 0, C: 0, S: 0 }
  const L = Math.round((split.legacy / split.total) * 100)
  const C = Math.round((split.crowns / split.total) * 100)
  const S = Math.max(0, 100 - L - C)
  return { L, C, S }
}
