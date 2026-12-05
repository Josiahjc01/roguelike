import { describe, expect, it, beforeEach } from 'vitest'
import { Big } from '../src/game/num/Big'
import { SaveGame } from '../src/game/save/save'
import { MemoryBackend } from '../src/game/save/storage'
import { session } from '../src/game/session'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import { derive } from '../src/game/sim/derive'
import { maxedLegacyStages, simulateFreshRun } from '../src/game/sim/freshRun'
import {
  ASCENSION_MODS,
  applyAscensionToStats,
  ascensionRewardMult,
} from '../src/modules/ascension'
import { ACHIEVEMENTS, syncFeats } from '../src/modules/achievements'
import {
  effectiveSoftLandWave,
  LEGACY_NODES,
  nextAffordableLegacyTarget,
  performLegacyPrestige,
  projectedLegacyEssenceParts,
} from '../src/modules/legacyPrestige'
import { powerSourcePercents, powerSourceSplit } from '../src/modules/powerSources'
import { RELIC_SETS, RELICS, activeSetEffects } from '../src/game/data/relics'

describe('legacy meta PX backlog', () => {
  beforeEach(async () => {
    const save = new SaveGame(new MemoryBackend())
    await save.load()
    session.save = save
  })

  it('keeps relic discovery across prestige and banks soft-land', () => {
    const save = session.save!
    save.data.bestWave = 30
    save.data.crowns = Big.from(40)
    save.data.bossKills = 2
    save.data.discoveredRelics = ['rustyCrown', 'goblinTooth']
    const softBefore = Math.floor(30 * 0.18)
    const res = performLegacyPrestige()
    expect(res.gained).toBeGreaterThan(0)
    expect(save.data.discoveredRelics).toEqual(['rustyCrown', 'goblinTooth'])
    expect(save.data.bestWave).toBe(0)
    expect(save.data.legacyAnchorWave).toBe(30)
    expect(save.data.legacySoftLandWave).toBeGreaterThanOrEqual(softBefore)
    expect(effectiveSoftLandWave()).toBeGreaterThanOrEqual(softBefore)
  })

  it('starts a post-Legacy run at the soft-land wave', () => {
    const save = session.save!
    save.data.legacySoftLandWave = 5
    save.data.legacyPrestiges = 1
    const sim = new RunSim({
      bus: new EventBus<GameEventMap>(),
      rng: mulberry32(1),
      seed: 1,
      softLandWave: effectiveSoftLandWave(),
    })
    expect(sim.wave).toBeGreaterThanOrEqual(5)
  })

  it('grows the Legacy tree past four capstones with an Age ring', () => {
    expect(LEGACY_NODES.length).toBeGreaterThanOrEqual(21)
    expect(LEGACY_NODES.some((n) => n.id === 'leg_age_dawn')).toBe(true)
    expect(LEGACY_NODES.some((n) => n.branch === 'age')).toBe(true)
  })

  it('exposes essence breakdown and next-node projection', () => {
    const parts = projectedLegacyEssenceParts({ bestWave: 30, crowns: Big.from(100), bossKills: 3 })
    expect(parts.total).toBeGreaterThan(0)
    expect(parts.waves + parts.crowns + parts.bosses).toBeGreaterThan(0)
    session.save!.grantLegacyEssence(3)
    const next = nextAffordableLegacyTarget()
    expect(next.node).not.toBeNull()
    expect(next.cost).toBeGreaterThan(0)
  })

  it('unlocks Legacy feats after prestige and spends', () => {
    expect(ACHIEVEMENTS.some((a) => a.id === 'legacy-first')).toBe(true)
    const save = session.save!
    save.data.bestWave = 20
    save.data.crowns = Big.from(20)
    performLegacyPrestige()
    syncFeats()
    expect(save.data.achievements).toContain('legacy-first')
    save.grantLegacyEssence(200)
    save.buyLegacyUpgrade('leg_mgt_1', 2)
    syncFeats()
    expect(save.data.legacyEssenceSpent).toBeGreaterThan(0)
  })

  it('attributes power across Legacy / Crowns / Shop', () => {
    session.save!.data.legacyStages = { legacy_heart: 1, leg_mgt_1: 5, leg_twr_1: 5 }
    const split = powerSourceSplit({ cr_royal_seal: 1, cr_sc_might: 2 }, { tap_pointy_finger: 5 })
    const pct = powerSourcePercents(split)
    expect(split.total).toBeGreaterThan(0)
    expect(pct.L + pct.C + pct.S).toBe(100)
  })

  it('ships War Chorus set and late relics', () => {
    expect(RELICS.length).toBeGreaterThanOrEqual(28)
    expect(RELIC_SETS.some((s) => s.id === 'set_war_chorus')).toBe(true)
    const fx = activeSetEffects([
      { id: 'brassMouthpiece', stacks: 1 },
      { id: 'crackedBugle', stacks: 1 },
    ])
    expect(fx.some((e) => e.kind === 'hornDuration')).toBe(true)
  })

  it('applies Ascension modifiers for reward and glass gate', () => {
    expect(ASCENSION_MODS.length).toBeGreaterThanOrEqual(4)
    expect(ascensionRewardMult(['glass_gate', 'dense_elites'])).toBeGreaterThan(1.2)
    const base = derive({}, {})
    const glass = applyAscensionToStats(base, ['glass_gate'])
    expect(glass.maxHp.lt(base.maxHp)).toBe(true)
    const sim = new RunSim({
      bus: new EventBus<GameEventMap>(),
      rng: mulberry32(2),
      seed: 2,
      ascensionMods: ['muted_horn'],
    })
    expect(sim.activateWarHorn()).toBe(false)
  })

  it('tracks session streak gems across days', () => {
    const save = session.save!
    const day1 = new Date(2026, 11, 1)
    const day2 = new Date(2026, 11, 2)
    expect(save.notePlayDay(day1).bonusGems).toBe(0)
    const r2 = save.notePlayDay(day2)
    expect(r2.streak).toBe(2)
    expect(r2.bonusGems).toBe(1)
    expect(save.data.pendingStreakGems).toBe(1)
    expect(save.consumePendingStreakGems()).toBe(1)
    expect(save.data.pendingStreakGems).toBe(0)
  })

  it('runs a maxed-Legacy harness without timing out instantly', () => {
    const report = simulateFreshRun(1, {}, { legacyStages: maxedLegacyStages() })
    expect(report.tap).toBeGreaterThan(10)
    expect(report.cleared).toBeGreaterThan(5)
  })
})
