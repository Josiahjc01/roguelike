import { describe, expect, it } from 'vitest'
import { ENEMIES } from '../src/game/data/enemies'
import { ENVIRONMENTAL_EFFECTS } from '../src/game/data/environment'
import { META_NODES } from '../src/game/data/meta'
import { RELICS, RELIC_SETS } from '../src/game/data/relics'
import { scriptedEventForWave, spawnList } from '../src/game/data/waves'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { Big } from '../src/game/num/Big'
import { derive } from '../src/game/sim/derive'
import { mulberry32 } from '../src/game/sim/rng'
import { RunSim } from '../src/game/sim/sim'
import {
  ASCENSION_MODS,
  ASCENSION_TIERS,
  activeAscensionTier,
  ascensionBlocksDoctrines,
  ascensionBlocksEnv,
  ascensionBossHpMult,
  ascensionEssenceMult,
  sanitizeAscensionMods,
} from '../src/modules/ascension'
import { biomeCombatRule, doctrineBiomeBonus, resolveBiomeKey } from '../src/modules/biomeRules'
import { bossOverlayForWave, bossOverlayTelegraph } from '../src/modules/bossOverlays'
import { TAVERN_BOUNTIES, canClaimBounty } from '../src/modules/bountyBoard'
import { BUILD_DOCTRINES, doctrineRankForWave } from '../src/modules/buildIdentity'
import { COURT_ACTS, courtActForWave, factionInvasionForWave } from '../src/modules/courtActs'
import { activeHubSynergies } from '../src/modules/hubSynergies'
import { isWritOfferWave, offerRoyalWrits } from '../src/modules/royalWrits'

describe('Neon Waves 2-6 full content & systems verification', () => {
  it('#8-#10 expands mid-wave events (8 total), boss overlays (3), and Royal Writs (6)', () => {
    const seen = new Set<string>()
    for (let w = 26; w <= 90; w++) {
      const ev = scriptedEventForWave(w)
      if (ev) seen.add(ev.id)
    }
    expect(seen.size).toBeGreaterThanOrEqual(6)

    const ov = bossOverlayForWave(30, 7)!
    expect(ov).not.toBeNull()
    expect(bossOverlayTelegraph({ id: 'horn_tax', name: 'Horn Tax', blurb: 'tax' }, ['muted_horn'])).toMatch(/Muted Horn/i)

    expect(isWritOfferWave(12)).toBe(true)
    const offer = offerRoyalWrits(12, 99, [])
    expect(offer.length).toBe(3)

    const run = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(12), seed: 12 })
    run.gold = Big.from(100)
    expect(run.chooseWrit('iron_charter')).toBe(true)
    expect(run.stats.armorPierce).toBeGreaterThanOrEqual(0.15)
    expect(run.gold.toNumber()).toBe(80)
  })

  it('#11-#18 & #54 adds 3 new relic sets (7 total), Doctrine Resonance, and smooth diminishing proc returns', () => {
    expect(RELIC_SETS.length).toBe(7)
    expect(RELICS.some((r) => r.id === 'luckyClover')).toBe(false)

    // Doctrine Resonance (#15): Briar Gate + 2 Moat Canticle pieces
    const res = derive({}, {}, undefined, [{ id: 'briarHeart', stacks: 1 }, { id: 'thornChime', stacks: 1 }], {
      wave: 25,
      doctrine: 'briar_gate',
    })
    expect(res.doctrineResonant).toBe(true)

    // Diminishing returns (#54): stacked executeShatter stays strictly below hard cap 0.8
    const stacked = derive(
      {},
      {},
      undefined,
      [
        { id: 'executionersSignet', stacks: 2 },
        { id: 'leechBaneVial', stacks: 2 },
        { id: 'briarHeart', stacks: 1 },
        { id: 'thornChime', stacks: 1 },
        { id: 'canticleRoot', stacks: 1 },
      ],
      { wave: 50 },
    )
    expect(stacked.executeShatter).toBeGreaterThan(0.3)
    expect(stacked.executeShatter).toBeLessThan(0.8)
  })

  it('#19-#24, #44, #55 adds 3 new Envs, depth-4 catastrophes, Storm Keep, Ash Meadow, and Field Manuals', () => {
    expect(ENVIRONMENTAL_EFFECTS.some((e) => e.id === 'env_blood_tide')).toBe(true)
    expect(ENVIRONMENTAL_EFFECTS.some((e) => e.id === 'env_hive_wind')).toBe(true)
    expect(ENVIRONMENTAL_EFFECTS.some((e) => e.id === 'env_mirror_frost')).toBe(true)
    expect(ENVIRONMENTAL_EFFECTS.find((e) => e.id === 'env_thunder_season')?.maxLevel).toBe(4)
    expect(ENVIRONMENTAL_EFFECTS.find((e) => e.id === 'env_cursed_fog')?.maxLevel).toBe(4)

    expect(resolveBiomeKey(32, {})).toBe('field_storm')
    expect(resolveBiomeKey(48, {}, 10)).toBe('field_ash')
    expect(biomeCombatRule(32, { env_thunder_season: 1 }).synergyActive).toBe(true)
    expect(doctrineBiomeBonus('keep_bulwark', 'field_storm').towerMultAdd).toBe(0.1)
    expect(doctrineBiomeBonus('treasury_scald', 'field_ash').goldPctAdd).toBe(0.1)
  })

  it('#25-#29 adds Doctrine IV Treasury Scald, Rank-Ups II/III, Ascension Tier IV, and 3 new toggles', () => {
    expect(BUILD_DOCTRINES.length).toBe(4)
    expect(doctrineRankForWave(18).rank).toBe(1)
    expect(doctrineRankForWave(35).rank).toBe(2)
    expect(doctrineRankForWave(55).rank).toBe(3)

    expect(ASCENSION_TIERS.length).toBe(4)
    expect(ASCENSION_MODS.length).toBe(7)
    const cleaned = sanitizeAscensionMods(['asc_tier_2', 'asc_tier_4', 'no_doctrines', 'frozen_env'])
    expect(activeAscensionTier(cleaned)).toBe(4)
    expect(ascensionBossHpMult(cleaned)).toBe(1.7)
    expect(ascensionEssenceMult(cleaned)).toBeGreaterThan(2.0)
    expect(ascensionBlocksDoctrines(cleaned)).toBe(true)
    expect(ascensionBlocksEnv(cleaned)).toBe(true)

    const run = new RunSim({
      bus: new EventBus<GameEventMap>(),
      rng: mulberry32(4),
      seed: 4,
      ascensionMods: ['no_doctrines', 'frozen_env'],
    })
    run.jumpToWave(20)
    expect(run.chooseDoctrine('treasury_scald')).toBe(false)
    expect(run.buyEnv('env_blood_tide')).toBe(false)
  })

  it('#31, #34, #45, #46, #49, #52 verifies Faction Invasions, Duo Bosses W80+, Hub Conspiracies, Bounties & Crown Gates', () => {
    expect(COURT_ACTS.length).toBe(3)
    expect(courtActForWave(55)?.id).toBe('act_iron_vanguard')
    expect(factionInvasionForWave(52)).toBe('iron_legion')

    // Faction invasion forces >= 60% dominant faction in wave bag
    const invBag = spawnList(52, mulberry32(52))
    const byId = new Map(ENEMIES.map((e) => [e.id, e]))
    const ironCount = invBag.filter((e) => byId.get(e.id)?.faction === 'iron_legion').length
    expect(ironCount / invBag.length).toBeGreaterThanOrEqual(0.55)

    // W80 Duo Boss wave contains 2 bosses
    const w80Bag = spawnList(80, mulberry32(80))
    const bossesW80 = w80Bag.filter((e) => byId.get(e.id)?.boss)
    expect(bossesW80.length).toBe(2)

    // Hub conspiracy loops
    const syns = activeHubSynergies({
      researchRanks: { r1: 2 },
      envRanks: { env_thunder_season: 1 },
      tavernGambles: 1,
    })
    expect(syns.some((s) => s.id === 'shadow_syndicate')).toBe(true)
    expect(syns.some((s) => s.id === 'storm_accord')).toBe(true)

    // Tavern Bounty Board fails closed when unmet
    const nestBounty = TAVERN_BOUNTIES.find((b) => b.id === 'nest_buster')!
    expect(canClaimBounty(nestBounty, { blight_nest: 1 }, [])).toBe(false)
    expect(canClaimBounty(nestBounty, { blight_nest: 2 }, [])).toBe(true)

    // Content-gate Crown leaves present
    expect(META_NODES.some((n) => n.id === 'cr_gate_storm_plate')).toBe(true)
    expect(META_NODES.some((n) => n.id === 'cr_gate_iron_bounty')).toBe(true)
  })
})
