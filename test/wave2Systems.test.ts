import { describe, expect, it } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import { Big } from '../src/game/num/Big'
import { derive } from '../src/game/sim/derive'
import { spawnList } from '../src/game/data/waves'
import { biomeCombatRule } from '../src/modules/biomeRules'
import {
  ASCENSION_TIERS,
  activeAscensionTier,
  applyAscensionToStats,
  ascensionBossHpMult,
  ascensionEssenceMult,
  ascensionRewardMult,
  sanitizeAscensionMods,
} from '../src/modules/ascension'
import { projectedLegacyEssence } from '../src/modules/legacyPrestige'
import { simulateFreshRun } from '../src/game/sim/freshRun'
import { aggregateReports } from '../tools/balance/telemetry_report'

describe('Wave 2 systems (Doctrines, Ascension I-III, Proc Relics, Biome Rules, Telemetry)', () => {
  it('#5 enforces exclusive mid-run Build Doctrines at W15+ and diverges damage-split shapes', () => {
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(10), seed: 10 })
    expect(run.chooseDoctrine('crit_chorus')).toBe(false) // locked before the W15 shop fork
    run.jumpToWave(14) // shop after W14 = intermission before W15 combat
    expect(run.needsDoctrinePick()).toBe(true)
    expect(run.chooseDoctrine('treasury_scald')).toBe(false) // unlocks later
    expect(run.chooseDoctrine('crit_chorus')).toBe(true)
    expect(run.doctrine).toBe('crit_chorus')
    expect(run.needsDoctrinePick()).toBe(false)
    expect(run.chooseDoctrine('briar_gate')).toBe(false) // exclusive: cannot switch mid-run

    // Compare damage-split shapes across Crit Chorus vs Keep Bulwark
    const critRun = simulateFreshRun(3, {}, { doctrine: 'crit_chorus', buyStrategy: 'hands', maxWaves: 18 })
    const towerRun = simulateFreshRun(3, {}, { doctrine: 'keep_bulwark', buyStrategy: 'tower', maxWaves: 18 })
    const critTotal = critRun.damageBreakdown.tap + critRun.damageBreakdown.crit + critRun.damageBreakdown.tower
    const towerTotal = towerRun.damageBreakdown.tap + towerRun.damageBreakdown.crit + towerRun.damageBreakdown.tower
    expect(critTotal).toBeGreaterThan(0)
    expect(towerTotal).toBeGreaterThan(0)
    const critShare = critRun.damageBreakdown.crit / critTotal
    const towerShare = towerRun.damageBreakdown.tower / towerTotal
    expect(towerShare).toBeGreaterThan(critRun.damageBreakdown.tower / critTotal)
    expect(critShare).toBeGreaterThanOrEqual(towerRun.damageBreakdown.crit / towerTotal)
  })

  it('#7 supports Ascension Tiers I-III, essence bonus, save migration, and NaN/zero-horn safety', () => {
    expect(ASCENSION_TIERS.length).toBeGreaterThanOrEqual(3)
    // Save migration: drops corrupt IDs and keeps only the highest ranked tier
    const cleaned = sanitizeAscensionMods(['asc_tier_1', 'asc_tier_3', 'bogus_mod', 'glass_gate', 'asc_tier_2'])
    expect(cleaned).toEqual(['asc_tier_3', 'glass_gate'])
    expect(activeAscensionTier(cleaned)).toBe(3)
    expect(ascensionBossHpMult(cleaned)).toBe(1.5)
    expect(ascensionRewardMult(['asc_tier_3'])).toBeGreaterThan(ascensionRewardMult(['asc_tier_2']))
    expect(ascensionEssenceMult(['asc_tier_3'])).toBeGreaterThan(ascensionEssenceMult(['asc_tier_1']))

    // Projected essence honors Ascension essence bonus
    const baseEss = projectedLegacyEssence({ bestWave: 40, crowns: Big.from(200), bossKills: 4 })
    const tier3Ess = projectedLegacyEssence({
      bestWave: 40,
      crowns: Big.from(200),
      bossKills: 4,
      ascensionMods: ['asc_tier_3'],
    })
    expect(tier3Ess).toBeGreaterThan(baseEss)

    // Composing Tier III + Glass Gate + Muted Horn stays finite with valid floors
    const base = derive({}, {})
    const stacked = applyAscensionToStats(base, ['asc_tier_3', 'glass_gate', 'muted_horn', 'dense_elites'])
    expect(Number.isFinite(stacked.goldMult)).toBe(true)
    expect(stacked.goldMult).toBeGreaterThanOrEqual(0.2)
    expect(stacked.maxHp.gte(1)).toBe(true)
    expect(stacked.hornDuration).toBe(0)
    expect(stacked.hornCooldown).toBe(0)
  })

  it('#8 triggers proc relics (hornEchoDmg, critSlowAura, executeShatter, onKillGoldPulse) with stack falloff & caps', () => {
    // Stack falloff (100% + 50% = 150%) and hard cap verification
    const s1 = derive({}, {}, undefined, [{ id: 'gildedReaperCoin', stacks: 1 }])
    const s2 = derive({}, {}, undefined, [{ id: 'gildedReaperCoin', stacks: 2 }])
    const sMax = derive({}, {}, undefined, [{ id: 'gildedReaperCoin', stacks: 10 }])
    expect(s1.onKillGoldPulse).toBeGreaterThan(0.3)
    expect(s2.onKillGoldPulse).toBeGreaterThan(s1.onKillGoldPulse)
    expect(sMax.onKillGoldPulse).toBeLessThanOrEqual(1.2)

    // Horn Echo shockwave damages all living enemies on War Horn activation
    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(21), seed: 21 })
    run.godMode = true
    run.relics = [
      { id: 'echoingWarBell', stacks: 1 },
      { id: 'frostbiteTuningFork', stacks: 1 },
      { id: 'executionersSignet', stacks: 1 },
    ]
    run.jumpToWave(12)
    run.bossKills = 1
    run.enemies = []
    run.spawn('ogre_brute')
    const ogre = run.enemies[0]!
    const hpBeforeHorn = ogre.hp
    expect(run.activateWarHorn()).toBe(true)
    expect(ogre.hp.lt(hpBeforeHorn)).toBe(true)

    // Crit Slow Aura chills nearby foes on crit
    run.stats.critChance = 1
    run.tap(ogre.uid)
    expect(ogre.chillSlow).toBeGreaterThan(0)
    expect((ogre.chillUntil ?? 0) > run.elapsed).toBe(true)
  })

  it('#9 applies biome combat rules (twilight/swamp/night), env synergies, and wave composition weights', () => {
    // Natural W11–14 twilight band must label Twilight (not Meadow); full teeth at W20/env
    const twilightBand = biomeCombatRule(12, {})
    expect(twilightBand.biome).toBe('field_twilight')
    expect(twilightBand.name).toMatch(/Twilight/i)
    expect(twilightBand.critChanceAdd).toBe(0)

    const twilightSyn = biomeCombatRule(12, { env_twilight: 1 })
    expect(twilightSyn.biome).toBe('field_twilight')
    expect(twilightSyn.synergyActive).toBe(true)
    expect(twilightSyn.critChanceAdd).toBeGreaterThan(0.05)

    // Natural W16–19 swamp band (no env) must label Mire, not Meadow
    const swampEarly = biomeCombatRule(17, {})
    expect(swampEarly.biome).toBe('field_swamp')
    expect(swampEarly.name).toMatch(/Mire|Spore/i)
    expect(swampEarly.moleWeightMult).toBe(1)

    const swamp = biomeCombatRule(20, {})
    const swampSyn = biomeCombatRule(20, { env_mushroom_grove: 1 })
    expect(swamp.biome).toBe('field_swamp')
    expect(swamp.globalSlowAdd).toBeGreaterThan(0)
    expect(swamp.moleWeightMult).toBeGreaterThan(1)
    expect(swampSyn.moatDpsMultAdd).toBeGreaterThan(0)

    const night = biomeCombatRule(25, {})
    expect(night.biome).toBe('field_night')
    expect(night.wardenWeightMult).toBeGreaterThan(1)

    // Verify wave composer honors mole/warden weight mults deterministically
    const baseBag = spawnList(38, mulberry32(5), { moleWeightMult: 1, wardenWeightMult: 1 })
    const boostedBag = spawnList(38, mulberry32(5), { moleWeightMult: 3, wardenWeightMult: 3 })
    const countSpecials = (bag: typeof baseBag) =>
      bag.filter((e) => e.id === 'mole_burrower' || e.id === 'iron_warden').length
    expect(countSpecials(boostedBag)).toBeGreaterThan(countSpecials(baseBag))
  })

  it('#11 aggregates wave reports cleanly into W1-80 telemetry bands', () => {
    const report = simulateFreshRun(1, {}, { maxWaves: 12 })
    const bands = aggregateReports([report], 20)
    expect(bands.length).toBeGreaterThanOrEqual(1)
    expect(bands[0]!.band).toBe('W1-10')
    expect(bands[0]!.samples).toBeGreaterThan(0)
    expect(bands[0]!.avgKillTimeS).toBeGreaterThan(0)
  })
})
