import relicsJson from './json/relics.json'
import { clamp } from '../balance'
import type { Effect, EffectKind } from './effects'

export type RelicTier = 'common' | 'rare' | 'epic' | 'legendary'

export type RelicDef = {
  id: string
  name: string
  description: string
  blurb: string
  effectSubtext: string
  tier: RelicTier
  minWave: number
  weight: number
  maxStacks: number
  iconKey: string
  splashKey: string
  effects: Effect[]
}

export type HeldRelic = {
  id: string
  stacks: number
}

export type RelicTierRule = {
  minWave: number
  weight: number
  frame: string
  maxCopies: number
  maxStacks: number
}

type RawRelicJson = {
  tiers: Record<RelicTier, RelicTierRule>
  drops: {
    minWave: number
    baseChance: number
    luckScale: number
    chanceCap: number
    luck_mult_default: number
    maxPerRun: number
  }
  stacking: {
    copyFalloff: number
  }
  items: Array<{
    id: string
    name: string
    description: string
    blurb: string
    effectSubtext: string
    tier: RelicTier
    minWave: number
    weight: number
    maxStacks: number
    iconKey: string
    splashKey: string
    effects: Array<{ kind: string; amount: number }>
  }>
}

const RAW = relicsJson as unknown as RawRelicJson

export const RELIC_TIERS = RAW.tiers
export const RELIC_DROP_RULES = RAW.drops
export const RELIC_COPY_FALLOFF = RAW.stacking.copyFalloff

export const RELICS: RelicDef[] = RAW.items.map((item) => ({
  id: item.id,
  name: item.name,
  description: item.description,
  blurb: item.blurb,
  effectSubtext: item.effectSubtext,
  tier: item.tier,
  minWave: item.minWave,
  weight: item.weight,
  maxStacks: item.maxStacks,
  iconKey: item.iconKey,
  splashKey: item.splashKey,
  effects: item.effects.map((e) => ({ kind: e.kind as EffectKind, amount: e.amount })),
}))

const BY_ID = new Map(RELICS.map((r) => [r.id, r]))

export function relicById(id: string): RelicDef | undefined {
  return BY_ID.get(id)
}

/** Total effective multiplier for k copies (100%, 50%, 25%, ...). */
export function relicStackedScale(stacks: number): number {
  let total = 0
  for (let i = 0; i < stacks; i++) {
    total += Math.pow(RELIC_COPY_FALLOFF, i)
  }
  return total
}

/** chance = min(0.15, 0.05 * (1 + 2 * luck) * luck_mult) */
export function relicDropChance(luck: number, luckMult = RELIC_DROP_RULES.luck_mult_default): number {
  const clampedLuck = clamp(luck, 0, 1)
  return Math.min(
    RELIC_DROP_RULES.chanceCap,
    RELIC_DROP_RULES.baseChance * (1 + RELIC_DROP_RULES.luckScale * clampedLuck) * luckMult,
  )
}

export type RelicRollResult = {
  relic: RelicDef | null
  fallbackGoldMult: number
}

/**
 * One roll at the start of a wave with wave >= minWave (10).
 * Max 4 distinct/total pickups per run.
 */
export function rollWaveRelic(
  wave: number,
  luck: number,
  rng: () => number,
  held: HeldRelic[],
  luckMult = RELIC_DROP_RULES.luck_mult_default,
  forceDrop = false,
): RelicRollResult {
  const totalHeld = held.reduce((sum, h) => sum + h.stacks, 0)
  if (RELICS.length === 0 || wave < RELIC_DROP_RULES.minWave || totalHeld >= RELIC_DROP_RULES.maxPerRun) {
    return { relic: null, fallbackGoldMult: 0 }
  }

  if (!forceDrop) {
    const chance = relicDropChance(luck, luckMult)
    if (rng() >= chance) return { relic: null, fallbackGoldMult: 0 }
  }

  const clampedLuck = clamp(luck, 0, 1)
  const unlockedTiers = (Object.entries(RELIC_TIERS) as Array<[RelicTier, RelicTierRule]>).filter(
    ([tier, rule]) =>
      rule.minWave <= wave && RELICS.some((r) => r.tier === tier && r.minWave <= wave),
  )
  if (unlockedTiers.length === 0) return { relic: null, fallbackGoldMult: 0 }

  const weightedTiers = unlockedTiers.map(([tier, rule]) => ({
    tier,
    weight: tier === 'common' ? rule.weight : rule.weight * (1 + clampedLuck),
  }))
  const tierTotal = weightedTiers.reduce((s, t) => s + t.weight, 0)
  let tierCursor = rng() * tierTotal
  let chosenTier = weightedTiers[weightedTiers.length - 1].tier
  for (const t of weightedTiers) {
    tierCursor -= t.weight
    if (tierCursor <= 0) {
      chosenTier = t.tier
      break
    }
  }

  const tierItems = RELICS.filter((r) => r.tier === chosenTier && r.minWave <= wave)
  const pickFromTier = (): RelicDef | null => {
    if (tierItems.length === 0) return null
    const totalW = tierItems.reduce((s, r) => s + r.weight, 0)
    let c = rng() * totalW
    for (const r of tierItems) {
      c -= r.weight
      if (c <= 0) return r
    }
    return tierItems[tierItems.length - 1] ?? null
  }

  const isCapped = (r: RelicDef) => {
    const h = held.find((entry) => entry.id === r.id)
    return Boolean(h && h.stacks >= r.maxStacks)
  }

  let candidate = pickFromTier()
  if (candidate && isCapped(candidate)) {
    // One in-tier reroll, then 10x kill gold fallback
    candidate = pickFromTier()
    if (candidate && isCapped(candidate)) {
      return { relic: null, fallbackGoldMult: 10 }
    }
  }

  return { relic: candidate, fallbackGoldMult: 0 }
}
