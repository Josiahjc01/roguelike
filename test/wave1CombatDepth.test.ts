import { describe, expect, it } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { BossSpecialKind, GameEventMap } from '../src/game/events/types'
import { scriptedEventForWave } from '../src/game/data/waves'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import { Big } from '../src/game/num/Big'

describe('Wave 1 combat depth (boss phases, summoner, scripted events, elites)', () => {
  it('runs Dread Colossus multi-phase shield -> escort split -> Phase 2 colossus_slam', () => {
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(42), seed: 42 })
    run.godMode = false
    run.jumpToWave(40)
    run.enemies = []
    run.spawn('dread_colossus')

    const boss = run.enemies.find((e) => e.defId === 'dread_colossus')!
    expect(boss.bossPhase).toBe(1)
    expect(boss.shieldHp?.gt(0)).toBe(true)
    const initialHp = boss.hp

    const specials: BossSpecialKind[] = []
    run.bus.on('onBossSpecial', (ev) => specials.push(ev.kind))

    // Tap while shield is up: HP should stay intact until shield breaks
    run.stats.tapDamage = boss.shieldHp!.times(0.4).max(1).round()
    run.tap(boss.uid)
    expect(boss.bossPhase).toBe(1)
    expect(boss.hp.eq(initialHp)).toBe(true)

    // Shatter shield: transitions to Phase 2 and spawns 2 escorts
    run.stats.critChance = 0
    run.stats.tapDamage = boss.shieldHp!.times(1.8).max(1).round()
    run.tap(boss.uid)
    expect(boss.bossPhase).toBe(2)
    expect(boss.shieldHp?.eq(0)).toBe(true)
    expect(specials).toContain('shield_break')
    expect(run.enemies.filter((e) => e.isSummonedAdd).length).toBe(2)

    // Phase 2 special triggers colossus_slam (castle damage + horn silence)
    run.castleHp = Big.from(1e9)
    run.stats.maxHp = Big.from(1e9)
    const hpBeforeSlam = run.castleHp
    boss.abilityT = 0
    run.update(50)
    expect(specials).toContain('colossus_slam')
    expect(run.hornSilenced).toBe(true)
    expect(run.castleHp.lt(hpBeforeSlam)).toBe(true)
  })

  it('spawns bounded mid-wave adds from Blight Nest and clears wave cleanly without softlock', () => {
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(7), seed: 7 })
    run.godMode = true
    run.jumpToWave(38)
    run.enemies = []
    run.spawn('blight_nest')
    const nest = run.enemies.find((e) => e.defId === 'blight_nest')!
    nest.x = 480 // inside active field

    let summoned = 0
    run.bus.on('onEnemySummon', (ev) => {
      summoned += ev.count
    })

    // Trigger all 3 summons
    for (let i = 0; i < 4; i++) {
      nest.abilityT = 0
      run.update(50)
    }
    expect(summoned).toBe(3)
    expect(nest.summonsLeft).toBe(0)
    const adds = run.enemies.filter((e) => e.isSummonedAdd)
    expect(adds.length).toBe(3)
    expect(adds.every((a) => a.carryingRelicId === null)).toBe(true)

    // Drain remaining wave + summoned adds and verify wave completes cleanly without softlock
    for (let i = 0; i < 900 && run.phase === 'combat'; i++) {
      run.instakill()
      run.update(50)
    }
    expect(run.phase).toBe('recap')
  })

  it('triggers mid-wave scripted events deterministically across soft-wall bands', () => {
    const seenKinds = new Set<string>()
    for (let w = 28; w <= 52; w++) {
      const ev = scriptedEventForWave(w)
      if (ev) seenKinds.add(ev.id)
    }
    expect(seenKinds.has('pulse_pack')).toBe(true)
    expect(seenKinds.has('sapper_rush')).toBe(true)
    expect(seenKinds.has('elite_train')).toBe(true)

    const fireOrder = (seed: number) => {
      const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(seed), seed })
      run.godMode = true
      const events: string[] = []
      run.bus.on('onWaveEvent', (ev) => events.push(`${ev.id}:${ev.count}`))
      run.jumpToWave(43)
      // Advance long enough for queue to cross 45% remaining threshold
      for (let i = 0; i < 900 && run.phase === 'combat'; i++) {
        run.update(50)
        run.instakill()
      }
      return events
    }

    const a = fireOrder(1234)
    const b = fireOrder(1234)
    expect(a.length).toBe(1)
    expect(a[0]).toMatch(/^(pulse_pack|sapper_rush|elite_train):/)
    expect(a).toEqual(b)
  })

  it('gives Aegis Warden HP regeneration and Frenzy Raider <50% HP enrage', () => {
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(11), seed: 11 })
    run.godMode = true
    run.jumpToWave(32)
    run.enemies = []

    // Aegis Warden regen
    run.spawn('aegis_warden')
    const warden = run.enemies.find((e) => e.defId === 'aegis_warden')!
    warden.hp = warden.maxHp.times(0.6).round()
    const damagedHp = warden.hp
    let regenCount = 0
    run.bus.on('onEliteRegen', () => {
      regenCount += 1
    })
    warden.abilityT = 0
    run.update(50)
    expect(regenCount).toBe(1)
    expect(warden.hp.gt(damagedHp)).toBe(true)

    // Frenzy Raider enrage
    run.spawn('frenzy_raider')
    const raider = run.enemies.find((e) => e.defId === 'frenzy_raider')!
    const baseSpeed = raider.speed
    const baseInterval = raider.attackInterval
    run.stats.tapDamage = raider.maxHp.times(0.6).max(1).round()
    run.tap(raider.uid)
    expect(raider.enraged).toBe(true)
    expect(raider.speed).toBeGreaterThan(baseSpeed)
    expect(raider.attackInterval).toBeLessThan(baseInterval)
  })

  it('attributes keep archer tower volleys to tower damage source', () => {
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(5), seed: 5 })
    run.godMode = true
    run.stats.towerDps = 25
    run.enemies = []
    run.spawn('goblin_grunt')
    const grunt = run.enemies[0]!
    grunt.hp = Big.from(500)
    grunt.maxHp = Big.from(500)
    let towerHits = 0
    run.bus.on('onHit', (ev) => {
      if (ev.source === 'tower') towerHits += 1
    })
    for (let i = 0; i < 15; i++) run.update(100)
    expect(towerHits).toBeGreaterThan(0)
    expect(run.damageBySource.tower).toBeGreaterThan(0)
  })
})
