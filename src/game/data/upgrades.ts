import type { Effect } from './effects'
import { effectLine } from './effects'

export type UpgradeSection = 'hands' | 'gate' | 'yard'

export type UpgradeDef = {
  id: string
  name: string
  section: UpgradeSection
  blurb: string
  maxLevel: number
  baseCost: number
  growth: number
  effects: Effect[]
}

export const SECTION_LABEL: Record<UpgradeSection, string> = {
  hands: 'Hands',
  gate: 'Gate',
  yard: 'Yard',
}

export const UPGRADES: UpgradeDef[] = [
  {
    id: 'whetstone',
    name: 'Whetstone',
    section: 'hands',
    blurb: 'The whole plan.',
    maxLevel: 10,
    baseCost: 12,
    growth: 1.46,
    effects: [{ kind: 'tapFlat', amount: 1 }],
  },
  {
    id: 'bigSwings',
    name: 'Big Swings',
    section: 'hands',
    blurb: 'More out of every tap.',
    maxLevel: 6,
    baseCost: 36,
    growth: 1.52,
    effects: [{ kind: 'tapPct', amount: 0.04 }],
  },
  {
    id: 'fourLeaf',
    name: 'Four-Leaf',
    section: 'hands',
    blurb: 'Crits are just ruder taps.',
    maxLevel: 6,
    baseCost: 24,
    growth: 1.48,
    effects: [{ kind: 'critChance', amount: 0.025 }],
  },
  {
    id: 'meanElbow',
    name: 'Mean Elbow',
    section: 'hands',
    blurb: 'Crits hit harder. You still swing.',
    maxLevel: 5,
    baseCost: 32,
    growth: 1.5,
    effects: [{ kind: 'critMult', amount: 0.1 }],
  },
  {
    id: 'extraStone',
    name: 'Extra Stone',
    section: 'gate',
    blurb: 'More gate. The horde is still your job.',
    maxLevel: 6,
    baseCost: 30,
    growth: 1.5,
    effects: [{ kind: 'maxHp', amount: 4 }],
  },
  {
    id: 'ironBands',
    name: 'Iron Bands',
    section: 'gate',
    blurb: 'Shaves a point off a hit. Never the whole hit.',
    maxLevel: 5,
    baseCost: 34,
    growth: 1.48,
    effects: [{ kind: 'armor', amount: 1 }],
  },
  {
    id: 'dampMoss',
    name: 'Damp Moss',
    section: 'gate',
    blurb: 'Slow mending. It will not out-heal a crowd.',
    maxLevel: 5,
    baseCost: 32,
    growth: 1.5,
    effects: [{ kind: 'regen', amount: 0.08 }],
  },
  {
    id: 'briar',
    name: 'Briar Patch',
    section: 'yard',
    blurb: 'Slows the last steps. Does not swing.',
    maxLevel: 4,
    baseCost: 28,
    growth: 1.5,
    effects: [{ kind: 'zoneSlow', amount: 0.08 }],
  },
  {
    id: 'coinPurse',
    name: 'Coin Purse',
    section: 'yard',
    blurb: 'A little more gold, so you can buy more taps.',
    maxLevel: 4,
    baseCost: 26,
    growth: 1.48,
    effects: [{ kind: 'goldPct', amount: 0.08 }],
  },
  {
    id: 'pennyStorm',
    name: 'Penny Storm',
    section: 'yard',
    blurb: 'A bolt worth a fraction of a tap. Keep tapping.',
    maxLevel: 3,
    baseCost: 55,
    growth: 1.58,
    effects: [{ kind: 'lightning', amount: 0.1 }],
  },
]

const BY_ID = new Map(UPGRADES.map((upgrade) => [upgrade.id, upgrade]))

export function upgradeById(id: string): UpgradeDef {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Unknown upgrade ${id}`)
  return found
}

export function upgradeSummary(def: UpgradeDef): string {
  return def.effects.map((effect) => effectLine(effect.kind, effect.amount)).join(', ')
}
