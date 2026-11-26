import type { Effect } from './effects'

export type MetaRequire = { id: string; rank: number }

export type MetaNode = {
  id: string
  name: string
  blurb: string
  x: number
  y: number
  maxRank: number
  costs: number[]
  requires: MetaRequire[]
  effects: Effect[]
}

/** Positions are percentages of the right-hand book page. */
export const META_NODES: MetaNode[] = [
  {
    id: 'keenTap',
    name: 'Keen Tap',
    blurb: 'Start each run tapping harder. Buy this first.',
    x: 27,
    y: 8,
    maxRank: 3,
    costs: [5, 250, 500],
    requires: [],
    effects: [{ kind: 'tapPct', amount: 0.36 }],
  },
  {
    id: 'luckyEye',
    name: 'Lucky Eye',
    blurb: 'A small, smug bonus to crit chance.',
    x: 27,
    y: 32,
    maxRank: 3,
    costs: [8, 12, 18],
    requires: [{ id: 'keenTap', rank: 1 }],
    effects: [{ kind: 'critChance', amount: 0.02 }],
  },
  {
    id: 'heavyCrits',
    name: 'Heavy Crits',
    blurb: 'Crits arrive with more opinion.',
    x: 27,
    y: 56,
    maxRank: 3,
    costs: [9, 14, 20],
    requires: [{ id: 'luckyEye', rank: 1 }],
    effects: [{ kind: 'critMult', amount: 0.08 }],
  },
  {
    id: 'longGrass',
    name: 'Long Grass',
    blurb: 'The meadow drags feet. More time to tap.',
    x: 27,
    y: 80,
    maxRank: 3,
    costs: [8, 12, 16],
    requires: [{ id: 'keenTap', rank: 1 }],
    effects: [{ kind: 'globalSlow', amount: 0.035 }],
  },
  {
    id: 'extraStone',
    name: 'Extra Stone',
    blurb: 'A thicker gate between runs. It still needs you.',
    x: 73,
    y: 8,
    maxRank: 3,
    costs: [8, 12, 18],
    requires: [],
    effects: [{ kind: 'maxHp', amount: 4 }],
  },
  {
    id: 'coinPurse',
    name: 'Coin Purse',
    blurb: 'More gold. Spend it on taps.',
    x: 73,
    y: 32,
    maxRank: 3,
    costs: [7, 11, 16],
    requires: [{ id: 'keenTap', rank: 1 }],
    effects: [{ kind: 'goldPct', amount: 0.08 }],
  },
  {
    id: 'ironBands',
    name: 'Iron Bands',
    blurb: 'A little less off every hit at the door.',
    x: 73,
    y: 56,
    maxRank: 3,
    costs: [8, 12, 16],
    requires: [{ id: 'extraStone', rank: 1 }],
    effects: [{ kind: 'armor', amount: 1 }],
  },
  {
    id: 'dampMoss',
    name: 'Damp Moss',
    blurb: 'The stones drink dew. Slowly. Not a strategy.',
    x: 73,
    y: 80,
    maxRank: 2,
    costs: [8, 14],
    requires: [{ id: 'extraStone', rank: 1 }],
    effects: [{ kind: 'regen', amount: 0.06 }],
  },
]

const BY_ID = new Map(META_NODES.map((node) => [node.id, node]))

export function metaById(id: string): MetaNode {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Unknown meta node ${id}`)
  return found
}

export function metaRequirementsMet(node: MetaNode, ranks: Record<string, number>): boolean {
  return node.requires.every((req) => (ranks[req.id] ?? 0) >= req.rank)
}
