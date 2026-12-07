export type BuildDoctrineId = 'crit_chorus' | 'briar_gate' | 'keep_bulwark'

export type BuildDoctrineDef = {
  id: BuildDoctrineId
  name: string
  tagline: string
  unlockWave: number
  /** Positive identity bonuses. */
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
  }
  /** Trade-off penalties that punish unfocused hybrid builds. */
  penalties: {
    towerMultSub?: number
    moatDpsMultSub?: number
    critMultSub?: number
    tapPctSub?: number
    critChanceSub?: number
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
    bonuses: {
      critChanceAdd: 0.12,
      critMultAdd: 0.6,
      hornPowerAdd: 0.2,
    },
    penalties: {
      towerMultSub: 0.3,
      moatDpsMultSub: 0.25,
    },
    blurb: '+12% crit chance, +0.6x crit power, +20% Horn power. Trade-off: -30% tower & -25% moat DPS.',
  },
  {
    id: 'briar_gate',
    name: 'Briar Gate',
    tagline: 'Moat shred, slow-lock & armor pierce',
    unlockWave: DOCTRINE_UNLOCK_WAVE,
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
]

const BY_ID = new Map(BUILD_DOCTRINES.map((d) => [d.id, d]))

export function doctrineById(id: string | null | undefined): BuildDoctrineDef | null {
  if (!id) return null
  return BY_ID.get(id as BuildDoctrineId) ?? null
}

export function isValidDoctrineId(id: unknown): id is BuildDoctrineId {
  return typeof id === 'string' && BY_ID.has(id as BuildDoctrineId)
}
