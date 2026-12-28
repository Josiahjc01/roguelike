import crownTreeJson from './json/crown_prestige_tree.json'
import { Big } from '../num/Big'
import { mapJsonEffect, type Effect } from './effects'

export type MetaRequire = { id: string; rank: number }

export type CostCurve = {
  type: 'exponential' | 'piecewise' | 'polynomial'
  params: {
    growth?: number
    power?: number
    linear?: number
    segments?: Array<{ from_level: number; growth: number }>
  }
}

export type MetaNode = {
  id: string
  name: string
  blurb: string
  branch: string
  tier: number
  x: number
  y: number
  maxRank: number
  baseCost: number
  costCurve: CostCurve
  costs: number[]
  requires: MetaRequire[]
  effects: Effect[]
}

type RawCrownNode = {
  id: string
  name: string
  description: string
  branch?: string
  tier?: number
  category?: string
  base_cost: number
  cost_curve: CostCurve
  max_level: number
  effect: RawCrownEffect | RawCrownEffect[]
  prereqs: Array<string | { id: string; level?: number }>
}

type RawCrownEffect = {
  stat: string
  op: string
  base?: number
  per_level: { params: { step: number } }
}

export function evalCurveCost(baseCost: number, curve: CostCurve, level: number): Big {
  if (curve.type === 'exponential') {
    const g = curve.params.growth ?? 1
    return Big.from(baseCost).times(Big.from(g).pow(level)).max(1).round()
  }
  if (curve.type === 'polynomial') {
    const power = curve.params.power ?? 1
    const linear = curve.params.linear ?? 0
    const factor = Math.pow(level + 1, power) + linear * level
    return Big.from(baseCost).times(factor).max(1).round()
  }
  const segs = curve.params.segments ?? [{ from_level: 0, growth: 1.15 }]
  let factor = 1
  for (let k = 0; k < level; k++) {
    let seg = segs[0]
    for (const s of segs) {
      if (s.from_level <= k) seg = s
    }
    factor *= seg.growth
  }
  return Big.from(baseCost).times(factor).max(1).round()
}

const RAW_NODES = crownTreeJson.nodes as unknown as RawCrownNode[]

// Deterministic grid layout on the right-hand book page by branch & tier
const BRANCH_X: Record<string, number> = {
  root: 50,
  scepter: 18,
  bulwark: 50,
  treasury: 82,
}

const branchTierCounters = new Map<string, number>()

function crownBranch(raw: RawCrownNode): string {
  if (raw.branch) return raw.branch
  if (raw.category === 'crown_keep' || raw.id.includes('gate_storm')) return 'bulwark'
  if (raw.category === 'crown_treasury' || raw.id.includes('gate_iron')) return 'treasury'
  if (raw.category === 'crown_scepter') return 'scepter'
  return 'bulwark'
}

function crownTier(raw: RawCrownNode): number {
  return Number.isFinite(raw.tier) ? (raw.tier as number) : 2
}

export const META_NODES: MetaNode[] = RAW_NODES.map((raw) => {
  const branch = crownBranch(raw)
  const tier = crownTier(raw)
  const key = `${branch}:${tier}`
  const idx = branchTierCounters.get(key) ?? 0
  branchTierCounters.set(key, idx + 1)

  const baseX = BRANCH_X[branch] ?? 50
  const xOffset = idx === 0 ? 0 : idx % 2 === 1 ? -9 : 9
  const x = Math.max(10, Math.min(90, baseX + xOffset))
  const y = Math.max(8, Math.min(88, 8 + tier * 17))

  const rawEffects = Array.isArray(raw.effect) ? raw.effect : [raw.effect]
  const mapped = rawEffects
    .map((e) => mapJsonEffect(e.stat, e.op, e.per_level?.params?.step ?? e.base ?? 0))
    .filter((e): e is Effect => e !== null)
  const costs: number[] = []
  for (let lv = 0; lv < raw.max_level; lv++) {
    costs.push(evalCurveCost(raw.base_cost, raw.cost_curve, lv).toNumber())
  }

  return {
    id: raw.id,
    name: raw.name,
    blurb: raw.description,
    branch,
    tier,
    x,
    y,
    maxRank: raw.max_level,
    baseCost: raw.base_cost,
    costCurve: raw.cost_curve,
    costs,
    requires: raw.prereqs.map((p) =>
      typeof p === 'string' ? { id: p, rank: 1 } : { id: p.id, rank: p.level ?? 1 },
    ),
    effects: mapped,
  }
})

const BY_ID = new Map(META_NODES.map((node) => [node.id, node]))

export function metaById(id: string): MetaNode {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Unknown meta node ${id}`)
  return found
}

export function metaRequirementsMet(node: MetaNode, ranks: Record<string, number>): boolean {
  return node.requires.every((req) => (ranks[req.id] ?? 0) >= req.rank)
}
