import { describe, expect, it } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { mulberry32 } from '../src/game/sim/rng'
import { RunSim } from '../src/game/sim/sim'

describe('resume from mid-combat snapshot', () => {
  it('restarts the saved wave in combat instead of opening a free shop', () => {
    const bus = new EventBus<GameEventMap>()
    const sim = new RunSim({ bus, rng: mulberry32(42), seed: 42 })
    expect(sim.phase).toBe('combat')
    expect(sim.wave).toBe(1)

    const snap = sim.exportRunState()
    expect(snap.phase).toBe('combat')
    expect(snap.wave).toBe(1)

    const resumed = RunSim.fromSnapshot(snap, { bus, rng: mulberry32(42), seed: 42 })
    expect(resumed.phase).toBe('combat')
    expect(resumed.wave).toBe(1)
    expect(resumed.waveStats.some((s) => s.wave === 1 && s.outcome === 'in_progress')).toBe(true)

    resumed.update(1200)
    expect(resumed.phase).toBe('combat')
    expect(resumed.enemies.length).toBeGreaterThan(0)
  })

  it('keeps intermission when the snapshot was saved in the shop', () => {
    const bus = new EventBus<GameEventMap>()
    const sim = new RunSim({ bus, rng: mulberry32(7), seed: 7 })
    sim.skipWave()
    expect(sim.phase).toBe('intermission')
    const snap = sim.exportRunState()
    expect(snap.phase).toBe('intermission')

    const resumed = RunSim.fromSnapshot(snap, { bus, rng: mulberry32(7), seed: 7 })
    expect(resumed.phase).toBe('intermission')
    expect(resumed.wave).toBe(1)
    expect(resumed.enemies.length).toBe(0)
  })
})
