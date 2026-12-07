import type { BiomeKey } from '../game/view/biome'
import type { BuildDoctrineId } from './buildIdentity'

export type BiomeCombatRule = {
  biome: BiomeKey
  name: string
  blurb: string
  critChanceAdd: number
  critMultAdd: number
  globalSlowAdd: number
  moatDpsMultAdd: number
  towerMultAdd: number
  flyingMultAdd: number
  goldPctAdd?: number
  hornDurationAdd?: number
  enemyCountMultAdd?: number
  enemySpeedMult: number
  batWeightMult: number
  shamanWeightMult: number
  moleWeightMult: number
  wardenWeightMult: number
  synergyEnvs: string[]
  synergyActive: boolean
  synergyBlurb: string
}

/** Resolve active biome purely from wave band, owned envs, and optional Legacy stage depth (#22, #23). */
export function resolveBiomeKey(
  wave: number,
  envRanks: Record<string, number> = {},
  legacyStageTotal = 0,
): BiomeKey {
  let biome: BiomeKey = 'field'
  if (wave >= 45 && legacyStageTotal >= 8) biome = 'field_ash'
  else if (wave >= 30) biome = 'field_storm'
  else if (wave >= 21) biome = 'field_night'
  else if (wave >= 16) biome = 'field_swamp'
  else if (wave >= 11) biome = 'field_twilight'

  const owned = Object.entries(envRanks)
    .filter(([, lvl]) => (lvl ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0) || a[0].localeCompare(b[0]))
    .map(([id]) => id)

  for (const id of owned) {
    if (id === 'env_twilight') biome = 'field_twilight'
    else if (id === 'env_full_moon') biome = 'field_night'
    else if (id === 'env_thunder_season') biome = 'field_storm'
    else if (id === 'env_cursed_fog' || id === 'env_mushroom_grove') {
      if (wave >= 16) biome = 'field_swamp'
    }
  }
  return biome
}

/** Doctrine x Biome "Field Manual" synergy (#44): tiny capped bonus when doctrine matches biome. */
export function doctrineBiomeBonus(
  doctrine: BuildDoctrineId | null | undefined,
  biome: BiomeKey,
): { critChanceAdd?: number; moatDpsMultAdd?: number; towerMultAdd?: number; goldPctAdd?: number } {
  if (!doctrine) return {}
  if (doctrine === 'briar_gate' && biome === 'field_swamp') return { moatDpsMultAdd: 0.1 }
  if (doctrine === 'keep_bulwark' && (biome === 'field_night' || biome === 'field_storm')) return { towerMultAdd: 0.1 }
  if (doctrine === 'crit_chorus' && biome === 'field_twilight') return { critChanceAdd: 0.03 }
  if (doctrine === 'treasury_scald' && biome === 'field_ash') return { goldPctAdd: 0.1 }
  return {}
}

/** Compute active biome combat modifiers, env synergies, and Ascension Tier II+ weight moderation (#22, #23, #24). */
export function biomeCombatRule(
  wave: number,
  envRanks: Record<string, number> = {},
  ascensionTier = 0,
  legacyStageTotal = 0,
): BiomeCombatRule {
  const biome = resolveBiomeKey(wave, envRanks, legacyStageTotal)
  const hasAny = (ids: string[]) => ids.some((id) => (envRanks[id] ?? 0) > 0)
  // #24 Prevent biome enemy weight amps from double-dipping harshly with Ascension Tier II+
  const tierDamp = ascensionTier >= 2 ? 0.85 : 1

  if (biome === 'field_ash') {
    const synergyEnvs = ['env_blood_tide', 'env_cursed_fog']
    const synergyActive = hasAny(synergyEnvs)
    return {
      biome,
      name: 'Ash Meadow',
      blurb: 'Post-prestige scars: +10% enemy count, -8% gold, +1s War Horn duration.',
      critChanceAdd: 0,
      critMultAdd: 0,
      globalSlowAdd: 0,
      moatDpsMultAdd: 0,
      towerMultAdd: 0,
      flyingMultAdd: 0,
      goldPctAdd: -0.08,
      hornDurationAdd: 1.0 + (synergyActive ? 0.5 : 0),
      enemyCountMultAdd: 0.1,
      enemySpeedMult: 1,
      batWeightMult: 1,
      shamanWeightMult: 1,
      moleWeightMult: 1,
      wardenWeightMult: 1.15 * tierDamp,
      synergyEnvs,
      synergyActive,
      synergyBlurb: 'Ash Synergy: +0.5s extra War Horn duration.',
    }
  }

  if (biome === 'field_storm') {
    const synergyEnvs = ['env_thunder_season', 'env_rainstorm']
    const synergyActive = hasAny(synergyEnvs)
    return {
      biome,
      name: 'Storm Keep Plateau',
      blurb: '+18% tower DPS, -3% crit edge; Wardens & Bombs surge.',
      critChanceAdd: -0.03,
      critMultAdd: 0,
      globalSlowAdd: 0,
      moatDpsMultAdd: 0,
      towerMultAdd: 0.18 + (synergyActive ? 0.15 : 0),
      flyingMultAdd: synergyActive ? 0.15 : 0,
      enemySpeedMult: 1,
      batWeightMult: 1.15 * tierDamp,
      shamanWeightMult: 1,
      moleWeightMult: 1,
      wardenWeightMult: 1.25 * tierDamp,
      synergyEnvs,
      synergyActive,
      synergyBlurb: 'Storm Synergy: +15% tower DPS, +15% vs fliers.',
    }
  }

  // Always label the visual band (never fall through to "Sunlit Meadow" while dusk/mire is up).
  // Full combat teeth land at Wave 20 or when a matching env is owned; earlier waves get a lighter taste
  // so first-run pacing stays in the 5–7 minute band.
  if (biome === 'field_twilight') {
    const synergyEnvs = ['env_twilight', 'env_full_moon']
    const synergyActive = hasAny(synergyEnvs)
    const deep = wave >= 20 || synergyActive
    return {
      biome,
      name: 'Twilight Reach',
      blurb: deep
        ? '+4% crit chance; Bat Swarms surge under dusk.'
        : 'Early dusk on the field — full crit edge at Wave 20 or Twilight/Moon env.',
      critChanceAdd: deep ? 0.04 + (synergyActive ? 0.03 : 0) : 0,
      critMultAdd: synergyActive ? 0.25 : 0,
      globalSlowAdd: 0,
      moatDpsMultAdd: 0,
      towerMultAdd: 0,
      flyingMultAdd: 0,
      enemySpeedMult: 1,
      batWeightMult: (synergyActive ? 1.2 : 1) * tierDamp,
      shamanWeightMult: 1,
      moleWeightMult: 1,
      wardenWeightMult: 1,
      synergyEnvs,
      synergyActive,
      synergyBlurb: 'Twilight Synergy: +3% crit chance, +0.25x crit power.',
    }
  }

  if (biome === 'field_swamp') {
    const synergyEnvs = ['env_mushroom_grove', 'env_mudslide', 'env_cursed_fog', 'env_hive_wind']
    const synergyActive = hasAny(synergyEnvs)
    const deep = wave >= 20 || synergyActive
    return {
      biome,
      name: 'Mire & Spores',
      blurb: deep
        ? '+8% ground slow; Moles +35%, Shamans +25%.'
        : 'Mire settles in — full slow & mole surge at Wave 20 or swamp env.',
      critChanceAdd: 0,
      critMultAdd: 0,
      globalSlowAdd: deep ? 0.08 + (synergyActive ? 0.05 : 0) : 0,
      moatDpsMultAdd: synergyActive ? 0.2 : 0,
      towerMultAdd: 0,
      flyingMultAdd: 0,
      enemySpeedMult: 1,
      batWeightMult: 1,
      shamanWeightMult: (deep ? 1.25 : 1) * tierDamp,
      moleWeightMult: (deep ? 1.35 : 1) * tierDamp,
      wardenWeightMult: 1,
      synergyEnvs,
      synergyActive,
      synergyBlurb: 'Swamp Synergy: +5% ground slow, +20% moat DPS.',
    }
  }

  if (biome === 'field_night') {
    const synergyEnvs = ['env_full_moon', 'env_thunder_season', 'env_mirror_frost']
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
      batWeightMult: 1.35 * tierDamp,
      shamanWeightMult: 1,
      moleWeightMult: 1,
      wardenWeightMult: 1.3 * tierDamp,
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
