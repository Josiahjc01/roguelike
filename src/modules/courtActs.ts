import type { EnemyFaction } from '../game/data/enemies'

export type CourtActDef = {
  id: string
  name: string
  fromWave: number
  toWave: number
  /** Dominant faction forced to >= 70% weight during invasion beats. */
  dominantFaction: EnemyFaction
  invasionWaves: number[]
  midbossWave: number
  capstoneBossWave: number
  blurb: string
}

/** "Court of Thorns" late act structure (W50–80 data chapters, #31 & #52). */
export const COURT_ACTS: CourtActDef[] = [
  {
    id: 'act_iron_vanguard',
    name: 'Act I: Iron Vanguard',
    fromWave: 50,
    toWave: 59,
    dominantFaction: 'iron_legion',
    invasionWaves: [52, 53, 54],
    midbossWave: 58,
    capstoneBossWave: 50,
    blurb: 'Iron Legion siege columns led by Mirror Matriarch and Sky Rafts.',
  },
  {
    id: 'act_spore_tithe',
    name: 'Act II: Spore Tithe',
    fromWave: 60,
    toWave: 69,
    dominantFaction: 'spore_cabal',
    invasionWaves: [62, 63, 64],
    midbossWave: 67,
    capstoneBossWave: 60,
    blurb: 'Spore Cabal invasion led by Siege Hydra, Hex Channelers, and Blight Cathedrals.',
  },
  {
    id: 'act_court_of_thorns',
    name: 'Act III: Court of Thorns',
    fromWave: 70,
    toWave: 80,
    dominantFaction: 'goblin_court',
    invasionWaves: [72, 73, 74],
    midbossWave: 75,
    capstoneBossWave: 80,
    blurb: 'Full Court of Thorns finale culminating in W80 Duo Boss siege.',
  },
]

export function courtActForWave(wave: number): CourtActDef | null {
  return COURT_ACTS.find((a) => wave >= a.fromWave && wave <= a.toWave) ?? null
}

/** Returns the dominant invasion faction if this wave is a 70%+ faction invasion wave (#31). */
export function factionInvasionForWave(wave: number): EnemyFaction | null {
  const act = courtActForWave(wave)
  if (act && act.invasionWaves.includes(wave)) return act.dominantFaction
  // Also offer earlier soft-wall faction invasion previews at W35-36 (Spore) and W46-47 (Iron)
  if (wave === 35 || wave === 36) return 'spore_cabal'
  if (wave === 46 || wave === 47) return 'iron_legion'
  return null
}
