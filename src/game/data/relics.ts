import type { Effect } from './effects'

/**
 * Run-only collectibles. Phase 1 keeps the catalog empty.
 * Phase 2 fills RELICS and raises RunSim.luck; rolls already happen at wave clear.
 */
export type RelicDef = {
  id: string
  name: string
  blurb: string
  weight: number
  maxStacks: number
  effects: Effect[]
}

export type HeldRelic = {
  id: string
  stacks: number
}

export const RELICS: RelicDef[] = []

export function relicById(id: string): RelicDef | undefined {
  return RELICS.find((relic) => relic.id === id)
}

/** Luck is 0..1. An empty catalog or a failed roll returns null. */
export function rollRelicDrop(luck: number, rng: () => number, held: HeldRelic[]): RelicDef | null {
  if (RELICS.length === 0 || luck <= 0 || rng() > luck) return null
  const pool = RELICS.filter((relic) => {
    const have = held.find((item) => item.id === relic.id)
    return !have || have.stacks < relic.maxStacks
  })
  if (pool.length === 0) return null
  const total = pool.reduce((sum, relic) => sum + relic.weight, 0)
  let cursor = rng() * total
  for (const relic of pool) {
    cursor -= relic.weight
    if (cursor <= 0) return relic
  }
  return pool[pool.length - 1] ?? null
}
