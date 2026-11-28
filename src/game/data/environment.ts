import envJson from './json/environmental_effects.json'
import { mapRawEffect, type Effect } from './effects'

export type EnvironmentalEffectDef = {
  id: string
  name: string
  description: string
  currency: string
  baseCost: number
  maxLevel: number
  growth: number
  effects: Effect[]
}

type RawEnvNode = {
  id: string
  name: string
  description: string
  currency: string
  base_cost: number
  max_level: number
  effect: Array<{ stat: string; op: string; base?: number; per_level: { type?: string; params: { step?: number; cap?: number; ratio?: number } } }>
  cost_curve?: { params?: { growth?: number } }
}

export const ENVIRONMENTAL_EFFECTS: EnvironmentalEffectDef[] = (envJson.nodes as RawEnvNode[]).map((raw) => ({
  id: raw.id,
  name: raw.name,
  description: raw.description,
  currency: raw.currency,
  baseCost: raw.base_cost,
  maxLevel: raw.max_level,
  growth: raw.cost_curve?.params?.growth ?? 1.6,
  effects: raw.effect
    .map((e) => mapRawEffect(e))
    .filter((e): e is Effect => e !== null),
}))

export function envEffectById(id: string): EnvironmentalEffectDef | undefined {
  return ENVIRONMENTAL_EFFECTS.find((e) => e.id === id)
}

/** Gem price of the next level (base_cost x growth^level, rounded). */
export function envCost(def: EnvironmentalEffectDef, level: number): number {
  return Math.max(1, Math.round(def.baseCost * Math.pow(def.growth, level)))
}
