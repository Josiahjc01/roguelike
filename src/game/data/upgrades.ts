import tapUpgradesJson from './json/tap_upgrades.json'
import castleUpgradesJson from './json/castle_upgrades.json'
import type { Big } from '../num/Big'
import { mapRawEffect, type Effect } from './effects'
import { evalCurveCost, type CostCurve } from './meta'

export type UpgradeBranch = 'hands' | 'gate' | 'yard'

export type UpgradeDef = {
  id: string
  name: string
  blurb: string
  branch: UpgradeBranch
  baseCost: number
  growth: number
  costCurve: CostCurve
  maxLevel: number
  prereqs: Array<{ id: string; level: number }>
  effects: Effect[]
}

type RawUpgradeNode = {
  id: string
  name: string
  category: 'tap' | 'castle'
  description: string
  base_cost: number
  cost_curve: CostCurve
  max_level: number
  effect: {
    stat: string
    op: string
    base?: number
    per_level: { type?: string; params: { step?: number; cap?: number; ratio?: number } }
  }
  prereqs: Array<string | { id: string; level?: number }>
  tags?: string[]
}

function toBranch(raw: RawUpgradeNode): UpgradeBranch {
  if (raw.category === 'tap') return 'hands'
  if (raw.tags?.some((t) => t === 'tower' || t === 'moat' || t === 'economy' || t === 'gems')) {
    return 'yard'
  }
  return 'gate'
}

function convertNode(raw: RawUpgradeNode): UpgradeDef {
  const mapped = mapRawEffect(raw.effect)
  const fallbackGrowth =
    raw.cost_curve.params.growth ??
    raw.cost_curve.params.segments?.[0]?.growth ??
    1.15
  return {
    id: raw.id,
    name: raw.name,
    blurb: raw.description,
    branch: toBranch(raw),
    baseCost: raw.base_cost,
    growth: fallbackGrowth,
    costCurve: raw.cost_curve,
    maxLevel: raw.max_level,
    prereqs: (raw.prereqs ?? []).map((p) => (typeof p === 'string' ? { id: p, level: 1 } : { id: p.id, level: p.level ?? 1 })),
    effects: mapped ? [mapped] : [],
  }
}

export const TAP_UPGRADES: UpgradeDef[] = (tapUpgradesJson.nodes as RawUpgradeNode[]).map(convertNode)
export const CASTLE_UPGRADES: UpgradeDef[] = (castleUpgradesJson.nodes as RawUpgradeNode[]).map(convertNode)
export const UPGRADES: UpgradeDef[] = [...TAP_UPGRADES, ...CASTLE_UPGRADES]

const BY_ID = new Map(UPGRADES.map((upgrade) => [upgrade.id, upgrade]))

export function upgradeById(id: string): UpgradeDef {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Unknown upgrade ${id}`)
  return found
}

export function upgradeNodeCost(def: UpgradeDef, level: number, costReduction = 0): Big {
  const raw = evalCurveCost(def.baseCost, def.costCurve, level)
  if (costReduction <= 0) return raw
  return raw.times(Math.max(0.25, 1 - costReduction)).max(1).round()
}

export function upgradeRequirementsMet(def: UpgradeDef, levels: Record<string, number>): boolean {
  return def.prereqs.every((req) => (levels[req.id] ?? 0) >= req.level)
}
