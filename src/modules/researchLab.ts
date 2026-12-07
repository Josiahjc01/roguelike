import { activeLegacyBonuses } from './legacyPrestige'
import researchJson from '../game/data/json/researchLab.data.json'
import { Big } from '../game/num/Big'
import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { mapJsonEffect, type Effect } from '../game/data/effects'
import { session } from '../game/session'

export type ResearchRequire = { id: string; rank: number }

export type ResearchDef = {
  id: string
  name: string
  blurb: string
  maxRank: number
  goldCost: number
  /** Waves of study after purchase before the rank applies (basic ~1–2, longer later). */
  wavesRequired: number
  effect: Effect | null
  requires?: ResearchRequire[]
}

export type PendingResearch = {
  id: string
  wavesLeft: number
  cost: string
}

type RawResearchNode = {
  id: string
  name: string
  description: string
  stat: string
  baseBonus: number
  goldCost: number
  wavesRequired: number
  maxRank: number
  requires?: ResearchRequire[]
}

const PREREQ_TREE: Record<string, ResearchRequire[]> = {
  res_sharpened_steel: [],
  res_keen_eye: [{ id: 'res_sharpened_steel', rank: 1 }],
  res_heavy_masonry: [],
  res_mint_press: [{ id: 'res_sharpened_steel', rank: 1 }],
  res_clockwork_spring: [{ id: 'res_keen_eye', rank: 1 }],
  res_runic_mortar: [{ id: 'res_heavy_masonry', rank: 1 }],
  res_crown_alchemy: [{ id: 'res_mint_press', rank: 1 }],
}

/** researchLab.data.json uses camelCase stat names; map them onto effect kinds. */
const RESEARCH_STAT: Record<string, { kind: Effect['kind']; scale?: number }> = {
  tapDamage: { kind: 'tapFlat' },
  critChance: { kind: 'critChance' },
  castleMaxHp: { kind: 'maxHp' },
  goldMultiplier: { kind: 'goldPct' },
  autoTapRate: { kind: 'autoTap' },
  // +0.3 HP/s at the base 100 HP gate: regen = maxHp x repairPct x 0.1, so 0.3/s = +0.03 repair pct.
  castleRegenPerSec: { kind: 'regen', scale: 0.1 },
  crownMultiplier: { kind: 'crownMult' },
}

function researchEffect(stat: string, bonus: number): Effect | null {
  const mapped = RESEARCH_STAT[stat]
  if (mapped) return { kind: mapped.kind, amount: bonus * (mapped.scale ?? 1) }
  return mapJsonEffect(stat, 'add', bonus)
}

export const RESEARCH: ResearchDef[] = (researchJson as RawResearchNode[]).map((raw) => ({
  id: raw.id,
  name: raw.name,
  blurb: raw.description,
  maxRank: raw.maxRank,
  goldCost: raw.goldCost,
  wavesRequired: raw.wavesRequired,
  effect: researchEffect(raw.stat, raw.baseBonus),
  requires: raw.requires ?? PREREQ_TREE[raw.id] ?? [],
}))

export function researchCost(def: ResearchDef, rank: number): Big {
  return Big.from(def.goldCost).times(Big.from(1.45).pow(rank)).round()
}

export function researchRequirementsMet(def: ResearchDef, ranks: Record<string, number>): boolean {
  return (def.requires ?? []).every((req) => (ranks[req.id] ?? 0) >= req.rank)
}

/** Study duration after paying, shortened by Arcane Scholars legacy. */
export function researchStudyWaves(def: ResearchDef): number {
  return Math.max(1, Math.round(def.wavesRequired / (1 + activeLegacyBonuses().labSpeedMult)))
}

export function sanitizeResearchRanks(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {}
  const input = raw as Record<string, unknown>
  const out: Record<string, number> = {}
  for (const def of RESEARCH) {
    const val = input[def.id]
    if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
      out[def.id] = Math.min(def.maxRank, Math.floor(val))
    }
  }
  for (const def of RESEARCH) {
    if ((out[def.id] ?? 0) > 0 && !researchRequirementsMet(def, out)) {
      delete out[def.id]
    }
  }
  return out
}

export function sanitizePendingResearch(raw: unknown): PendingResearch | null {
  if (!raw || typeof raw !== 'object') return null
  const input = raw as Record<string, unknown>
  if (typeof input.id !== 'string') return null
  const def = RESEARCH.find((r) => r.id === input.id)
  if (!def) return null
  const wavesLeft = Math.max(0, Math.floor(Number(input.wavesLeft) || 0))
  return { id: def.id, wavesLeft, cost: String(input.cost ?? '0') }
}

export function researchEffects(ranks: Record<string, number>): Array<{ effect: Effect; rank: number }> {
  const out: Array<{ effect: Effect; rank: number }> = []
  for (const def of RESEARCH) {
    const rank = ranks[def.id] ?? 0
    if (rank > 0 && def.effect) {
      out.push({ effect: def.effect, rank })
    }
  }
  return out
}

export function bindResearch(bus: EventBus<GameEventMap>): void {
  bus.on('onRequestResearch', (event) => {
    const sim = session.sim
    const def = RESEARCH.find((item) => item.id === event.id)
    if (!sim || !def || sim.phase !== 'intermission') return
    if (sim.pendingResearch) return
    if (!researchRequirementsMet(def, sim.researchRanks)) return
    const rank = sim.researchRanks[def.id] ?? 0
    if (rank >= def.maxRank) return
    const cost = researchCost(def, rank)
    if (!sim.spendGold(cost)) return
    const waves = researchStudyWaves(def)
    sim.pendingResearch = { id: def.id, wavesLeft: waves, cost: cost.toJSON() as string }
    bus.emit('onResearch', { id: def.id, rank: rank + 1, cost, pending: true, wavesLeft: waves })
    bus.emit('onPurchase', { kind: 'upgrade', id: def.id, cost, level: rank + 1, x: 320, y: 180 })
  })
}

/** Advance study timers on wave clear; apply the rank when wavesLeft hits 0. */
export function tickPendingResearch(sim: {
  pendingResearch: PendingResearch | null
  researchRanks: Record<string, number>
  recomputePublic: () => void
}): { completed: ResearchDef | null; pending: PendingResearch | null } {
  const pending = sim.pendingResearch
  if (!pending) return { completed: null, pending: null }
  const def = RESEARCH.find((r) => r.id === pending.id)
  if (!def) {
    sim.pendingResearch = null
    return { completed: null, pending: null }
  }
  pending.wavesLeft -= 1
  if (pending.wavesLeft > 0) {
    sim.pendingResearch = { ...pending }
    return { completed: null, pending: sim.pendingResearch }
  }
  const rank = (sim.researchRanks[def.id] ?? 0) + 1
  sim.researchRanks[def.id] = Math.min(def.maxRank, rank)
  sim.pendingResearch = null
  sim.recomputePublic()
  return { completed: def, pending: null }
}
