import type { RunSim } from '../sim/sim'

export type BiomeKey = 'field' | 'field_twilight' | 'field_swamp' | 'field_night' | 'field_storm' | 'field_ash'

export type EnvLook = {
  biome: BiomeKey
  /** Soft multiply tint on the field plate (null = clear). */
  tint: number | null
  moteColor: number
  moteAlpha: number
  rain: boolean
  fog: boolean
  thunder: boolean
}

const DEFAULT: EnvLook = {
  biome: 'field',
  tint: null,
  moteColor: 0xfff4c2,
  moteAlpha: 0.35,
  rain: false,
  fog: false,
  thunder: false,
}

/** Highest owned env id wins for look; wave bands fill in when no env purchase drives a plate. */
export function resolveEnvLook(sim: RunSim, texturesExist: (key: string) => boolean): EnvLook {
  const ranks = sim.envRanks ?? {}
  const owned = Object.entries(ranks)
    .filter(([, lvl]) => (lvl ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0) || a[0].localeCompare(b[0]))
    .map(([id]) => id)

  let look: EnvLook = { ...DEFAULT }

  // Wave-band plates when nothing stronger is owned: field → twilight (≥11) → swamp (≥16) → night (≥21).
  if (sim.wave >= 45 && texturesExist('field_ash')) {
    look = {
      ...look,
      biome: 'field_ash',
      moteColor: 0xff9a52,
      moteAlpha: 0.6,
      tint: 0xd0b098,
    }
  } else if (sim.wave >= 30 && texturesExist('field_storm')) {
    look = {
      ...look,
      biome: 'field_storm',
      moteColor: 0xffe08a,
      moteAlpha: 0.55,
      tint: 0x9aa4c4,
      thunder: true,
    }
  } else if (sim.wave >= 21 && texturesExist('field_night')) {
    look = {
      ...look,
      biome: 'field_night',
      moteColor: 0xa8c8ff,
      moteAlpha: 0.55,
      tint: 0xb8c8e8,
    }
  } else if (sim.wave >= 16 && texturesExist('field_swamp')) {
    look = {
      ...look,
      biome: 'field_swamp',
      moteColor: 0xb8e090,
      moteAlpha: 0.55,
      tint: 0xb8c898,
      fog: true,
    }
  } else if (sim.wave >= 11 && texturesExist('field_twilight')) {
    look = {
      ...look,
      biome: 'field_twilight',
      moteColor: 0x9ce4ff,
      moteAlpha: 0.72,
    }
  }

  for (const id of owned) {
    switch (id) {
      case 'env_twilight':
        if (texturesExist('field_twilight')) {
          look.biome = 'field_twilight'
          look.moteColor = 0x9ce4ff
          look.moteAlpha = 0.78
          look.tint = 0xc8d8f0
        }
        break
      case 'env_full_moon':
        if (texturesExist('field_night')) {
          look.biome = 'field_night'
          look.moteColor = 0xe8f0ff
          look.moteAlpha = 0.7
          look.tint = 0xd0d8f0
        } else if (texturesExist('field_twilight')) {
          look.biome = 'field_twilight'
          look.moteColor = 0xe8f0ff
          look.moteAlpha = 0.7
          look.tint = 0xd8e0f8
        }
        break
      case 'env_cursed_fog':
        look.fog = true
        look.tint = look.tint ?? 0xb8c0a8
        look.moteColor = 0xc8e0b0
        look.moteAlpha = 0.4
        break
      case 'env_rainstorm':
        look.rain = true
        look.tint = 0xa8b8c8
        look.moteColor = 0xb0c8e0
        look.moteAlpha = 0.25
        break
      case 'env_thunder_season':
        look.thunder = true
        look.rain = true
        look.tint = 0x9088a0
        look.moteColor = 0xffe08a
        look.moteAlpha = 0.45
        break
      case 'env_sunny_meadow':
        if (look.biome === 'field') {
          look.tint = 0xffe8b0
          look.moteColor = 0xfff0a0
          look.moteAlpha = 0.55
        }
        break
      case 'env_mushroom_grove':
        look.tint = 0xc8e0b0
        look.moteColor = 0xb0ff90
        look.moteAlpha = 0.5
        break
      case 'env_mudslide':
        look.tint = 0xc8a878
        look.moteColor = 0xd0b080
        look.moteAlpha = 0.3
        if (sim.wave >= 16 && texturesExist('field_night') && look.biome === 'field') {
          // muddy pass leans into the later plate without forcing night early
          look.tint = 0xb89868
        }
        break
      case 'env_harvest_festival':
        look.tint = look.tint ?? 0xffd090
        look.moteColor = 0xffc857
        look.moteAlpha = Math.max(look.moteAlpha, 0.5)
        break
      case 'env_goblin_payday':
        look.moteColor = 0xffd35a
        look.moteAlpha = Math.max(look.moteAlpha, 0.45)
        break
      case 'env_blood_tide':
        look.tint = 0xd89090
        look.moteColor = 0xff7a7a
        look.moteAlpha = 0.5
        break
      case 'env_hive_wind':
        look.fog = true
        look.tint = 0xb4d888
        look.moteColor = 0x8ef078
        look.moteAlpha = 0.55
        break
      case 'env_mirror_frost':
        look.tint = 0xb8d8f8
        look.moteColor = 0xd8f0ff
        look.moteAlpha = 0.65
        break
      default:
        break
    }
  }

  if (!texturesExist(look.biome)) look.biome = 'field'
  return look
}
