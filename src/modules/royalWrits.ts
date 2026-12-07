import { mulberry32 } from '../game/sim/rng'

export type RoyalWritId =
  | 'iron_charter'
  | 'bounty_bell'
  | 'briar_tithe'
  | 'gilded_gambit'
  | 'tower_levy'
  | 'horn_decree'

export type RoyalWritDef = {
  id: RoyalWritId
  name: string
  blurb: string
  /** Optional fraction of current run gold sacrificed on pick (never touches gems). */
  goldCostFrac?: number
  effects: {
    pierceAdd?: number
    enemyCountMultAdd?: number
    luckAdd?: number
    hpMultAdd?: number
    moatDpsMultAdd?: number
    goldPctAdd?: number
    enemySpeedMultAdd?: number
    towerMultAdd?: number
    hornDurationAdd?: number
    repairAdd?: number
  }
}

export const ROYAL_WRITS: RoyalWritDef[] = [
  {
    id: 'iron_charter',
    name: 'Iron Charter',
    blurb: 'Pay 20% gold now -> +15% armor pierce for this run.',
    goldCostFrac: 0.2,
    effects: { pierceAdd: 0.15 },
  },
  {
    id: 'bounty_bell',
    name: 'Bounty Bell',
    blurb: '+15% enemy count -> +12% relic luck for this run.',
    effects: { enemyCountMultAdd: 0.15, luckAdd: 0.12 },
  },
  {
    id: 'briar_tithe',
    name: 'Briar Tithe',
    blurb: '-10% max gate HP -> +30% moat DPS for this run.',
    effects: { hpMultAdd: -0.1, moatDpsMultAdd: 0.3 },
  },
  {
    id: 'gilded_gambit',
    name: 'Gilded Gambit',
    blurb: '+12% enemy speed -> +20% gold multiplier for this run.',
    effects: { enemySpeedMultAdd: 0.12, goldPctAdd: 0.2 },
  },
  {
    id: 'tower_levy',
    name: 'Tower Levy',
    blurb: 'Pay 15% gold now -> +25% tower DPS for this run.',
    goldCostFrac: 0.15,
    effects: { towerMultAdd: 0.25 },
  },
  {
    id: 'horn_decree',
    name: 'Horn Decree',
    blurb: '-10% repair rate -> +1.5s War Horn duration for this run.',
    effects: { repairAdd: -0.02, hornDurationAdd: 1.5 },
  },
]

const BY_ID = new Map(ROYAL_WRITS.map((w) => [w.id, w]))

export function writById(id: string): RoyalWritDef | undefined {
  return BY_ID.get(id as RoyalWritId)
}

/** Returns true on intermission waves that offer a Royal Writ choice (W12, W22, W32, W42...). */
export function isWritOfferWave(wave: number): boolean {
  return wave >= 12 && (wave - 12) % 10 === 0
}

/** Deterministic 3-card Royal Writ offer excluding already-signed writs. */
export function offerRoyalWrits(wave: number, seed: number, owned: string[] = []): RoyalWritDef[] {
  const ownedSet = new Set(owned)
  const pool = ROYAL_WRITS.filter((w) => !ownedSet.has(w.id))
  if (pool.length <= 3) return pool
  const rng = mulberry32((seed ^ (wave * 2654435761)) >>> 0)
  const copy = [...pool]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy.slice(0, 3)
}
