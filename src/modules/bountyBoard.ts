export type BountyId = 'nest_buster' | 'hex_hunter' | 'bailiff_breaker' | 'elite_slayer'

export type TavernBountyDef = {
  id: BountyId
  name: string
  blurb: string
  targetDefIds: string[]
  targetKills: number
  /** Run-only reward when claimed (fails closed if targetKills not reached). */
  rewardGems: number
  rewardLuck: number
}

/** Data-driven Tavern Bounty Board (#46). Uses existing run kill counts; fails closed if unmet. */
export const TAVERN_BOUNTIES: TavernBountyDef[] = [
  {
    id: 'nest_buster',
    name: 'Nest Buster',
    blurb: 'Slay 2 Blight Nests or Cathedrals this run -> +1 Gem & +4% relic luck.',
    targetDefIds: ['blight_nest', 'blight_cathedral'],
    targetKills: 2,
    rewardGems: 1,
    rewardLuck: 0.04,
  },
  {
    id: 'hex_hunter',
    name: 'Hex Hunter',
    blurb: 'Slay 2 Hex Channelers this run -> +1 Gem & +5% relic luck.',
    targetDefIds: ['hex_channeler'],
    targetKills: 2,
    rewardGems: 1,
    rewardLuck: 0.05,
  },
  {
    id: 'bailiff_breaker',
    name: 'Bailiff Breaker',
    blurb: 'Slay 1 Clockwork Bailiff midboss this run -> +2 Gems & +6% relic luck.',
    targetDefIds: ['clockwork_bailiff'],
    targetKills: 1,
    rewardGems: 2,
    rewardLuck: 0.06,
  },
  {
    id: 'elite_slayer',
    name: 'Vanguard Culler',
    blurb: 'Slay 6 Elites (Ogre / Aegis / Frenzy) this run -> +1 Gem & +4% relic luck.',
    targetDefIds: ['ogre_brute', 'aegis_warden', 'frenzy_raider'],
    targetKills: 6,
    rewardGems: 1,
    rewardLuck: 0.04,
  },
]

export function bountyProgress(def: TavernBountyDef, killsByType: Record<string, number>): number {
  return def.targetDefIds.reduce((sum, id) => sum + Math.max(0, killsByType[id] ?? 0), 0)
}

export function canClaimBounty(
  def: TavernBountyDef,
  killsByType: Record<string, number>,
  claimed: string[],
): boolean {
  if (claimed.includes(def.id)) return false
  return bountyProgress(def, killsByType) >= def.targetKills
}
