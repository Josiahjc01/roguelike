import { ascensionBlocksHorn } from './ascension'
import { waveBossId } from './waveScaling'

export type BossOverlayId = 'escort_vanguard' | 'treasury_embargo' | 'horn_tax'

export type BossOverlayDef = {
  id: BossOverlayId
  name: string
  blurb: string
  escortIds?: string[]
  killGoldMult?: number
  clearBonusMult?: number
  hornCdPenaltyS?: number
  mutedHornFallbackSpeedMult?: number
}

export const BOSS_OVERLAYS: BossOverlayDef[] = [
  {
    id: 'escort_vanguard',
    name: 'Escort Vanguard',
    blurb: 'Two veteran elites flank the boss on entry.',
    escortIds: ['ogre_brute', 'goblin_shieldbearer'],
  },
  {
    id: 'treasury_embargo',
    name: 'Treasury Embargo',
    blurb: '-20% kill gold during the boss fight, +25% wave clear payout on victory.',
    killGoldMult: 0.8,
    clearBonusMult: 1.25,
  },
  {
    id: 'horn_tax',
    name: 'Horn Tax',
    blurb: 'War Horn cooldown +4s this wave (if Horn is muted by Ascension, boss gains +12% speed instead).',
    hornCdPenaltyS: 4,
    mutedHornFallbackSpeedMult: 1.12,
  },
]

/** Deterministic boss-gate overlay for boss waves >= 20. */
export function bossOverlayForWave(wave: number, seed: number): BossOverlayDef | null {
  if (wave < 20 || !waveBossId(wave)) return null
  const idx = Math.abs((wave * 7 + seed) | 0) % BOSS_OVERLAYS.length
  return BOSS_OVERLAYS[idx] ?? null
}

/** Telegraph line that stays truthful even when Ascension muted_horn is active. */
export function bossOverlayTelegraph(overlay: BossOverlayDef, ascensionMods: string[] = []): string {
  if (overlay.id === 'horn_tax' && ascensionBlocksHorn(ascensionMods)) {
    return `${overlay.name} (Muted Horn active): Boss gains +12% speed!`
  }
  return `${overlay.name}: ${overlay.blurb}`
}
