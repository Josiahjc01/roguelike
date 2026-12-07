import legacyJson from '../game/data/json/legacy_prestige.json'
import { Big } from '../game/num/Big'
import { ascensionEssenceMult } from './ascension'
import { session } from '../game/session'

export type LegacyBranchId = 'center' | 'defense' | 'fortune' | 'might' | 'tower' | 'age'

export type LegacyBonuses = {
  tapFlat: number
  tapPct: number
  critChanceFlat: number
  critMultFlat: number
  towerDpsFlat: number
  towerDpsMult: number
  autoTapRate: number
  autoClickerUnlocked: boolean
  goldMult: number
  labSpeedMult: number
  labEffectMult: number
  maxHpFlat: number
  maxHpMult: number
  armorFlat: number
  repairFlat: number
  revives: number
  luckFlat: number
  spySuccessFlat: number
  flyingMult: number
  splashFlat: number
  bossDamageMult: number
  /** Soft-land / Waymark-style start-wave fraction from the Age ring. */
  startWaveFrac: number
  hornCooldown: number
  hornDuration: number
  startGems: number
}

export type LegacyNodeDef = {
  id: string
  name: string
  branch: LegacyBranchId
  icon: string
  cost: number
  free?: boolean
  x: number
  y: number
  requires: string[]
  description: string
  effectText: string
  bonuses: Partial<LegacyBonuses>
}

export const LEGACY_DATA = legacyJson
export const LEGACY_NODES: LegacyNodeDef[] = legacyJson.nodes as LegacyNodeDef[]
export const LEGACY_MIN_WAVE = legacyJson.minWaveToPrestige
export const LEGACY_MAX_STAGE = legacyJson.maxStage ?? 5
const STAGE_COST_MULTS: number[] = legacyJson.stageCostMultipliers ?? [1, 1.9, 3.6, 6.8, 12.5]

export function legacyNodeById(id: string): LegacyNodeDef | undefined {
  return LEGACY_NODES.find((n) => n.id === id)
}

export function legacyNodesInBranch(branch: LegacyBranchId): LegacyNodeDef[] {
  return LEGACY_NODES.filter((n) => n.branch === branch)
}

export function legacyNodeStage(id: string, stages?: Record<string, number>): number {
  if (id === 'legacy_heart') return 1
  const map = stages ?? session.save?.data.legacyStages
  if (map && typeof map[id] === 'number') return Math.max(0, Math.min(LEGACY_MAX_STAGE, map[id]))
  return 0
}

export function isLegacyNodeOwned(id: string, stages?: Record<string, number> | string[]): boolean {
  if (id === 'legacy_heart') return true
  if (Array.isArray(stages)) return stages.includes(id)
  return legacyNodeStage(id, stages) >= 1
}

export function isLegacyNodeMaxed(node: LegacyNodeDef, stages?: Record<string, number>): boolean {
  if (node.free) return true
  return legacyNodeStage(node.id, stages) >= LEGACY_MAX_STAGE
}

/** Minimum stage across all upgrades in a category. */
export function categoryMinStage(branch: LegacyBranchId, stages?: Record<string, number>): number {
  const list = legacyNodesInBranch(branch)
  if (list.length === 0) return 0
  return Math.min(...list.map((n) => legacyNodeStage(n.id, stages)))
}

/** Stage 1 unlocks via tree prerequisites; Stage k+1 unlocks once EVERY node in that category reaches Stage k. */
export function isLegacyNodeUnlocked(node: LegacyNodeDef, stages?: Record<string, number> | string[]): boolean {
  if (node.free || node.requires.length === 0) return true
  if (Array.isArray(stages)) {
    return node.requires.every((req) => stages.includes(req) || req === 'legacy_heart')
  }
  const cur = legacyNodeStage(node.id, stages)
  if (cur >= LEGACY_MAX_STAGE) return true
  if (cur === 0) {
    return node.requires.every((req) => legacyNodeStage(req, stages) >= 1)
  }
  return categoryMinStage(node.branch, stages) >= cur
}

export function nextStageCost(node: LegacyNodeDef, currentStage: number): number {
  if (node.free || currentStage >= LEGACY_MAX_STAGE) return 0
  const mult = STAGE_COST_MULTS[currentStage] ?? STAGE_COST_MULTS[STAGE_COST_MULTS.length - 1]
  return Math.max(1, Math.round(node.cost * mult))
}

export function legacyChildrenOf(parentId: string): LegacyNodeDef[] {
  return LEGACY_NODES.filter((n) => n.requires.includes(parentId))
}

/** Calculate Legacy Essence earned if the player prestiges now. */
export function projectedLegacyEssence(input: {
  bestWave: number
  crowns: Big
  bossKills: number
  ascensionMods?: string[]
}): number {
  if (input.bestWave < LEGACY_MIN_WAVE && input.crowns.lt(10)) return 0
  const waveScore = Math.max(0, input.bestWave - (LEGACY_MIN_WAVE - 1)) * 1.55
  const crownScore = Math.floor(Math.sqrt(Math.max(0, input.crowns.toNumber())) * 0.62)
  const bossScore = Math.max(0, input.bossKills) * 3
  const ascMult = input.ascensionMods ? ascensionEssenceMult(input.ascensionMods) : 1
  return Math.max(1, Math.floor((waveScore + crownScore + bossScore) * ascMult))
}

/** Breakdown of the prestige payout for Sanctum readability. */
export function projectedLegacyEssenceParts(input: { bestWave: number; crowns: Big; bossKills: number; ascensionMods?: string[] }): {
  total: number
  waves: number
  crowns: number
  bosses: number
} {
  if (input.bestWave < LEGACY_MIN_WAVE && input.crowns.lt(10)) {
    return { total: 0, waves: 0, crowns: 0, bosses: 0 }
  }
  const waves = Math.floor(Math.max(0, input.bestWave - (LEGACY_MIN_WAVE - 1)) * 1.55)
  const crowns = Math.floor(Math.sqrt(Math.max(0, input.crowns.toNumber())) * 0.62)
  const bosses = Math.max(0, input.bossKills) * 3
  const ascMult = input.ascensionMods ? ascensionEssenceMult(input.ascensionMods) : 1
  const total = Math.max(1, Math.floor((waves + crowns + bosses) * ascMult))
  return { total, waves, crowns, bosses }
}

/** Cheapest unlocked next stage the player can aim for (affordable or not). */
export function nextAffordableLegacyTarget(essence?: number, stages?: Record<string, number>): {
  node: LegacyNodeDef | null
  cost: number
  affordable: boolean
  shortfall: number
} {
  const save = session.save
  const bal = essence ?? save?.data.legacyEssence ?? 0
  const map = stages ?? save?.data.legacyStages
  let best: { node: LegacyNodeDef; cost: number } | null = null
  for (const node of LEGACY_NODES) {
    if (node.free) continue
    const cur = legacyNodeStage(node.id, map)
    if (cur >= LEGACY_MAX_STAGE) continue
    if (!isLegacyNodeUnlocked(node, map)) continue
    const cost = nextStageCost(node, cur)
    if (!best || cost < best.cost) best = { node, cost }
  }
  if (!best) return { node: null, cost: 0, affordable: false, shortfall: 0 }
  const affordable = bal >= best.cost
  return { node: best.node, cost: best.cost, affordable, shortfall: Math.max(0, best.cost - bal) }
}

export function emptyLegacyBonuses(): LegacyBonuses {
  return {
    tapFlat: 0,
    tapPct: 0,
    critChanceFlat: 0,
    critMultFlat: 0,
    towerDpsFlat: 0,
    towerDpsMult: 0,
    autoTapRate: 0,
    autoClickerUnlocked: false,
    goldMult: 0,
    labSpeedMult: 0,
    labEffectMult: 0,
    maxHpFlat: 0,
    maxHpMult: 0,
    armorFlat: 0,
    repairFlat: 0,
    revives: 0,
    luckFlat: 0,
    spySuccessFlat: 0,
    flyingMult: 0,
    splashFlat: 0,
    bossDamageMult: 0,
    startWaveFrac: 0,
    hornCooldown: 0,
    hornDuration: 0,
    startGems: 0,
  }
}

export function aggregateLegacyBonuses(stages?: Record<string, number> | string[]): LegacyBonuses {
  const out = emptyLegacyBonuses()
  for (const node of LEGACY_NODES) {
    const stage = Array.isArray(stages)
      ? (stages.includes(node.id) ? 1 : 0)
      : legacyNodeStage(node.id, stages)
    if (stage <= 0) continue
    const b = node.bonuses
    out.tapFlat += (b.tapFlat ?? 0) * stage
    out.tapPct += (b.tapPct ?? 0) * stage
    out.critChanceFlat += (b.critChanceFlat ?? 0) * stage
    out.critMultFlat += (b.critMultFlat ?? 0) * stage
    out.towerDpsFlat += (b.towerDpsFlat ?? 0) * stage
    out.towerDpsMult += (b.towerDpsMult ?? 0) * stage
    out.autoTapRate += (b.autoTapRate ?? 0) * stage
    if (b.autoClickerUnlocked) out.autoClickerUnlocked = true
    out.goldMult += (b.goldMult ?? 0) * stage
    out.labSpeedMult += (b.labSpeedMult ?? 0) * stage
    out.labEffectMult += (b.labEffectMult ?? 0) * stage
    out.maxHpFlat += (b.maxHpFlat ?? 0) * stage
    out.maxHpMult += (b.maxHpMult ?? 0) * stage
    out.armorFlat += (b.armorFlat ?? 0) * stage
    out.repairFlat += (b.repairFlat ?? 0) * stage
    out.revives += (b.revives ?? 0) * stage
    out.luckFlat += (b.luckFlat ?? 0) * stage
    out.spySuccessFlat += (b.spySuccessFlat ?? 0) * stage
    out.flyingMult += (b.flyingMult ?? 0) * stage
    out.splashFlat += (b.splashFlat ?? 0) * stage
    out.bossDamageMult += (b.bossDamageMult ?? 0) * stage
    out.startWaveFrac += (b.startWaveFrac ?? 0) * stage
    out.hornCooldown += (b.hornCooldown ?? 0) * stage
    out.hornDuration += (b.hornDuration ?? 0) * stage
    out.startGems += (b.startGems ?? 0) * stage
  }
  return out
}

export function activeLegacyBonuses(): LegacyBonuses {
  return aggregateLegacyBonuses(session.save?.data.legacyStages)
}

/** Effective soft-land start wave for a new post-Legacy reclimb. */
export function effectiveSoftLandWave(stages?: Record<string, number>): number {
  const save = session.save
  if (!save) return 0
  const banked = save.data.legacySoftLandWave
  const anchor = Math.max(save.data.legacyAnchorWave, save.data.bestWave)
  const frac = aggregateLegacyBonuses(stages ?? save.data.legacyStages).startWaveFrac
  const fromTree = Math.floor(anchor * Math.max(0, frac))
  return Math.max(banked, fromTree)
}

export function canBuyLegacyNode(id: string): boolean {
  const save = session.save
  const node = legacyNodeById(id)
  if (!save || !node || node.free) return false
  const stages = save.data.legacyStages
  const cur = legacyNodeStage(id, stages)
  if (cur >= LEGACY_MAX_STAGE) return false
  if (!isLegacyNodeUnlocked(node, stages)) return false
  return save.data.legacyEssence >= nextStageCost(node, cur)
}

export function buyLegacyNode(id: string): { ok: boolean; newlyUnlocked: LegacyNodeDef[] } {
  const save = session.save
  const node = legacyNodeById(id)
  if (!save || !node || !canBuyLegacyNode(id)) return { ok: false, newlyUnlocked: [] }
  const before = new Set(
    LEGACY_NODES.filter((n) => isLegacyNodeUnlocked(n, save.data.legacyStages)).map((n) => n.id),
  )
  const cur = legacyNodeStage(id, save.data.legacyStages)
  const cost = nextStageCost(node, cur)
  save.buyLegacyUpgrade(node.id, cost, LEGACY_MAX_STAGE)
  const newlyUnlocked = LEGACY_NODES.filter(
    (n) => !before.has(n.id) && isLegacyNodeUnlocked(n, save.data.legacyStages),
  )
  return { ok: true, newlyUnlocked }
}

/** Traditional Legacy Prestige: wipe runs, crowns, Crown Tree, bestWave; grant Legacy Essence. Keeps relic discovery. */
export function performLegacyPrestige(): { gained: number; totalEssence: number } {
  const save = session.save
  if (!save) return { gained: 0, totalEssence: 0 }
  const gained = projectedLegacyEssence({
    bestWave: save.data.bestWave,
    crowns: save.data.crowns,
    bossKills: save.data.bossKills,
  })
  if (gained <= 0) return { gained: 0, totalEssence: save.data.legacyEssence }
  save.performLegacyPrestige(gained)
  return { gained, totalEssence: save.data.legacyEssence }
}
