/**
 * TapKeep Balance Telemetry Aggregator (Item #11)
 *
 * Runs deterministic headless simulations across seeds × meta × Legacy presets
 * and aggregates W1–80 per-wave telemetry (kill_time_s, gold, castle_damage, clear_rate)
 * into a Markdown table + optional JSON artifact.
 *
 * Usage:
 *   npx tsx tools/balance/telemetry_report.ts [--seeds 3] [--max-wave 80] [--out tools/balance/report.json]
 *
 * How to retune segments from the report:
 * - If avg kill_time_s < 4s on non-boss waves past W45: raise `waves.enemy_hp.segments` growth in economy.json.
 * - If avg kill_time_s > 28s or clear_rate drops below 50% before target soft-wall (W65-75): lower HP segment growth or boost late gold_mult.
 * - If avg castle_damage spikes > 45% maxHp in a single non-boss band: inspect elite/biome speed multipliers in waves.ts / biomeRules.ts.
 */
import { writeFileSync } from 'node:fs'
import { pillarLegacyStages, simulateFreshRun, type FreshReport } from '../../src/game/sim/freshRun'

type Profile = {
  id: string
  metaRanks: Record<string, number>
  legacyStages?: Record<string, number>
  buyStrategy?: 'hands' | 'briar' | 'tower'
  tapIntervalMs?: number
}

const PROFILES: Profile[] = [
  { id: 'fresh_0meta', metaRanks: {} },
  { id: 'legacy_might', metaRanks: {}, legacyStages: pillarLegacyStages('might_only'), tapIntervalMs: 140 },
  { id: 'legacy_tower', metaRanks: {}, legacyStages: pillarLegacyStages('tower_only'), buyStrategy: 'tower', tapIntervalMs: 140 },
  { id: 'legacy_max', metaRanks: {}, legacyStages: pillarLegacyStages('balanced_max'), tapIntervalMs: 140 },
]

export type WaveBandSummary = {
  band: string
  samples: number
  avgKillTimeS: number
  avgGold: number
  avgCastleDamage: number
  clearRatePct: number
}

export function aggregateReports(reports: FreshReport[], maxWave = 80): WaveBandSummary[] {
  const bands: WaveBandSummary[] = []
  for (let start = 1; start <= maxWave; start += 10) {
    const end = Math.min(maxWave, start + 9)
    const rows = reports.flatMap((r) => r.waves.filter((w) => w.wave >= start && w.wave <= end))
    if (rows.length === 0) continue
    const avgKillTimeS = rows.reduce((s, w) => s + w.killTimeS, 0) / rows.length
    const avgGold = rows.reduce((s, w) => s + w.gold, 0) / rows.length
    const avgCastleDamage = rows.reduce((s, w) => s + w.damage, 0) / rows.length
    const cleared = rows.filter((w) => w.outcome === 'cleared').length
    bands.push({
      band: `W${start}-${end}`,
      samples: rows.length,
      avgKillTimeS: Math.round(avgKillTimeS * 100) / 100,
      avgGold: Math.round(avgGold),
      avgCastleDamage: Math.round(avgCastleDamage),
      clearRatePct: Math.round((cleared / rows.length) * 100),
    })
  }
  return bands
}

export function generateTelemetry(seeds = 2, maxWave = 80) {
  const output: Record<string, { avgCleared: number; bands: WaveBandSummary[] }> = {}
  for (const profile of PROFILES) {
    const reports: FreshReport[] = []
    for (let s = 1; s <= seeds; s++) {
      reports.push(
        simulateFreshRun(s, profile.metaRanks, {
          legacyStages: profile.legacyStages,
          buyStrategy: profile.buyStrategy,
          tapIntervalMs: profile.tapIntervalMs,
          maxWaves: maxWave,
        }),
      )
    }
    const avgCleared = Math.round((reports.reduce((a, r) => a + r.cleared, 0) / reports.length) * 10) / 10
    output[profile.id] = {
      avgCleared,
      bands: aggregateReports(reports, maxWave),
    }
  }
  return output
}

// CLI entrypoint
if (process.argv[1]?.endsWith('telemetry_report.ts')) {
  const args = process.argv.slice(2)
  const seedsIdx = args.indexOf('--seeds')
  const maxIdx = args.indexOf('--max-wave')
  const outIdx = args.indexOf('--out')
  const seeds = seedsIdx >= 0 ? Math.max(1, Number(args[seedsIdx + 1]) || 2) : 2
  const maxWave = maxIdx >= 0 ? Math.max(10, Number(args[maxIdx + 1]) || 80) : 80
  const outPath = outIdx >= 0 ? args[outIdx + 1] : null

  const data = generateTelemetry(seeds, maxWave)
  console.log(`# TapKeep Balance Telemetry (seeds=${seeds}, maxWave=${maxWave})\n`)
  for (const [profileId, summary] of Object.entries(data)) {
    console.log(`## ${profileId} (avg cleared: W${summary.avgCleared})`)
    console.log('| Band | Samples | Avg Kill(s) | Avg Gold | Avg Gate Dmg | Clear % |')
    console.log('|---|---:|---:|---:|---:|---:|')
    for (const b of summary.bands) {
      console.log(`| ${b.band} | ${b.samples} | ${b.avgKillTimeS} | ${b.avgGold} | ${b.avgCastleDamage} | ${b.clearRatePct}% |`)
    }
    console.log('')
  }
  if (outPath) {
    writeFileSync(outPath, JSON.stringify(data, null, 2) + '\n')
    console.log(`Wrote JSON telemetry artifact to ${outPath}`)
  }
}
