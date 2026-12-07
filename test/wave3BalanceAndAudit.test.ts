import { describe, expect, it } from 'vitest'
import { Big } from '../src/game/num/Big'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import { META_NODES } from '../src/game/data/meta'
import { RELICS, RELIC_DROP_RULES, RELIC_SETS, rollWaveRelic } from '../src/game/data/relics'
import { ENVIRONMENTAL_EFFECTS } from '../src/game/data/environment'
import { nextThreatScout } from '../src/game/data/scout'
import { LEGACY_NODES, nextStageCost, projectedLegacyEssence } from '../src/modules/legacyPrestige'
import { SaveGame } from '../src/game/save/save'
import { MemoryBackend } from '../src/game/save/storage'
import { SAVE_KEY } from '../src/game/config'

describe('Wave 3 economy, scaling, post-W60 bosses, Big-safety & catalog cleanup', () => {
  it('#13 tunes Prestige Essence so 1-2 W30-40 prestiges fund an Age-ring node cleanly', () => {
    const w35Essence = projectedLegacyEssence({ bestWave: 35, crowns: Big.from(350), bossKills: 3 })
    expect(w35Essence).toBeGreaterThanOrEqual(35)
    expect(w35Essence).toBeLessThanOrEqual(80)

    const ageNodes = LEGACY_NODES.filter((n) => n.branch === 'age')
    expect(ageNodes.length).toBeGreaterThan(0)
    const cheapestAgeStage1 = Math.min(...ageNodes.map((n) => nextStageCost(n, 0)))
    // 1 to 2 skilled W35 prestiges reach first Age node
    expect(w35Essence * 2).toBeGreaterThanOrEqual(cheapestAgeStage1)
  })

  it('#15 escalates bosses past W60 (faster specials, <40% HP enrage, fair Muted Horn combo, scout copy)', () => {
    expect(nextThreatScout(69)).toMatch(/Post-60/i)
    expect(nextThreatScout(79)).toMatch(/Post-60/i)

    const run = new RunSim({
      bus: new EventBus<GameEventMap>(),
      rng: mulberry32(61),
      seed: 61,
      ascensionMods: ['muted_horn'],
    })
    run.godMode = true
    run.jumpToWave(70)
    run.enemies = []
    run.spawn('wraith_queen')
    const queen = run.enemies[0]!
    const baseSpeed = queen.speed
    const baseDmg = queen.damage

    // Muted Horn + Silence converts cleanly into a haste pulse instead of silently doing nothing
    queen.abilityT = 0
    run.update(50)
    expect(queen.abilityT).toBeLessThan(7.0)
    expect(queen.buffSpeedMult).toBeGreaterThan(1)

    // <40% HP triggers Post-60 boss enrage
    run.stats.critChance = 0
    run.stats.tapDamage = queen.maxHp.times(0.75).max(1).round()
    run.tap(queen.uid)
    if (queen.state !== 'dead') {
      expect(queen.enraged).toBe(true)
      expect(queen.speed).toBeGreaterThan(baseSpeed)
      expect(queen.damage.gt(baseDmg)).toBe(true)
    }
  })

  it('#17 balances relic drop economy across W20 / W40 / W70 under luck 0 and luck cap', () => {
    expect(RELIC_DROP_RULES.maxPerRun).toBe(6)
    expect(RELIC_DROP_RULES.pityWaves).toBe(6)

    const simulateDrops = (maxWave: number, luck: number, trials = 40) => {
      let total = 0
      for (let t = 0; t < trials; t++) {
        const rng = mulberry32(1000 + t)
        const held: Array<{ id: string; stacks: number }> = []
        let dry = 0
        for (let w = 10; w <= maxWave; w++) {
          const r = rollWaveRelic(w, luck, rng, held, 1, w === 10, dry)
          if (r.relic) {
            dry = 0
            const ex = held.find((h) => h.id === r.relic!.id)
            if (ex) ex.stacks += 1
            else held.push({ id: r.relic.id, stacks: 1 })
          } else {
            dry += 1
          }
        }
        total += held.reduce((s, h) => s + h.stacks, 0)
      }
      return total / trials
    }

    const w20Zero = simulateDrops(20, 0)
    const w40Zero = simulateDrops(40, 0)
    const w70Cap = simulateDrops(70, 1)
    expect(w20Zero).toBeGreaterThanOrEqual(1.2)
    expect(w20Zero).toBeLessThanOrEqual(3.5)
    expect(w40Zero).toBeGreaterThan(w20Zero)
    expect(w70Cap).toBeGreaterThanOrEqual(4.5)
    expect(w70Cap).toBeLessThanOrEqual(6)
  })

  it('#18 keeps late combat damage attribution and stats Big-safe (no Infinity/NaN at 1e25 taps)', () => {
    const run = new RunSim({
      bus: new EventBus<GameEventMap>(),
      rng: mulberry32(88),
      seed: 88,
      ascensionMods: ['asc_tier_3', 'dense_elites'],
    })
    run.godMode = true
    run.jumpToWave(75)
    run.enemies = []
    run.spawn('dread_colossus')
    const boss = run.enemies[0]!
    run.stats.tapDamage = Big.from('1e25')
    run.stats.critChance = 1
    run.tap(boss.uid)

    expect(Number.isFinite(run.damageBySource.tap)).toBe(true)
    expect(Number.isFinite(run.damageBySource.crit)).toBe(true)
    expect(Number.isFinite(run.damageBySource.tower)).toBe(true)
    expect(Number.isNaN(run.damageBySource.crit)).toBe(false)
    expect(boss.hp.format()).not.toContain('NaN')
    expect(boss.hp.format()).not.toContain('Infinity')
  })

  it('#19 removes duplicate Crown leaves and migrates v4 saves with Crown refunds', async () => {
    const removed = ['cr_tr_charter', 'cr_tr_weather_purse', 'cr_sc_war_herald']
    for (const id of removed) {
      expect(META_NODES.some((n) => n.id === id)).toBe(false)
    }

    const backend = new MemoryBackend()
    await backend.save(
      SAVE_KEY,
      JSON.stringify({
        version: 4,
        crowns: '10',
        ranks: { cr_royal_seal: 1, cr_tr_charter: 2, cr_sc_war_herald: 1 },
      }),
    )
    const save = new SaveGame(backend)
    await save.load()
    expect(save.data.version).toBe(5)
    expect(save.data.ranks.cr_tr_charter).toBeUndefined()
    expect(save.data.ranks.cr_sc_war_herald).toBeUndefined()
    expect(save.data.ranks.cr_royal_seal).toBe(1)
    // 10 initial + (2 + 1) * 15 refunded = 55
    expect(save.data.crowns.toNumber()).toBe(55)
  })

  it('#20 culls flat stat-sticker relics while preserving >=28 catalog and all 4 sets', () => {
    expect(RELICS.length).toBeGreaterThanOrEqual(28)
    for (const removed of ['tinWhistle', 'dragonPepper', 'crownShard', 'trollBaneToothpick']) {
      expect(RELICS.some((r) => r.id === removed)).toBe(false)
    }
    const relicIds = new Set(RELICS.map((r) => r.id))
    for (const set of RELIC_SETS) {
      for (const piece of set.pieces) {
        expect(relicIds.has(piece), `Set ${set.id} piece ${piece} missing`).toBe(true)
      }
    }
  })

  it('#21 removes invisible Env nodes while keeping all battlefield-changing Env nodes', () => {
    expect(ENVIRONMENTAL_EFFECTS.some((e) => e.id === 'env_goblin_payday')).toBe(false)
    expect(ENVIRONMENTAL_EFFECTS.some((e) => e.id === 'env_harvest_festival')).toBe(false)
    expect(ENVIRONMENTAL_EFFECTS.length).toBeGreaterThanOrEqual(8)
  })
})
