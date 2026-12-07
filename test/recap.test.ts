import { describe, expect, it } from 'vitest'
import { RELICS, relicDropChance, rollWaveRelic, type HeldRelic } from '../src/game/data/relics'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { mulberry32 } from '../src/game/sim/rng'
import { RunSim } from '../src/game/sim/sim'

describe('wave relic drop rules', () => {
  it('never drops a relic before wave 10', () => {
    for (let w = 1; w <= 9; w++) {
      const res = rollWaveRelic(w, 1.0, () => 0, [])
      expect(res.relic).toBeNull()
    }
  })

  it('computes drop chance using min(0.16, 0.06 * (1 + 2 * luck) * luck_mult)', () => {
    expect(relicDropChance(0, 1)).toBeCloseTo(0.06, 5)
    expect(relicDropChance(0.3, 1)).toBeCloseTo(0.096, 5)
    expect(relicDropChance(1.0, 1)).toBeCloseTo(0.16, 5)
    expect(relicDropChance(0.5, 2)).toBeCloseTo(0.16, 5)
  })

  it('respects minWave and maxPerRun = 6', () => {
    const res10 = rollWaveRelic(10, 0.3, () => 0.01, [], 1, true)
    expect(res10.relic).not.toBeNull()
    expect(res10.relic!.minWave).toBeLessThanOrEqual(10)

    const fourHeld: HeldRelic[] = RELICS.slice(0, 6).map((r) => ({ id: r.id, stacks: 1 }))
    const capped = rollWaveRelic(50, 1.0, () => 0, fourHeld, 1, true)
    expect(capped.relic).toBeNull()
  })

  it('produces deterministic seeded drops', () => {
    const a = rollWaveRelic(25, 0.3, mulberry32(99), [], 1, true)
    const b = rollWaveRelic(25, 0.3, mulberry32(99), [], 1, true)
    expect(a.relic?.id).toBe(b.relic?.id)
  })

  it('does not leak held relics after loss', () => {
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(1), seed: 1 })
    sim.grantRelic(RELICS[0].id)
    expect(sim.relics.length).toBe(1)
    sim.forfeit()
    expect(sim.relics.length).toBe(0)
  })
})
