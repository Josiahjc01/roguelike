import { describe, expect, it } from 'vitest'
import { SFX, pitchJitter, renderSfx, type SfxId } from '../src/game/audio/sfx'
import { rollRelicDrop } from '../src/game/data/relics'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'

describe('wave recap, sound, relics', () => {
  it('refuses the shop until the recap continue, and counts misses', () => {
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(4) })
    expect(sim.buy('whetstone')).toBe(false)
    sim.noteTap(false)
    sim.noteTap(false)
    sim.update(1500)
    expect(sim.tapFront()).toBe(true)
    const stat = sim.waveStats[0]
    expect(stat.taps).toBe(3)
    expect(stat.hits).toBe(1)
    expect(stat.taps - stat.hits).toBe(2)
    while (sim.phase === 'combat') {
      sim.tapFront()
      sim.update(50)
    }
    expect(sim.phase).toBe('recap')
    expect(sim.buy('whetstone')).toBe(false)
    sim.openShop()
    expect(sim.phase).toBe('intermission')
    expect(sim.waveStats[0].killsByType.goblin).toBeGreaterThan(0)
  })

  it('drops no relics while the catalog is empty', () => {
    expect(rollRelicDrop(1, () => 0, [])).toBeNull()
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(2), metaRanks: {} })
    sim.luck = 1
    while (sim.phase === 'combat') sim.update(50)
    expect(sim.relics).toEqual([])
  })

  it('synthesizes every sfx key and jitters pitch', () => {
    const ids = Object.keys(SFX) as SfxId[]
    expect(ids).toEqual(['tapHit', 'crit', 'miss', 'kill', 'coin', 'castleHit', 'purchase', 'waveClear', 'uiClick'])
    const a = renderSfx(SFX.tapHit, 1, 8000, () => 0.5)
    const b = renderSfx(SFX.tapHit, 1.1, 8000, () => 0.5)
    expect(a.some((sample) => Math.abs(sample) > 0.01)).toBe(true)
    expect(a.some((sample, index) => sample !== b[index])).toBe(true)
    const rolls = new Set([0, 1, 2, 3].map((n) => pitchJitter(() => n / 10)))
    expect(rolls.size).toBeGreaterThan(1)
  })
})
