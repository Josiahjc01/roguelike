import type { Big } from '../num/Big'

export type WaveOutcome = 'in_progress' | 'cleared' | 'failed' | 'skipped'

export type WaveStat = {
  wave: number
  /** Seconds from wave start to the latest kill. Null when nothing died. */
  killTimeS: number | null
  goldEarned: Big
  castleDamageTaken: Big
  kills: number
  /** Player taps this wave, including misses. */
  taps: number
  /** Taps that struck a living enemy. */
  hits: number
  killsByType: Record<string, number>
  outcome: WaveOutcome
  durationS: number
}

export function waveStatsToCsv(rows: WaveStat[]): string {
  const header = 'wave,kill_time_s,gold_earned,castle_damage_taken,kills,outcome'
  const lines = rows.map((row) =>
    [
      row.wave,
      row.killTimeS == null ? '' : row.killTimeS.toFixed(2),
      row.goldEarned.toJSON(),
      row.castleDamageTaken.toJSON(),
      row.kills,
      row.outcome,
    ].join(','),
  )
  return [header, ...lines].join('\n') + '\n'
}
