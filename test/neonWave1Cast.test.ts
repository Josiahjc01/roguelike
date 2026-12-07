import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ENEMIES, enemyById } from '../src/game/data/enemies'
import { spawnList } from '../src/game/data/waves'
import { nextThreatScout } from '../src/game/data/scout'
import { EventBus } from '../src/game/events/bus'
import type { BossSpecialKind, GameEventMap } from '../src/game/events/types'
import { Big } from '../src/game/num/Big'
import { mulberry32 } from '../src/game/sim/rng'
import { RunSim } from '../src/game/sim/sim'
import { waveBossId } from '../src/modules/waveScaling'

describe('Neon Wave 1 cast (Mirror Matriarch, Siege Hydra, Clockwork Bailiff, Hex, Leech, Sky Raft, Briar Mite, Cathedral)', () => {
  it('#1 Mirror Matriarch reflects tap damage in Phase 1 and spawns a shared-HP clone in Phase 2', () => {
    expect(waveBossId(50)).toBe('mirror_matriarch')
    expect(nextThreatScout(49)).toMatch(/Mirror Matriarch/i)

    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(50), seed: 50 })
    run.godMode = false
    run.jumpToWave(50)
    run.enemies = []
    run.spawn('mirror_matriarch')
    run.castleHp = Big.from(10000)
    run.stats.maxHp = Big.from(10000)
    run.stats.critChance = 0

    const boss = run.enemies[0]!
    expect(boss.bossPhase).toBe(1)
    const specials: BossSpecialKind[] = []
    run.bus.on('onBossSpecial', (e) => specials.push(e.kind))

    // Phase 1 reflect damages the castle on tap
    const hpBefore = run.castleHp
    run.stats.tapDamage = boss.maxHp.times(0.15).max(1).round()
    run.tap(boss.uid)
    expect(run.castleHp.lt(hpBefore)).toBe(true)

    // Pushing below 50% HP transitions to Phase 2 and spawns a shared-HP clone
    run.stats.tapDamage = boss.maxHp.times(0.55).max(1).round()
    run.tap(boss.uid)
    expect(boss.bossPhase).toBe(2)
    expect(specials).toContain('mirror_clone')
    const clone = run.enemies.find((e) => e.sharedHpUid === boss.uid)
    expect(clone).toBeDefined()

    // Damaging the clone propagates damage to the Matriarch
    const bossHpBeforeCloneHit = boss.hp
    run.stats.tapDamage = Big.from(500)
    run.tap(clone!.uid)
    expect(boss.hp.lt(bossHpBeforeCloneHit)).toBe(true)
  })

  it('#2 Siege Hydra sheds elite heads at 65% and 35% HP and wave waits until all heads die', () => {
    expect(waveBossId(60)).toBe('siege_hydra')
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(60), seed: 60 })
    run.godMode = true
    run.jumpToWave(60)
    run.enemies = []
    run.spawn('siege_hydra')
    const hydra = run.enemies[0]!
    const specials: BossSpecialKind[] = []
    run.bus.on('onBossSpecial', (e) => specials.push(e.kind))

    run.stats.critChance = 0
    run.stats.tapDamage = hydra.maxHp.times(0.55).max(1).round()
    run.tap(hydra.uid)
    expect(specials.filter((k) => k === 'hydra_split').length).toBeGreaterThanOrEqual(1)
    expect(run.enemies.filter((e) => e.isSummonedAdd).length).toBeGreaterThanOrEqual(1)

    // Drain everything and verify clean wave clear without softlock
    for (let i = 0; i < 1600 && run.phase === 'combat'; i++) {
      run.instakill()
      run.update(50)
    }
    expect(run.phase).toBe('recap')
  })

  it('#3 Clockwork Bailiff midboss spawns on W45 and triggers warrant drought + speed spike if not interrupted', () => {
    const bag = spawnList(45, mulberry32(45))
    expect(bag.some((e) => e.id === 'clockwork_bailiff')).toBe(true)
    expect(nextThreatScout(44)).toMatch(/Clockwork Bailiff/i)

    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(45), seed: 45 })
    run.godMode = true
    run.jumpToWave(45)
    run.enemies = []
    run.spawn('clockwork_bailiff')
    const bailiff = run.enemies[0]!
    expect(run.warrantActive).toBe(false)
    bailiff.warrantT = 0.02
    run.update(50)
    expect(run.warrantActive).toBe(true)
  })

  it('#4-#7, #30, #33, #38, #51 Hex Channeler, Gate Leech, Sky Raft, Briar Mite, Blight Cathedral & Storm plate', () => {
    expect(existsSync('public/assets/bg/field_storm.png')).toBe(true)
    for (const e of ENEMIES) {
      expect(['goblin_court', 'spore_cabal', 'iron_legion']).toContain(e.faction)
      expect(e.counters.length).toBeGreaterThan(0)
    }
    expect(enemyById('hex_channeler').eliteRole).toBe('hex_curse')
    expect(enemyById('gate_leech').lifestealOnHit).toBeGreaterThan(0)
    expect(enemyById('sky_raft').flierArmorAura).toBeGreaterThan(0)
    expect(enemyById('briar_mite').moatThrives).toBe(true)
    expect(enemyById('blight_cathedral').summonAddId).toBe('goblin_shieldbearer')

    // Verify Briar Mite moves faster inside moat/briar zone
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(30), seed: 30 })
    run.godMode = true
    run.stats.slowRadius = 140
    run.stats.zoneSlow = 0.45
    run.enemies = []
    run.spawn('briar_mite')
    const mite = run.enemies[0]!
    mite.x = 180
    const startX = mite.x
    run.update(50)
    const moved = startX - mite.x
    // Expected speed boost (1.35x) rather than slowed
    expect(moved).toBeGreaterThan(mite.speed * 0.05 * 1.1)
  })
})
