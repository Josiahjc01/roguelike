import type { BiomeKey } from '../game/view/biome'

export type BiomeCombatRule = {
  biome: BiomeKey
  name: string
  blurb: string
  /** Additive crit chance bonus from the biome. */
  critChanceAdd: number
  /** Additive crit mult bonus from matching env synergy. */
  critMultAdd: number
  /** Additive global slow from the biome (e.g. swamp mire). */
  globalSlowAdd: number
  /** Additive moat DPS multiplier bonus from matching env synergy. */
  moatDpsMultAdd: number
  /** Additive tower DPS multiplier bonus from matching env synergy. */
  towerMultAdd: number
  /** Additive flying damage multiplier from matching env synergy. */
  flyingMultAdd: number
  /** Multiplicative enemy speed factor (1 = neutral). */
  enemySpeedMult: number
  /** Enemy composition weight multipliers. */
  batWeightMult: number
  shamanWeightMult: number
  moleWeightMult: number
  wardenWeightMult: number
  /** Env IDs that trigger this biome's synergy bonus when owned. */
  synergyEnvs: string[]
  synergyActive: boolean
  synergyBlurb: string
}

/** Resolve active biome purely from wave band + owned env ranks (headless-safe for sim & tests). */
export function resolveBiomeKey(wave: number, envRanks: Record<string, number> = {}): BiomeKey {
  let biome: BiomeKey = 'field'
  if (wave >= 21) biome = 'field_night'
  else if (wave >= 16) biome = 'field_swamp'
  else if (wave >= 11) biome = 'field_twilight'

  const owned = Object.entries(envRanks)
    .filter(([, lvl]) => (lvl ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0) || a[0].localeCompare(b[0]))
    .map(([id]) => id)

  for (const id of owned) {
    if (id === 'env_twilight') biome = 'field_twilight'
    else if (id === 'env_full_moon') biome = 'field_night'
    else if (id === 'env_cursed_fog' || id === 'env_mushroom_grove') {
      if (wave >= 16) biome = 'field_swamp'
    }
  }
  return biome
}

/** Compute active biome combat modifiers and env synergy bonuses for a wave. */
export function biomeCombatRule(wave: number, envRanks: Record<string, number> = {}): BiomeCombatRule {
  const biome = resolveBiomeKey(wave, envRanks)
  const hasAny = (ids: string[]) => ids.some((id) => (envRanks[id] ?? 0) > 0)

  if (biome === 'field_twilight' && (wave >= 20 || hasAny(['env_twilight', 'env_full_moon']))) {
    const synergyEnvs = ['env_twilight', 'env_full_moon']
    const synergyActive = hasAny(synergyEnvs)
    return {
      biome,
      name: 'Twilight Reach',
      blurb: '+2% crit edge; Bat Swarms +15% more common.',
      critChanceAdd: 0.04 + (synergyActive ? 0.03 : 0),
      critMultAdd: synergyActive ? 0.25 : 0,
      globalSlowAdd: 0,
      moatDpsMultAdd: 0,
      towerMultAdd: 0,
      flyingMultAdd: 0,
      enemySpeedMult: 1,
      batWeightMult: synergyActive ? 1.2 : 1,
      shamanWeightMult: 1,
      moleWeightMult: 1,
      wardenWeightMult: 1,
      synergyEnvs,
      synergyActive,
      synergyBlurb: 'Twilight Synergy: +5% crit chance, +0.25x crit power.',
    }
  }

  if (biome === 'field_swamp' && (wave >= 20 || hasAny(['env_mushroom_grove', 'env_mudslide', 'env_cursed_fog']))) {
    const synergyEnvs = ['env_mushroom_grove', 'env_mudslide', 'env_cursed_fog']
    const synergyActive = hasAny(synergyEnvs)
    return {
      biome,
      name: 'Mire & Spores',
      blurb: '+8% ground slow; Moles +35%, Shamans +25%.',
      critChanceAdd: 0,
      critMultAdd: 0,
      globalSlowAdd: 0.08 + (synergyActive ? 0.05 : 0),
      moatDpsMultAdd: synergyActive ? 0.2 : 0,
      towerMultAdd: 0,
      flyingMultAdd: 0,
      enemySpeedMult: 1,
      batWeightMult: 1,
      shamanWeightMult: wave >= 20 || synergyActive ? 1.25 : 1,
      moleWeightMult: 1.35,
      wardenWeightMult: 1,
      synergyEnvs,
      synergyActive,
      synergyBlurb: 'Swamp Synergy: +5% ground slow, +20% moat DPS.',
    }
  }

  if (biome === 'field_night') {
    const synergyEnvs = ['env_full_moon', 'env_thunder_season']
    const synergyActive = hasAny(synergyEnvs)
    return {
      biome,
      name: 'Moonlit Siege',
      blurb: 'Fliers +35% bats / +30% Iron Wardens; enemies +8% faster.',
      critChanceAdd: 0,
      critMultAdd: 0,
      globalSlowAdd: 0,
      moatDpsMultAdd: 0,
      towerMultAdd: synergyActive ? 0.12 : 0,
      flyingMultAdd: synergyActive ? 0.25 : 0,
      enemySpeedMult: 1.08,
      batWeightMult: 1.35,
      shamanWeightMult: 1,
      moleWeightMult: 1,
      wardenWeightMult: 1.3,
      synergyEnvs,
      synergyActive,
      synergyBlurb: 'Night Synergy: +25% vs fliers, +12% tower DPS.',
    }
  }

  return {
    biome: 'field',
    name: 'Sunlit Meadow',
    blurb: 'Clear ground — no biome modifiers active.',
    critChanceAdd: 0,
    critMultAdd: 0,
    globalSlowAdd: 0,
    moatDpsMultAdd: 0,
    towerMultAdd: 0,
    flyingMultAdd: 0,
    enemySpeedMult: 1,
    batWeightMult: 1,
    shamanWeightMult: 1,
    moleWeightMult: 1,
    wardenWeightMult: 1,
    synergyEnvs: ['env_sunny_meadow'],
    synergyActive: hasAny(['env_sunny_meadow']),
    synergyBlurb: 'Meadow Synergy: bright sightlines.',
  }
}
