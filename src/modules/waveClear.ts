import { Big } from '../game/num/Big'
import type { WaveStat } from '../game/sim/csv'
import { COPY } from './copy'

/** One row in the wave-cleared DEFEATED list. */
export type DefeatedEnemy = {
  id: string
  count: number
  /** Still badge, e.g. "x6". */
  countLabel: string
}

export type WaveClearTileId = 'tapAccuracy' | 'wastedTaps' | 'gateDamage' | 'goldEarned'

/** Still 03 2×2 tile: Code supplies icon; Logic supplies label + display value. */
export type WaveClearTile = {
  id: WaveClearTileId
  label: string
  /** Ready-to-paint value: "100%", "0", "12". */
  display: string
  raw: number
}

/**
 * Wave-cleared modal bind model (still 03).
 * 2×2: Tap accuracy, Wasted taps, Gate damage, Gold earned + DEFEATED + To the shop.
 */
export type WaveClearSummary = {
  wave: number
  title: string
  accuracyPct: number
  wastedTaps: number
  gateDamage: Big
  goldEarned: Big
  /** Exactly four tiles in still order (row-major 2×2). */
  tiles: [WaveClearTile, WaveClearTile, WaveClearTile, WaveClearTile]
  defeated: DefeatedEnemy[]
  defeatedHeading: string
  toTheShop: string
  taps: number
  hits: number
  kills: number
  durationS: number
  labels: {
    tapAccuracy: string
    wastedTaps: string
    gateDamage: string
    goldEarned: string
    defeated: string
    toTheShop: string
  }
}

export function tapAccuracyPct(taps: number, hits: number): number {
  if (taps <= 0) return 100
  return Math.round((Math.max(0, hits) / taps) * 100)
}

export function wastedTaps(taps: number, hits: number): number {
  return Math.max(0, taps - hits)
}

function fmtShort(n: number): string {
  const v = Math.round(n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(v)
}

const LABELS = {
  tapAccuracy: COPY.wave.tapAccuracy,
  wastedTaps: COPY.wave.wastedTaps,
  gateDamage: COPY.wave.gateDamage,
  goldEarned: COPY.wave.goldEarned,
  defeated: COPY.wave.defeated,
  toTheShop: COPY.wave.toTheShop,
} as const

function buildTiles(accuracyPct: number, wasted: number, gate: Big, gold: Big): WaveClearSummary['tiles'] {
  return [
    { id: 'tapAccuracy', label: LABELS.tapAccuracy, display: `${accuracyPct}%`, raw: accuracyPct },
    { id: 'wastedTaps', label: LABELS.wastedTaps, display: String(wasted), raw: wasted },
    { id: 'gateDamage', label: LABELS.gateDamage, display: fmtShort(gate.toNumber()), raw: gate.toNumber() },
    { id: 'goldEarned', label: LABELS.goldEarned, display: fmtShort(gold.toNumber()), raw: gold.toNumber() },
  ]
}

/** Pure: turn the latest wave row into the still's summary fields. */
export function summarizeWaveClear(stat: WaveStat | null | undefined): WaveClearSummary {
  if (!stat) {
    const accuracyPct = 100
    const wasted = 0
    return {
      wave: 0,
      title: COPY.wave.clearedTitle(0),
      accuracyPct,
      wastedTaps: wasted,
      gateDamage: Big.zero,
      goldEarned: Big.zero,
      tiles: buildTiles(accuracyPct, wasted, Big.zero, Big.zero),
      defeated: [],
      defeatedHeading: LABELS.defeated,
      toTheShop: LABELS.toTheShop,
      taps: 0,
      hits: 0,
      kills: 0,
      durationS: 0,
      labels: { ...LABELS },
    }
  }
  const accuracyPct = tapAccuracyPct(stat.taps, stat.hits)
  const wasted = wastedTaps(stat.taps, stat.hits)
  const defeated = Object.entries(stat.killsByType)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id, count, countLabel: `x${count}` }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  return {
    wave: stat.wave,
    title: COPY.wave.clearedTitle(stat.wave),
    accuracyPct,
    wastedTaps: wasted,
    gateDamage: stat.castleDamageTaken,
    goldEarned: stat.goldEarned,
    tiles: buildTiles(accuracyPct, wasted, stat.castleDamageTaken, stat.goldEarned),
    defeated,
    defeatedHeading: LABELS.defeated,
    toTheShop: LABELS.toTheShop,
    taps: stat.taps,
    hits: stat.hits,
    kills: stat.kills,
    durationS: stat.durationS,
    labels: { ...LABELS },
  }
}

/** Convenience for Code: summarize the run's most recent wave row. */
export function latestWaveClear(stats: WaveStat[]): WaveClearSummary {
  return summarizeWaveClear(stats[stats.length - 1])
}
