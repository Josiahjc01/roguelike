import type { Derived } from '../game/sim/derive'

export type AscensionModDef = {
  id: string
  name: string
  blurb: string
  /** Crown multiplier while this mod is active. */
  rewardMult: number
  /** Legacy essence multiplier while this mod is active. */
  essenceMult?: number
  /** Optional ranked tier (1–4); tiers are mutually exclusive. */
  tier?: 1 | 2 | 3 | 4
}

/** Ranked Ascension Ladder packs (mutually exclusive; Tiers I–IV, #27 & #29). */
export const ASCENSION_TIERS: AscensionModDef[] = [
  {
    id: 'asc_tier_1',
    name: 'Tier I: Iron Watch',
    blurb: 'Enemy HP +18%, count +15%, Boss HP +15%. x1.35 Crowns, +15% Essence.',
    rewardMult: 1.35,
    essenceMult: 1.15,
    tier: 1,
  },
  {
    id: 'asc_tier_2',
    name: 'Tier II: Blood Moon',
    blurb: 'Enemy HP +35%, count +25%, Boss +30%, Gold -15%, Horn CD +4s. x1.8 Crowns, +40% Essence.',
    rewardMult: 1.8,
    essenceMult: 1.4,
    tier: 2,
  },
  {
    id: 'asc_tier_3',
    name: 'Tier III: Dread Sovereign',
    blurb: 'Enemy HP +55%, count +35%, Boss +50%, Gold -25%, Horn CD +8s, Gate HP -25%. x2.45 Crowns, +75% Essence.',
    rewardMult: 2.45,
    essenceMult: 1.75,
    tier: 3,
  },
  {
    id: 'asc_tier_4',
    name: 'Tier IV: Hollow Coronation',
    blurb: 'Enemy HP +75%, count +45%, Boss +70%, Gold -30%, Horn CD +10s, Gate HP -30%. x3.15 Crowns, x2.1 Essence.',
    rewardMult: 3.15,
    essenceMult: 2.1,
    tier: 4,
  },
]

/** Optional challenge toggles for skilled Legacy reclimbs (#28). */
export const ASCENSION_MODS: AscensionModDef[] = [
  {
    id: 'glass_gate',
    name: 'Glass Gate',
    blurb: 'Castle HP −40%. Higher crowns & essence.',
    rewardMult: 1.25,
    essenceMult: 1.1,
  },
  {
    id: 'dense_elites',
    name: 'Dense Horde',
    blurb: 'Enemy count +25%. Higher crowns & essence.',
    rewardMult: 1.2,
    essenceMult: 1.08,
  },
  {
    id: 'muted_horn',
    name: 'Muted Horn',
    blurb: 'War Horn disabled. Higher crowns & essence.',
    rewardMult: 1.15,
    essenceMult: 1.08,
  },
  {
    id: 'no_auto_next',
    name: 'Manual Watch',
    blurb: 'Auto-Next shop toggle forced off. Higher crowns & essence.',
    rewardMult: 1.1,
    essenceMult: 1.05,
  },
  {
    id: 'no_doctrines',
    name: 'No Doctrines',
    blurb: 'Build Doctrines disabled this run. x1.2 Crowns, +12% Essence.',
    rewardMult: 1.2,
    essenceMult: 1.12,
  },
  {
    id: 'frozen_env',
    name: 'Frozen Env',
    blurb: 'Environment gem shop locked this run. x1.15 Crowns, +10% Essence.',
    rewardMult: 1.15,
    essenceMult: 1.1,
  },
  {
    id: 'silent_nest',
    name: 'Silent Nest',
    blurb: 'Enemy speed +15% & denser summoners. x1.18 Crowns, +10% Essence.',
    rewardMult: 1.18,
    essenceMult: 1.1,
  },
]

const ALL_MODS = [...ASCENSION_TIERS, ...ASCENSION_MODS]
const BY_ID = new Map(ALL_MODS.map((m) => [m.id, m]))
const TIER_IDS = new Set(ASCENSION_TIERS.map((t) => t.id))

export function ascensionById(id: string): AscensionModDef | undefined {
  return BY_ID.get(id)
}

export function sanitizeAscensionMods(ids: string[] | undefined | null): string[] {
  if (!Array.isArray(ids)) return []
  const valid = Array.from(new Set(ids.filter((id) => typeof id === 'string' && BY_ID.has(id))))
  let highestTier: AscensionModDef | null = null
  const out: string[] = []
  for (const id of valid) {
    if (TIER_IDS.has(id)) {
      const def = BY_ID.get(id)!
      if (!highestTier || (def.tier ?? 0) > (highestTier.tier ?? 0)) highestTier = def
    } else {
      out.push(id)
    }
  }
  if (highestTier) out.unshift(highestTier.id)
  return out
}

export function activeAscensionTier(ids: string[] | undefined | null): 0 | 1 | 2 | 3 | 4 {
  for (const id of sanitizeAscensionMods(ids)) {
    const def = BY_ID.get(id)
    if (def?.tier) return def.tier
  }
  return 0
}

export function ascensionRewardMult(ids: string[]): number {
  let mult = 1
  for (const id of sanitizeAscensionMods(ids)) {
    const def = BY_ID.get(id)
    if (def && Number.isFinite(def.rewardMult)) mult *= def.rewardMult
  }
  return Math.round(mult * 1000) / 1000
}

export function ascensionEssenceMult(ids: string[]): number {
  let mult = 1
  for (const id of sanitizeAscensionMods(ids)) {
    const def = BY_ID.get(id)
    if (def?.essenceMult && Number.isFinite(def.essenceMult)) mult *= def.essenceMult
  }
  return Math.round(mult * 1000) / 1000
}

export function ascensionBossHpMult(ids: string[]): number {
  const tier = activeAscensionTier(ids)
  if (tier === 1) return 1.15
  if (tier === 2) return 1.3
  if (tier === 3) return 1.5
  if (tier === 4) return 1.7
  return 1
}

/** Mutate derived combat stats for active Ascension tiers & toggles (NaN/zero-horn safe). */
export function applyAscensionToStats(stats: Derived, ids: string[]): Derived {
  const mods = new Set(sanitizeAscensionMods(ids))
  if (mods.size === 0) return stats
  const next = { ...stats }

  if (mods.has('asc_tier_1')) {
    next.enemyHpMult = next.enemyHpMult * 1.18
    next.enemyCountMult = next.enemyCountMult * 1.15
  } else if (mods.has('asc_tier_2')) {
    next.enemyHpMult = next.enemyHpMult * 1.35
    next.enemyCountMult = next.enemyCountMult * 1.25
    next.goldMult = Math.max(0.2, next.goldMult * 0.85)
    next.hornCooldown = next.hornCooldown - 4
  } else if (mods.has('asc_tier_3')) {
    next.enemyHpMult = next.enemyHpMult * 1.55
    next.enemyCountMult = next.enemyCountMult * 1.35
    next.goldMult = Math.max(0.2, next.goldMult * 0.75)
    next.hornCooldown = next.hornCooldown - 8
    next.maxHp = next.maxHp.times(0.75).max(1).round()
  } else if (mods.has('asc_tier_4')) {
    next.enemyHpMult = next.enemyHpMult * 1.75
    next.enemyCountMult = next.enemyCountMult * 1.45
    next.goldMult = Math.max(0.2, next.goldMult * 0.7)
    next.hornCooldown = next.hornCooldown - 10
    next.maxHp = next.maxHp.times(0.7).max(1).round()
  }

  if (mods.has('glass_gate')) {
    next.maxHp = next.maxHp.times(0.6).max(1).round()
  }
  if (mods.has('dense_elites')) {
    next.enemyCountMult = next.enemyCountMult * 1.25
  }
  if (mods.has('silent_nest')) {
    next.enemySpeedMult = next.enemySpeedMult * 1.15
  }
  if (mods.has('muted_horn')) {
    next.hornDuration = 0
    next.hornCooldown = 0
    next.hornPower = 0
  }

  if (!Number.isFinite(next.enemyHpMult) || next.enemyHpMult <= 0) next.enemyHpMult = 1
  if (!Number.isFinite(next.enemyCountMult) || next.enemyCountMult <= 0) next.enemyCountMult = 1
  if (!Number.isFinite(next.goldMult) || next.goldMult < 0.2) next.goldMult = 0.2
  if (!Number.isFinite(next.hornCooldown)) next.hornCooldown = 0
  return next
}

export function ascensionBlocksAutoNext(ids: string[]): boolean {
  return sanitizeAscensionMods(ids).includes('no_auto_next')
}

export function ascensionBlocksHorn(ids: string[]): boolean {
  return sanitizeAscensionMods(ids).includes('muted_horn')
}

export function ascensionBlocksDoctrines(ids: string[]): boolean {
  return sanitizeAscensionMods(ids).includes('no_doctrines')
}

export function ascensionBlocksEnv(ids: string[]): boolean {
  return sanitizeAscensionMods(ids).includes('frozen_env')
}
