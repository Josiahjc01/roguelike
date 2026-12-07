import { describe, expect, it } from 'vitest'
import { pillarLegacyStages, simulateFreshRun } from '../src/game/sim/freshRun'

describe('soft-wall Legacy balance harness (#6)', () => {
  it('progresses past fresh crown-era cap under might-only Legacy without instant one-shot stall', () => {
    const rep = simulateFreshRun(1, {}, {
      legacyStages: pillarLegacyStages('might_only'),
      tapIntervalMs: 140,
      maxWaves: 75,
    })
    expect(rep.cleared).toBeGreaterThanOrEqual(12)
    const lateWaves = rep.waves.filter((w) => w.wave >= 10 && w.outcome === 'cleared')
    expect(lateWaves.length).toBeGreaterThan(0)
    const avgKill = lateWaves.reduce((s, w) => s + w.killTimeS, 0) / lateWaves.length
    // Neither instant 0s one-shot nor infinite stall
    expect(avgKill).toBeGreaterThan(1.5)
    expect(avgKill).toBeLessThan(65)
  })

  it('gives tower-only Legacy meaningful tower damage contribution while still needing taps', () => {
    const rep = simulateFreshRun(2, {}, {
      legacyStages: pillarLegacyStages('tower_only'),
      buyStrategy: 'tower',
      tapIntervalMs: 160,
      maxWaves: 75,
    })
    expect(rep.cleared).toBeGreaterThanOrEqual(8)
    const totalDmg = rep.damageBreakdown.tap + rep.damageBreakdown.crit + rep.damageBreakdown.tower
    expect(totalDmg).toBeGreaterThan(0)
    expect(rep.damageBreakdown.tower).toBeGreaterThan(0)
    expect(rep.damageBreakdown.tap + rep.damageBreakdown.crit).toBeGreaterThan(0)
  })

  it('pushes deep into the soft-wall band under balanced max Legacy with measurable castle pressure', () => {
    const rep = simulateFreshRun(1, {}, {
      legacyStages: pillarLegacyStages('balanced_max'),
      tapIntervalMs: 120,
      maxWaves: 75,
    })
    expect(rep.cleared).toBeGreaterThanOrEqual(25)
    const totalCastleDmg = rep.waves.reduce((s, w) => s + w.damage, 0)
    expect(Number.isFinite(totalCastleDmg)).toBe(true)
    expect(rep.reason).not.toBe('timeout')
  })
})
