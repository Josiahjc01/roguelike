/**
 * TapKeep Must #7 — Faction Trim Kits registry (Goblin Court / Spore Cabal / Iron Legion).
 * Maps representative base enemy artKeys to pre-baked faction-trimmed atlas keys and
 * standalone 16x16 prop trim overlays in `public/assets/enemies/factions/faction_trims.png`.
 */
export type InvasionFactionId = 'goblin_court' | 'spore_cabal' | 'iron_legion'

export interface FactionTrimSpec {
  id: InvasionFactionId
  label: string
  paletteHex: readonly [string, string, string, string]
  representativeArtKeys: readonly string[]
  propOverlayFrames: readonly string[]
}

export const FACTION_TRIM_SPECS: Record<InvasionFactionId, FactionTrimSpec> = {
  goblin_court: {
    id: 'goblin_court',
    label: 'Goblin Court',
    paletteHex: ['#3a4c26', '#628442', '#98b862', '#cc3a2e'],
    representativeArtKeys: ['goblin_grunt', 'goblin_sprinter', 'frenzy_raider'],
    propOverlayFrames: ['court_banner', 'court_scrap_pauldron'],
  },
  spore_cabal: {
    id: 'spore_cabal',
    label: 'Spore Cabal',
    paletteHex: ['#3e224e', '#74428c', '#3ea898', '#9cf4d8'],
    representativeArtKeys: ['mushroom_shaman', 'briar_mite', 'hex_channeler'],
    propOverlayFrames: ['cabal_spore_cap', 'cabal_motes'],
  },
  iron_legion: {
    id: 'iron_legion',
    label: 'Iron Legion',
    paletteHex: ['#48403e', '#6f6a6a', '#bab4aa', '#eab544'],
    representativeArtKeys: ['goblin_shieldbearer', 'iron_warden', 'aegis_warden'],
    propOverlayFrames: ['legion_brass_pauldron', 'legion_warrant_seal', 'legion_shield_boss'],
  },
}

export const FACTION_TRIM_ATLAS_KEYS: readonly string[] = [
  'goblin_grunt__goblin_court',
  'goblin_sprinter__goblin_court',
  'frenzy_raider__goblin_court',
  'mushroom_shaman__spore_cabal',
  'briar_mite__spore_cabal',
  'hex_channeler__spore_cabal',
  'goblin_shieldbearer__iron_legion',
  'iron_warden__iron_legion',
  'aegis_warden__iron_legion',
] as const

const FACTION_KEY_SET = new Set<string>(FACTION_TRIM_ATLAS_KEYS)

/**
 * Returns the faction-trimmed atlas key (`${artKey}__${faction}`) if a dedicated
 * variant atlas ships for that enemy/faction pair, otherwise falls back to `artKey`.
 */
export function resolveFactionAtlasKey(artKey: string, faction?: InvasionFactionId): string {
  if (!faction) return artKey
  const candidate = `${artKey}__${faction}`
  return FACTION_KEY_SET.has(candidate) ? candidate : artKey
}
