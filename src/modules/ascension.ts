import type { Derived } from '../game/sim/derive'

export type AscensionModDef = {
  id: string
  name: string
  blurb: string
  /** Crown & projected essence multiplier while this mod is active. */
  rewardMult: number
}

/** Optional challenge toggles for skilled Legacy reclimbs. */
export const ASCENSION_MODS: AscensionModDef[] = [
  {
    id: 'glass_gate',
    name: 'Glass Gate',
    blurb: 'Castle HP −40%. Higher crowns & essence.',
    rewardMult: 1.25,
  },
  {
    id: 'dense_elites',
    name: 'Dense Horde',
    blurb: 'Enemy count +25%. Higher crowns & essence.',
    rewardMult: 1.2,
  },
  {
    id: 'muted_horn',
    name: 'Muted Horn',
    blurb: 'War Horn disabled. Higher crowns & essence.',
    rewardMult: 1.15,
  },
  {
    id: 'no_auto_next',
    name: 'Manual Watch',
    blurb: 'Auto-Next shop toggle forced off. Higher crowns & essence.',
    rewardMult: 1.1,
  },
]

const BY_ID = new Map(ASCENSION_MODS.map((m) => [m.id, m]))

export function ascensionById(id: string): AscensionModDef | undefined {
  return BY_ID.get(id)
}

export function sanitizeAscensionMods(ids: string[] | undefined | null): string[] {
  if (!Array.isArray(ids)) return []
  return Array.from(new Set(ids.filter((id) => BY_ID.has(id))))
}

export function ascensionRewardMult(ids: string[]): number {
  let mult = 1
  for (const id of sanitizeAscensionMods(ids)) {
    const def = BY_ID.get(id)
    if (def) mult *= def.rewardMult
  }
  return Math.round(mult * 1000) / 1000
}

/** Mutate derived combat stats for active Ascension mods (called after derive). */
export function applyAscensionToStats(stats: Derived, ids: string[]): Derived {
  const mods = new Set(sanitizeAscensionMods(ids))
  if (mods.size === 0) return stats
  const next = { ...stats }
  if (mods.has('glass_gate')) {
    next.maxHp = next.maxHp.times(0.6).max(1).round()
  }
  if (mods.has('dense_elites')) {
    next.enemyCountMult = next.enemyCountMult * 1.25
  }
  if (mods.has('muted_horn')) {
    next.hornDuration = 0
    next.hornCooldown = 0
    next.hornPower = 0
  }
  return next
}

export function ascensionBlocksAutoNext(ids: string[]): boolean {
  return sanitizeAscensionMods(ids).includes('no_auto_next')
}

export function ascensionBlocksHorn(ids: string[]): boolean {
  return sanitizeAscensionMods(ids).includes('muted_horn')
}
