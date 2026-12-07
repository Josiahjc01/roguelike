import type { TavernSpyState } from './tavern'

export type HubSynergyId =
  | 'alchemists_brew'
  | 'field_botanist'
  | 'tavern_weather_watch'
  | 'grand_keep_council'
  | 'shadow_syndicate'
  | 'storm_accord'

export type HubSynergyDef = {
  id: HubSynergyId
  name: string
  hubs: string
  blurb: string
  critChanceAdd?: number
  critMultAdd?: number
  goldPctAdd?: number
  waveGoldPctAdd?: number
  tapPctAdd?: number
  moatDpsMultAdd?: number
  bossTapMultAdd?: number
  luckAdd?: number
  crownMultAdd?: number
  pierceAdd?: number
  towerMultAdd?: number
  shamanWeightMultAdd?: number
}

export type HubSynergyInput = {
  researchRanks?: Record<string, number>
  envRanks?: Record<string, number>
  tavernSpy?: TavernSpyState | null
  tavernHasLoan?: boolean
  tavernGambles?: number
}

/**
 * Evaluate active Lab <-> Tavern <-> Env cross-hub synergies (#24).
 * Rewards players who weave all three intermission hubs together instead of treating them as isolated menus.
 */
export function activeHubSynergies(input: HubSynergyInput): HubSynergyDef[] {
  const labRanks = Object.values(input.researchRanks ?? {}).reduce((s, n) => s + Math.max(0, Number(n) || 0), 0)
  const envOwned = Object.values(input.envRanks ?? {}).filter((n) => (Number(n) || 0) > 0).length
  const tavernActive = Boolean(input.tavernSpy) || Boolean(input.tavernHasLoan) || (input.tavernGambles ?? 0) > 0

  const out: HubSynergyDef[] = []

  if (labRanks >= 2 && Boolean(input.tavernSpy)) {
    out.push({
      id: 'alchemists_brew',
      name: "Alchemist's Brew",
      hubs: 'Lab + Tavern',
      blurb: '+8% crit chance & +15% gold on your Spied wave.',
      critChanceAdd: 0.08,
      goldPctAdd: 0.15,
    })
  }

  if (labRanks >= 3 && envOwned >= 1) {
    out.push({
      id: 'field_botanist',
      name: 'Field Botanist',
      hubs: 'Lab + Env',
      blurb: '+15% moat DPS & +8% tap damage.',
      moatDpsMultAdd: 0.15,
      tapPctAdd: 0.08,
    })
  }

  if (envOwned >= 1 && (Boolean(input.tavernHasLoan) || (input.tavernGambles ?? 0) > 0)) {
    out.push({
      id: 'tavern_weather_watch',
      name: 'Tavern Weather Watch',
      hubs: 'Tavern + Env',
      blurb: '+15% wave bonus gold & +0.2x crit power.',
      waveGoldPctAdd: 0.15,
      critMultAdd: 0.2,
    })
  }

  if (labRanks >= 2 && envOwned >= 1 && tavernActive) {
    out.push({
      id: 'grand_keep_council',
      name: 'Grand Keep Council',
      hubs: 'Lab + Tavern + Env',
      blurb: '+12% boss damage & +6% relic luck.',
      bossTapMultAdd: 0.12,
      luckAdd: 0.06,
    })
  }

  if (envOwned >= 1 && (Boolean(input.tavernSpy) || (input.tavernGambles ?? 0) > 0)) {
    out.push({
      id: 'shadow_syndicate',
      name: 'Shadow Syndicate',
      hubs: 'Tavern + Env Conspiracy',
      blurb: '+15% crowns & +20% shaman rate for high-stakes bounty farming.',
      crownMultAdd: 0.15,
      shamanWeightMultAdd: 0.2,
    })
  }

  if (labRanks >= 2 && (input.envRanks?.['env_thunder_season'] ?? 0) > 0) {
    out.push({
      id: 'storm_accord',
      name: 'Storm Accord',
      hubs: 'Lab + Thunder Season',
      blurb: '+15% tower DPS & +8% armor pierce during storm sieges.',
      towerMultAdd: 0.15,
      pierceAdd: 0.08,
    })
  }

  return out
}
