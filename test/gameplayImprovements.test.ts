import { describe, expect, it } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { META_NODES } from '../src/game/data/meta'
import { RELIC_PITY_WAVES, RELIC_SETS, activeSetEffects, rollWaveRelic } from '../src/game/data/relics'
import { ENEMIES } from '../src/game/data/enemies'
import { derive } from '../src/game/sim/derive'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import { CASTLE_UPGRADES, upgradeById, upgradeNodeCost } from '../src/game/data/upgrades'
import { Big } from '../src/game/num/Big'

function sim(meta: Record<string, number> = {}, seed = 7): RunSim {
  return new RunSim({ bus: new EventBus<GameEventMap>(), metaRanks: meta, rng: mulberry32(seed), seed })
}

function shop(run: RunSim): void {
  if (run.phase === 'combat') run.skipWave()
  if (run.phase === 'recap') run.openShop()
  run.gold = Big.from(500_000)
}

describe('approved gameplay improvements', () => {
  it('wires Rhythm Drum comboMax into derive (capped at 40%)', () => {
    expect(derive({}, { tap_rhythm_drum: 5 }).comboMax).toBeCloseTo(0.2, 5)
    expect(derive({}, { tap_rhythm_drum: 20 }).comboMax).toBeCloseTo(0.4, 5)
    expect(derive({ cr_royal_seal: 1, cr_sc_keen_eye: 1, cr_sc_battle_tempo: 3 }, {}).comboMax).toBeCloseTo(0.18, 5)
  })

  it('pays Royal Treasury interest on wave clear, capped at clear bonus', () => {
    const run = sim()
    run.godMode = true
    shop(run)
    for (let i = 0; i < 3; i++) expect(run.buy('cas_tax_collector')).toBe(true)
    for (let i = 0; i < 10; i++) expect(run.buy('cas_royal_treasury')).toBe(true)
    expect(run.stats.interest).toBeCloseTo(0.1, 5)
    run.beginNextWave()
    run.enemies = []
    run.gold = Big.from(500)
    const before = run.gold
    // Drain the spawn queue by updating until clear, killing as things appear.
    for (let i = 0; i < 800; i++) {
      if (run.phase !== 'combat') break
      run.instakill()
      run.update(50)
    }
    expect(run.phase).toBe('recap')
    expect(run.gold.gt(before)).toBe(true)
  })

  it('applies Goblin King rally as ally haste and Siege Troll slam as gate damage', () => {
    const run = sim()
    run.godMode = true
    run.jumpToWave(10)
    run.enemies = []
    run.spawn('goblin_king')
    run.spawn('goblin_grunt')
    const king = run.enemies.find((e) => e.defId === 'goblin_king')!
    const grunt = run.enemies.find((e) => e.defId === 'goblin_grunt')!
    king.abilityT = 0
    king.x = grunt.x
    run.update(50)
    expect(grunt.buffSpeedMult).toBeGreaterThan(1)

    const run2 = sim({}, 11)
    run2.jumpToWave(20)
    run2.enemies = []
    run2.spawn('mossy_siege_troll')
    const troll = run2.enemies.find((e) => e.defId === 'mossy_siege_troll')!
    const hpBefore = run2.castleHp
    troll.abilityT = 0
    run2.update(50)
    expect(run2.castleHp.lt(hpBefore)).toBe(true)
    expect(troll.buffSpeedMult).toBeGreaterThan(1)
  })

  it('ships relic sets and soft pity', () => {
    expect(RELIC_SETS.length).toBeGreaterThanOrEqual(3)
    expect(RELIC_PITY_WAVES).toBe(5)
    const effects = activeSetEffects([
      { id: 'rustyCrown', stacks: 1 },
      { id: 'squeakyMallet', stacks: 1 },
    ])
    expect(effects.some((e) => e.kind === 'tapFlat')).toBe(true)
    const forced = rollWaveRelic(12, 0, () => 0.99, [], 1, false, RELIC_PITY_WAVES)
    expect(forced.relic).not.toBeNull()
  })

  it('adds Mole Burrower enemy with atlas key', () => {
    const mole = ENEMIES.find((e) => e.id === 'mole_burrower')
    expect(mole).toBeTruthy()
    expect(mole!.artKey).toBe('mole_burrower')
    expect(mole!.slowResist).toBe(1)
    expect(mole!.unlockWave).toBe(22)
  })

  it('quotes bulk buys with upgradeNodeCost / cost reduction', () => {
    const u = upgradeById('tap_pointy_finger')
    expect(upgradeNodeCost(u, 2, 0.1).lt(upgradeNodeCost(u, 2, 0))).toBe(true)
    expect(CASTLE_UPGRADES.some((c) => c.id === 'cas_royal_treasury')).toBe(true)
  })

  it('rerolls environment offers for gems', () => {
    const run = sim()
    shop(run)
    run.highestCleared = 5
    run.gems = 3
    const first = run.envOffer().offered.map((o) => o.id).join(',')
    expect(run.rerollEnvOffer()).toBe(true)
    expect(run.gems).toBe(2)
    const second = run.envOffer().offered.map((o) => o.id).join(',')
    expect(second).not.toBe(first)
  })

  it('grows crown tree with horn / combo / weather leaves and War Horn ranks', () => {
    expect(META_NODES.some((n) => n.id === 'cr_sc_war_herald')).toBe(true)
    expect(META_NODES.some((n) => n.id === 'cr_sc_battle_tempo')).toBe(true)
    expect(META_NODES.some((n) => n.id === 'cr_tr_weather_purse')).toBe(true)
    expect(META_NODES.some((n) => n.id === 'cr_kp_horn_bastion')).toBe(true)
    const ranks = {
      cr_royal_seal: 1,
      cr_sc_might: 1,
      cr_sc_flurry: 1,
      cr_sc_war_herald: 2,
      cr_kp_stone: 1,
      cr_kp_veterans: 1,
      cr_kp_horn_bastion: 2,
    }
    const s = derive(ranks, { tap_war_horn: 2 })
    expect(s.hornCooldown).toBeGreaterThan(0)
    expect(s.hornDuration).toBeGreaterThan(0)
    expect(s.hornPower).toBeGreaterThan(0)
    const run = sim(ranks)
    shop(run)
    for (let i = 0; i < 4; i++) expect(run.buy('tap_pointy_finger')).toBe(true)
    for (let i = 0; i < 4; i++) expect(run.buy('tap_iron_thimble')).toBe(true)
    for (let i = 0; i < 2; i++) expect(run.buy('tap_war_horn')).toBe(true)
    expect(run.warHornMaxCd).toBeLessThan(28)
    expect(run.warHornDuration).toBeGreaterThan(5.5)
  })
})
