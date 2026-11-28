import { Big } from '../game/num/Big'
import type { WaveStat } from '../game/sim/csv'

/** One row in the wave-cleared "Defeated" list. */
export type DefeatedEnemy = {
  id: string
  count: number
}

/**
 * Wave-cleared modal numbers from a WaveStat.
 * Matches Gemini still 03: accuracy, wasted taps, gate damage, gold earned, defeated.
 */
export type WaveClearSummary = {
  wave: number
  /** 0–100. 100 when no taps were taken. */
  accuracyPct: number
  wastedTaps: number
  gateDamage: Big
  goldEarned: Big
  defeated: DefeatedEnemy[]
  taps: number
  hits: number
  kills: number
  durationS: number
}

export function tapAccuracyPct(taps: number, hits: number): number {
  if (taps <= 0) return 100
  return Math.round((Math.max(0, hits) / taps) * 100)
}

export function wastedTaps(taps: number, hits: number): number {
  return Math.max(0, taps - hits)
}

/** Pure: turn the latest wave row into the still's summary fields. */
export function summarizeWaveClear(stat: WaveStat | null | undefined): WaveClearSummary {
  if (!stat) {
    return {
      wave: 0,
      accuracyPct: 100,
      wastedTaps: 0,
      gateDamage: Big.zero,
      goldEarned: Big.zero,
      defeated: [],
      taps: 0,
      hits: 0,
      kills: 0,
      durationS: 0,
    }
  }
  const defeated = Object.entries(stat.killsByType)
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id))
  return {
    wave: stat.wave,
    accuracyPct: tapAccuracyPct(stat.taps, stat.hits),
    wastedTaps: wastedTaps(stat.taps, stat.hits),
    gateDamage: stat.castleDamageTaken,
    goldEarned: stat.goldEarned,
    defeated,
    taps: stat.taps,
    hits: stat.hits,
    kills: stat.kills,
    durationS: stat.durationS,
  }
}

/** Convenience for Code: summarize the run's most recent wave row. */
export function latestWaveClear(stats: WaveStat[]): WaveClearSummary {
  return summarizeWaveClear(stats[stats.length - 1])
}
