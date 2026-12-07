export type BuildDoctrineId = 'crit_chorus' | 'briar_gate' | 'keep_bulwark' | 'treasury_scald'

export type BuildDoctrineDef = {
  id: BuildDoctrineId
  name: string
  tagline: string
  unlockWave: number
  /** Matching Relic Set ID for Doctrine Resonance (#15). */
  resonantSetId: string
  /** Positive identity bonuses (Rank I base; scaled at Rank II/III). */
  bonuses: {
    critChanceAdd?: number
    critMultAdd?: number
    hornPowerAdd?: number
    zoneSlowAdd?: number
    moatDpsMultAdd?: number
    pierceAdd?: number
    towerMultAdd?: number
    hpMultAdd?: number
    armorAdd?: number
    goldPctAdd?: number
    interestAdd?: number
  }
  /** Trade-off penalties that punish unfocused hybrid builds. */
  penalties: {
    towerMultSub?: number
    moatDpsMultSub?: number
    critMultSub?: number
    tapPctSub?: number
    critChanceSub?: number
    hpMultSub?: number
  }
  blurb: string
}

export const DOCTRINE_UNLOCK_WAVE = 15

export const BUILD_DOCTRINES: BuildDoctrineDef[] = [
  {
    id: 'crit_chorus',
    name: 'Crit Chorus',
    tagline: 'Tap-burst & War Horn spikes',
    unlockWave: DOCTRINE_UNLOCK_WAVE,
    resonantSetId: 'set_war_chorus',
    bonuses: {
      critChanceAdd: 0.12,
      critMultAdd: 0.6,
      hornPowerAdd: 0.2,
    },
    penalties: {
      towerMultSub: 0.3,
      moatDpsMultSub: 0.25,
    },
    blurb: '+12% crit, +0.6x crit power, +20% Horn power. Trade-off: -30% tower & -25% moat DPS.',
  },
  {
    id: 'briar_gate',
    name: 'Briar Gate',
    tagline: 'Moat shred, slow-lock & armor pierce',
    unlockWave: DOCTRINE_UNLOCK_WAVE,
    resonantSetId: 'set_moat_canticle',
    bonuses: {
      zoneSlowAdd: 0.18,
      moatDpsMultAdd: 0.65,
      pierceAdd: 0.15,
    },
    penalties: {
      critMultSub: 0.3,
    },
    blurb: '+18% briar slow, +65% moat DPS, +15% armor pierce. Trade-off: -0.3x crit power.',
  },
  {
    id: 'keep_bulwark',
    name: 'Keep Bulwark',
    tagline: 'Archer volleys & iron battlements',
    unlockWave: DOCTRINE_UNLOCK_WAVE,
    resonantSetId: 'set_sky_ledger',
    bonuses: {
      towerMultAdd: 0.55,
      hpMultAdd: 0.25,
      armorAdd: 0.08,
    },
    penalties: {
      tapPctSub: 0.15,
      critChanceSub: 0.08,
    },
    blurb: '+55% tower DPS, +25% gate HP, +8% armor. Trade-off: -15% tap damage & -8% crit chance.',
  },
  {
    id: 'treasury_scald',
    name: 'Treasury Scald',
    tagline: 'Gold-fueled burst & interest spikes',
    unlockWave: 18,
    resonantSetId: 'set_debt_crown',
    bonuses: {
      goldPctAdd: 0.22,
      hornPowerAdd: 0.25,
      interestAdd: 0.08,
    },
    penalties: {
      hpMultSub: 0.2,
      towerMultSub: 0.15,
    },
    blurb: '+22% gold, +25% Horn power, +8% interest. Trade-off: -20% gate HP & -15% tower DPS.',
  },
]

const BY_ID = new Map(BUILD_DOCTRINES.map((d) => [d.id, d]))

export function doctrineById(id: string | null | undefined): BuildDoctrineDef | null {
  if (!id) return null
  return BY_ID.get(id as BuildDoctrineId) ?? null
}

export function isValidDoctrineId(id: unknown): id is BuildDoctrineId {
  return typeof id === 'string' && BY_ID.has(id as BuildDoctrineId)
}

/**
 * Doctrine is choosable in the shop after clearing `unlockWave - 1`
 * (intermission before that wave's combat), matching Auto-Next's pre-wave gate.
 */
export function doctrineAvailableAtWave(wave: number, unlockWave = DOCTRINE_UNLOCK_WAVE): boolean {
  return wave >= Math.max(1, unlockWave - 1)
}

/** Doctrines the player may commit to at the current shop wave. */
export function doctrinesAvailableAtWave(wave: number): BuildDoctrineDef[] {
  return BUILD_DOCTRINES.filter((d) => doctrineAvailableAtWave(wave, d.unlockWave))
}

/** Doctrine Rank-Ups II / III (#26): deepen bonuses & penalties at mid/late run milestones. */
export function doctrineRankForWave(wave: number, researchBonusWaves = 0): { rank: 1 | 2 | 3; mult: number } {
  const eff = wave + Math.max(0, researchBonusWaves)
  if (eff >= 50) return { rank: 3, mult: 1.65 }
  if (eff >= 30) return { rank: 2, mult: 1.3 }
  return { rank: 1, mult: 1.0 }
}
