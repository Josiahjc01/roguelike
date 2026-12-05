import { describe, expect, it, beforeEach } from 'vitest'
import { Big } from '../src/game/num/Big'
import { SaveGame } from '../src/game/save/save'
import { MemoryBackend } from '../src/game/save/storage'
import { session } from '../src/game/session'
import { derive } from '../src/game/sim/derive'
import {
  aggregateLegacyBonuses,
  buyLegacyNode,
  canBuyLegacyNode,
  categoryMinStage,
  isLegacyNodeOwned,
  isLegacyNodeUnlocked,
  LEGACY_MAX_STAGE,
  LEGACY_NODES,
  legacyNodeById,
  legacyNodeStage,
  performLegacyPrestige,
  projectedLegacyEssence,
} from '../src/modules/legacyPrestige'

describe('legacy prestige & 5-stage legacy essence', () => {
  beforeEach(async () => {
    const save = new SaveGame(new MemoryBackend())
    await save.load()
    session.save = save
  })

  it('starts with the free center node and 4 unlocked starting branches', () => {
    const stages = session.save!.data.legacyStages
    expect(isLegacyNodeOwned('legacy_heart', stages)).toBe(true)
    for (const id of ['leg_def_1', 'leg_for_1', 'leg_mgt_1', 'leg_twr_1']) {
      const node = legacyNodeById(id)!
      expect(isLegacyNodeUnlocked(node, stages)).toBe(true)
    }
    expect(isLegacyNodeUnlocked(legacyNodeById('leg_def_2')!, stages)).toBe(false)
    expect(LEGACY_NODES.length).toBeGreaterThanOrEqual(17)
    expect(LEGACY_MAX_STAGE).toBe(5)
  })

  it('prestiges by wiping run/crowns/ranks/bestWave but keeping relic discovery', () => {
    const save = session.save!
    save.data.bestWave = 15
    save.data.crowns = Big.from(40)
    save.data.bossKills = 2
    save.data.ranks = { cr_royal_seal: 1 }
    save.data.discoveredRelics = ['rustyCrown']

    const expected = projectedLegacyEssence({ bestWave: 15, crowns: Big.from(40), bossKills: 2 })
    expect(expected).toBeGreaterThan(0)

    const res = performLegacyPrestige()
    expect(res.gained).toBe(expected)
    expect(save.data.legacyEssence).toBe(expected)
    expect(save.data.legacyPrestiges).toBe(1)
    expect(save.data.crowns.eq(0)).toBe(true)
    expect(save.data.ranks).toEqual({})
    expect(save.data.bestWave).toBe(0)
    expect(save.data.discoveredRelics).toEqual(['rustyCrown'])
    expect(save.data.legacySoftLandWave).toBeGreaterThan(0)
  })

  it('enforces category-wide stage gating up to 5 stages and scales bonuses in derive()', () => {
    const save = session.save!
    save.grantLegacyEssence(5000)

    // Stage 1 unlock chain in Player Damage ('might')
    expect(buyLegacyNode('leg_mgt_1').ok).toBe(true)
    // Stage 2 is locked until ALL 4 'might' upgrades reach Stage 1!
    expect(canBuyLegacyNode('leg_mgt_1')).toBe(false)

    expect(buyLegacyNode('leg_mgt_2').ok).toBe(true)
    expect(buyLegacyNode('leg_mgt_3').ok).toBe(true)
    expect(canBuyLegacyNode('leg_mgt_1')).toBe(false)
    expect(buyLegacyNode('leg_mgt_4').ok).toBe(true)

    // Now entire 'might' category is at Stage 1 -> Stage 2 unlocks for all 4!
    expect(categoryMinStage('might', save.data.legacyStages)).toBe(1)
    expect(canBuyLegacyNode('leg_mgt_1')).toBe(true)

    // Advance all 4 'might' upgrades all the way to Stage 5
    for (let target = 2; target <= 5; target++) {
      for (const id of ['leg_mgt_1', 'leg_mgt_2', 'leg_mgt_3', 'leg_mgt_4']) {
        expect(buyLegacyNode(id).ok).toBe(true)
        expect(legacyNodeStage(id, save.data.legacyStages)).toBe(target)
      }
    }
    expect(canBuyLegacyNode('leg_mgt_1')).toBe(false)

    const bonuses = aggregateLegacyBonuses(save.data.legacyStages)
    expect(bonuses.tapFlat).toBe(5) // 1 * 5 stages
    expect(bonuses.autoClickerUnlocked).toBe(true)
    expect(bonuses.autoTapRate).toBe(7.5) // 1.5 * 5 stages

    const stats = derive({}, {}, {}, [], undefined)
    expect(stats.tapDamage.toNumber()).toBeGreaterThanOrEqual(11)
    expect(stats.autoTapRate).toBeGreaterThan(0)
  })
})
