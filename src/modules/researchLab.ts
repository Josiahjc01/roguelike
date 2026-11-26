import { Big } from '../game/num/Big'
import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'

export type ResearchDef = {
  id: string
  name: string
  blurb: string
  maxRank: number
  /** Added to tap percent for this run only. */
  tapPct: number
}

export const RESEARCH: ResearchDef[] = [
  { id: 'grip', name: 'Better grip', blurb: 'A little more tap, this run.', maxRank: 3, tapPct: 0.04 },
  { id: 'timing', name: 'Timing', blurb: 'Crits a hair more often, this run.', maxRank: 2, tapPct: 0.02 },
]

export function researchCost(rank: number): Big {
  return Big.from(10).times(Big.from(1.55).pow(rank)).round()
}

export function researchTapPct(ranks: Record<string, number>): number {
  return RESEARCH.reduce((sum, def) => sum + def.tapPct * (ranks[def.id] ?? 0), 0)
}

export function bindResearch(bus: EventBus<GameEventMap>): void {
  bus.on('onRequestResearch', (event) => {
    const sim = session.sim
    const def = RESEARCH.find((item) => item.id === event.id)
    if (!sim || !def || sim.phase !== 'intermission') return
    const rank = sim.researchRanks[def.id] ?? 0
    if (rank >= def.maxRank) return
    const cost = researchCost(rank)
    if (!sim.spendGold(cost)) return
    sim.researchRanks[def.id] = rank + 1
    sim.recomputePublic()
    bus.emit('onResearch', { id: def.id, rank: rank + 1, cost })
    bus.emit('onPurchase', { kind: 'upgrade', id: def.id, cost, level: rank + 1, x: 320, y: 180 })
  })
}
