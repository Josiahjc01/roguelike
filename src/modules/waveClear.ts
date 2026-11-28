import { Big } from '../game/num/Big'
import type { WaveStat } from '../game/sim/csv'
import { COPY } from './copy'

/** One row in the wave-cleared DEFEATED list. */
export type DefeatedEnemy = {
  id: string
  count: number
}

/**
 * Wave-cleared modal numbers from a WaveStat.
 * Labels: Tap accuracy, Wasted taps, Gate damage, Gold earned, DEFEATED.
 */
export type WaveClearSummary = {
  wave: number
  /** Modal title: "Wave N cleared" */
  title: string
  /** 0–100. 100 when no taps were taken. */
  accuracyPct: number
  wastedTaps: number
  /** Gate damage (not "player HP"). */
  gateDamage: Big
  goldEarned: Big
  defeated: DefeatedEnemy[]
  taps: number
  hits: number
  kills: number
  durationS: number
  /** Canonical row labels for Code. */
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

const LABELS = {
  tapAccuracy: COPY.wave.tapAccuracy,
  wastedTaps: COPY.wave.wastedTaps,
  gateDamage: COPY.wave.gateDamage,
  goldEarned: COPY.wave.goldEarned,
  defeated: COPY.wave.defeated,
  toTheShop: COPY.wave.toTheShop,
} as const

/** Pure: turn the latest wave row into the still's summary fields. */
export function summarizeWaveClear(stat: WaveStat | null | undefined): WaveClearSummary {
  if (!stat) {
    return {
      wave: 0,
      title: COPY.wave.clearedTitle(0),
      accuracyPct: 100,
      wastedTaps: 0,
      gateDamage: Big.zero,
      goldEarned: Big.zero,
      defeated: [],
      taps: 0,
      hits: 0,
      kills: 0,
      durationS: 0,
      labels: { ...LABELS },
    }
  }
  const defeated = Object.entries(stat.killsByType)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  return {
    wave: stat.wave,
    title: COPY.wave.clearedTitle(stat.wave),
    accuracyPct: tapAccuracyPct(stat.taps, stat.hits),
    wastedTaps: wastedTaps(stat.taps, stat.hits),
    gateDamage: stat.castleDamageTaken,
    goldEarned: stat.goldEarned,
    defeated,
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
