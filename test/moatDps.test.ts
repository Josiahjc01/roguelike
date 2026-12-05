import { describe, expect, it } from 'vitest'
import { CONTACT_X } from '../src/game/data/layout'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { Big } from '../src/game/num/Big'
import { mulberry32 } from '../src/game/sim/rng'
import { RunSim } from '../src/game/sim/sim'

describe('bramble moat DPS', () => {
  it('deals about 1 HP per second at level-1 moat, not ~60 from per-frame max(1)', () => {
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(9), seed: 9 })
    sim.godMode = true
    if (sim.phase === 'combat') sim.skipWave()
    if (sim.phase === 'recap') sim.openShop()
    sim.gold = Big.from(50_000)
    expect(sim.buy('cas_moat')).toBe(true)
    expect(sim.buy('cas_moat')).toBe(true)
    expect(sim.buy('cas_moat')).toBe(true)
    expect(sim.buy('cas_bramble_moat')).toBe(true)
    expect(sim.stats.moatDps).toBe(1)

    sim.beginNextWave()
    sim.enemies = []
    sim.spawn('goblin_grunt')
    const enemy = sim.enemies[0]
    expect(enemy).toBeTruthy()
    const startHp = enemy.hp.toNumber()
    enemy.speed = 0
    enemy.x = CONTACT_X + 24
    enemy.stopX = CONTACT_X
    enemy.state = 'walk'

    for (let i = 0; i < 60; i++) sim.update(1000 / 60)

    const lost = startHp - enemy.hp.toNumber()
    expect(lost).toBeGreaterThanOrEqual(0.9)
    expect(lost).toBeLessThan(3)
  })
})
