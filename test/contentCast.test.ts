import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { ENEMIES, enemyById } from '../src/game/data/enemies'
import { nextThreatScout } from '../src/game/data/scout'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { waveBossId } from '../src/modules/waveScaling'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'

describe('content cast + scout + bosses', () => {
  it('ships Iron Warden, Wraith Queen, Dread Colossus, Blight Nest, and new elites', () => {
    expect(enemyById('iron_warden').unlockWave).toBe(36)
    expect(enemyById('iron_warden').flying).toBe(true)
    expect(enemyById('iron_warden').armor).toBeGreaterThan(0)
    expect(enemyById('wraith_queen').boss).toBe(true)
    expect(enemyById('wraith_queen').unlockWave).toBe(30)
    expect(enemyById('dread_colossus').boss).toBe(true)
    expect(enemyById('dread_colossus').unlockWave).toBe(40)
    expect(enemyById('blight_nest').summoner).toBe(true)
    expect(enemyById('aegis_warden').eliteRole).toBe('regen_shield')
    expect(enemyById('frenzy_raider').eliteRole).toBe('enrage')
    expect(existsSync('public/assets/enemies/iron_warden.png')).toBe(true)
    expect(existsSync('public/assets/enemies/wraith_queen.png')).toBe(true)
    expect(existsSync('public/assets/enemies/dread_colossus.png')).toBe(true)
    expect(existsSync('public/assets/enemies/blight_nest.png')).toBe(true)
    expect(existsSync('public/assets/enemies/aegis_warden.png')).toBe(true)
    expect(existsSync('public/assets/enemies/frenzy_raider.png')).toBe(true)
    expect(existsSync('public/assets/bg/field_swamp.png')).toBe(true)
    expect(ENEMIES.some((e) => e.id === 'dread_colossus')).toBe(true)
  })

  it('rotates all 6 bosses onto wave 10 / 20 / 30 / 40 / 50 / 60 / 90', () => {
    expect(waveBossId(10)).toBe('goblin_king')
    expect(waveBossId(20)).toBe('mossy_siege_troll')
    expect(waveBossId(30)).toBe('wraith_queen')
    expect(waveBossId(40)).toBe('dread_colossus')
    expect(waveBossId(50)).toBe('mirror_matriarch')
    expect(waveBossId(60)).toBe('siege_hydra')
    expect(waveBossId(90)).toBe('wraith_queen')
  })

  it('applies horn-silence aura on Wraith Queen special', () => {
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(9), seed: 9 })
    run.godMode = true
    run.jumpToWave(30)
    run.bossKills = 1
    run.enemies = []
    run.spawn('wraith_queen')
    const queen = run.enemies.find((e) => e.defId === 'wraith_queen')!
    expect(run.activateWarHorn()).toBe(true)
    expect(run.warHornActive).toBeGreaterThan(0)
    queen.abilityT = 0
    let kind: string | null = null
    run.bus.on('onBossSpecial', (e) => {
      kind = e.kind
    })
    run.update(50)
    expect(kind).toBe('silence')
    expect(run.warHornActive).toBe(0)
    expect(run.hornSilenced).toBe(true)
    expect(run.activateWarHorn()).toBe(false)
  })

  it('scouts next threats for moles, swamp, wardens, blight nest, and bosses', () => {
    expect(nextThreatScout(21)).toMatch(/Mole/i)
    expect(nextThreatScout(15)).toMatch(/Swamp/i)
    expect(nextThreatScout(35)).toMatch(/Iron Warden/i)
    expect(nextThreatScout(37)).toMatch(/Blight Nest/i)
    expect(nextThreatScout(29)).toMatch(/Wraith Queen|silence/i)
    expect(nextThreatScout(39)).toMatch(/Dread Colossus|shield/i)
    expect(nextThreatScout(9)).toMatch(/Goblin King/i)
  })
})
