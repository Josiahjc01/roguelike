import { activeLegacyBonuses, type LegacyBonuses } from '../../modules/legacyPrestige'
import { biomeCombatRule, doctrineBiomeBonus } from '../../modules/biomeRules'
import { doctrineById, doctrineRankForWave, type BuildDoctrineId } from '../../modules/buildIdentity'
import { activeHubSynergies } from '../../modules/hubSynergies'
import { writById } from '../../modules/royalWrits'
import economyJson from '../data/json/economy.json'
import {
  applySoftHardCap,
  ARMOR_PIERCE_CAP,
  AUTO_TAP_CAP,
  BASE_CRIT,
  BASE_CRIT_MULT,
  BASE_HP,
  BASE_REPAIR_PCT,
  BASE_TAP,
  BASE_TOWER_DPS,
  CASTLE_ARMOR_CAP,
  CRIT_CAP,
  CRIT_MULT_CAP,
  LIGHTNING_INTERVAL,
  LUCK_CAP,
  MOAT_SLOW_CAP,
  MULTI_TAP_CAP,
  SLOW_RADIUS,
  clamp,
} from '../balance'
import { Big } from '../num/Big'
import { effectValue, type Effect } from '../data/effects'
import { envEffectById } from '../data/environment'
import { META_NODES } from '../data/meta'
import { activeSetEffects, heldSetPieceCount, RELIC_SETS, relicById, relicStackedScale, type HeldRelic } from '../data/relics'
import { researchEffects } from '../../modules/researchLab'
import type { TavernSpyState } from '../../modules/tavern'
import { UPGRADES } from '../data/upgrades'

export type Ranks = Record<string, number>

export type Derived = {
  baseTapDamage: Big
  tapDamage: Big
  critChance: number
  critMult: number
  multiTapChance: number
  splashPct: number
  armorPierce: number
  bossTapFlat: number
  bossTapMult: number
  goldMult: number
  goldFlat: number
  waveGoldFlat: number
  crownMult: number
  maxHp: Big
  armor: number
  regen: number
  repairPct: number
  globalSlow: number
  zoneSlow: number
  slowRadius: number
  towerDps: number
  moatDps: number
  flyingMult: number
  bombResist: number
  costReduction: number
  autoTapRate: number
  luck: number
  startGold: number
  revive: number
  startGems: number
  startWaveFrac: number
  enemyHpMult: number
  enemySpeedMult: number
  enemyCountMult: number
  shamanWeightMult: number
  batWeightMult: number
  moleWeightMult: number
  wardenWeightMult: number
  onKillGoldPulse: number
  critSlowAura: number
  hornEchoDmg: number
  executeShatter: number
  bossPhaseShatter: number
  towerHornVolley: number
  nestBurnAura: number
  doctrineResonant: boolean
  lightningInterval: number
  lightningDamage: Big
  comboMax: number
  interest: number
  hornDuration: number
  hornCooldown: number
  hornPower: number
}

export type StatOverrides = {
  tap?: number | null
  crit?: number | null
}

export function derive(
  meta: Ranks,
  levels: Ranks,
  overrides?: StatOverrides,
  relics: HeldRelic[] = [],
  run?: {
    castleLevel?: number
    researchRanks?: Record<string, number>
    tavernSpy?: TavernSpyState | null
    envRanks?: Record<string, number>
    /** Optional Legacy bonus override (harness / power-split). */
    legacy?: LegacyBonuses
    /** Active wave for biome combat rules. */
    wave?: number
    /** Committed mid-run build doctrine. */
    doctrine?: BuildDoctrineId | null
    tavernHasLoan?: boolean
    tavernGambles?: number
    writs?: string[]
  },
): Derived {
  const leg = run?.legacy ?? activeLegacyBonuses()
  // 1. Base bucket (economy.json base_stats + flat relic adds + research base adds)
  let baseTapFlat = Big.from(leg.tapFlat)
  let baseCrit = BASE_CRIT + leg.critChanceFlat
  let baseCritMult = BASE_CRIT_MULT + leg.critMultFlat
  let baseMaxHp = Big.from(BASE_HP + leg.maxHpFlat)
  let baseArmor = leg.armorFlat
  let baseRepairPct = BASE_REPAIR_PCT + leg.repairFlat
  let baseSlow = 0
  let baseGoldFlat = 0
  let baseWaveGoldFlat = 0
  let baseBossTapFlat = 0
  let baseTowerFlat = BASE_TOWER_DPS + leg.towerDpsFlat
  let baseMultiTap = 0
  let baseSplash = leg.splashFlat
  let basePierce = 0

  // 2. Multiplier / upgrade / meta bucket
  let upgTapFlat = Big.zero
  let tapPct = leg.tapPct
  let critChanceAdd = 0
  let critMultAdd = 0
  let goldPct = leg.goldMult
  let waveGoldPct = 0
  let hpAdd = Big.zero
  let hpMultAdd = leg.maxHpMult
  let armorAdd = 0
  let repairAdd = 0
  let globalSlowAdd = 0
  let zoneSlow = 0
  let moatDps = 0
  let towerFlatAdd = 0
  let towerMultAdd = leg.towerDpsMult
  let multiTapAdd = 0
  let splashAdd = 0
  let pierceAdd = 0
  let bossTapMultAdd = leg.bossDamageMult
  let lightningFraction = 0
  let autoTapRate = leg.autoTapRate
  let costReduction = 0
  let bombResist = 0
  let flyingMultAdd = leg.flyingMult
  let startGold = 0
  let revive = leg.revives
  let startGems = leg.startGems
  let startWaveFrac = leg.startWaveFrac
  let crownMultAdd = 0
  let luck = leg.luckFlat
  let enemyHpMult = 1
  let enemySpeedMult = 1
  let enemyCountMult = 1
  let shamanWeightMult = 1
  let batWeightMult = 1
  let moleWeightMult = 1
  let wardenWeightMult = 1
  let moatDpsMultAdd = 0
  let onKillGoldPulse = 0
  let critSlowAura = 0
  let hornEchoDmg = 0
  let executeShatter = 0
  let bossPhaseShatter = 0
  let towerHornVolley = 0
  let nestBurnAura = 0
  let doctrineResonant = false
  let tapMultProduct = 1
  let comboMax = 0
  let interest = 0
  let hornDuration = leg.hornDuration
  let hornCooldown = leg.hornCooldown
  let hornPower = 0

  const applyBaseRelic = (effects: Effect[], scale: number) => {
    if (scale <= 0) return
    for (const effect of effects) {
      const value = effectValue(effect, scale)
      switch (effect.kind) {
        case 'tapFlat':
          baseTapFlat = baseTapFlat.plus(value)
          break
        case 'critChance':
          baseCrit += value
          break
        case 'critMult':
          baseCritMult += value
          break
        case 'maxHp':
          baseMaxHp = baseMaxHp.plus(value)
          break
        case 'armor':
          baseArmor += value
          break
        case 'regen':
          baseRepairPct += value
          break
        case 'globalSlow':
          baseSlow += value
          break
        case 'goldFlat':
          baseGoldFlat += value
          break
        case 'waveGoldFlat':
          baseWaveGoldFlat += value
          break
        case 'bossTapFlat':
          baseBossTapFlat += value
          break
        case 'towerFlat':
          baseTowerFlat += value
          break
        case 'multiTap':
          baseMultiTap += value
          break
        case 'splash':
          baseSplash += value
          break
        case 'pierce':
          basePierce += value
          break
        case 'onKillGoldPulse':
          onKillGoldPulse += value
          break
        case 'critSlowAura':
          critSlowAura += value
          break
        case 'hornEchoDmg':
          hornEchoDmg += value
          break
        case 'executeShatter':
          executeShatter += value
          break
        case 'bossPhaseShatter':
          bossPhaseShatter += value
          break
        case 'towerHornVolley':
          towerHornVolley += value
          break
        case 'nestBurnAura':
          nestBurnAura += value
          break
        default:
          break
      }
    }
  }

  const apply = (effects: Effect[], n: number, allowLuck = false) => {
    if (n <= 0) return
    for (const effect of effects) {
      if (effect.kind === 'tapPct' && effect.curve?.type === 'exponential') {
        // Milestone multipliers (Frenzy Bell): x ratio per level, stacking multiplicatively.
        tapMultProduct *= Math.pow(effect.curve.ratio, n)
        continue
      }
      const value = effectValue(effect, n)
      switch (effect.kind) {
        case 'tapFlat':
          upgTapFlat = upgTapFlat.plus(value)
          break
        case 'tapPct':
          tapPct += value
          break
        case 'critChance':
          critChanceAdd += value
          break
        case 'critMult':
          critMultAdd += value
          break
        case 'goldPct':
          goldPct += value
          break
        case 'goldFlat':
          baseGoldFlat += value
          break
        case 'waveGoldPct':
          waveGoldPct += value
          break
        case 'waveGoldFlat':
          baseWaveGoldFlat += value
          break
        case 'bossTapFlat':
          baseBossTapFlat += value
          break
        case 'bossTapMult':
          bossTapMultAdd += value
          break
        case 'maxHp':
          hpAdd = hpAdd.plus(value)
          break
        case 'hpMult':
          hpMultAdd += value
          break
        case 'armor':
          armorAdd += value
          break
        case 'regen':
          repairAdd += value
          break
        case 'globalSlow':
          globalSlowAdd += value
          break
        case 'zoneSlow':
          zoneSlow += value
          break
        case 'moatDps':
          moatDps += value
          break
        case 'towerFlat':
          towerFlatAdd += value
          break
        case 'towerMult':
          towerMultAdd += value
          break
        case 'multiTap':
          multiTapAdd += value
          break
        case 'splash':
          splashAdd += value
          break
        case 'pierce':
          pierceAdd += value
          break
        case 'lightning':
          lightningFraction += value
          break
        case 'autoTap':
          autoTapRate += value
          break
        case 'costReduction':
          costReduction += value
          break
        case 'bombResist':
          bombResist += value
          break
        case 'flyingMult':
          flyingMultAdd += value
          break
        case 'startGold':
          startGold += value
          break
        case 'revive':
          revive += value
          break
        case 'startGems':
          startGems += value
          break
        case 'startWaveFrac':
          startWaveFrac += value
          break
        case 'crownMult':
          crownMultAdd += value
          break
        case 'luck':
          if (allowLuck) luck += value
          break
        case 'enemyHpMult':
          enemyHpMult += value
          break
        case 'enemySpeedMult':
          enemySpeedMult += value
          break
        case 'enemyCountMult':
          enemyCountMult += value
          break
        case 'shamanWeightMult':
          shamanWeightMult += value
          break
        case 'batWeightMult':
          batWeightMult += value
          break
        case 'comboMax':
          comboMax += value
          break
        case 'interest':
          interest += value
          break
        case 'hornDuration':
          hornDuration += value
          break
        case 'hornCooldown':
          hornCooldown += value
          break
        case 'hornPower':
          hornPower += value
          break
        case 'onKillGoldPulse':
          onKillGoldPulse += value
          break
        case 'critSlowAura':
          critSlowAura += value
          break
        case 'hornEchoDmg':
          hornEchoDmg += value
          break
        case 'executeShatter':
          executeShatter += value
          break
        case 'bossPhaseShatter':
          bossPhaseShatter += value
          break
        case 'towerHornVolley':
          towerHornVolley += value
          break
        case 'nestBurnAura':
          nestBurnAura += value
          break
        default:
          break
      }
    }
  }

  // Relics go into base bucket first (with copyFalloff 0.5)
  for (const held of relics) {
    const relic = relicById(held.id)
    if (relic) applyBaseRelic(relic.effects, relicStackedScale(held.stacks))
  }
  // Relic set bonuses (flat adds into the same upgrade/meta bucket)
  for (const effect of activeSetEffects(relics)) {
    apply([effect], 1)
  }

  // Research applies base adds for this run
  const BASE_KINDS = new Set(['tapFlat', 'critChance', 'critMult', 'maxHp', 'armor', 'regen', 'globalSlow', 'goldFlat', 'waveGoldFlat', 'bossTapFlat', 'towerFlat', 'multiTap', 'splash', 'pierce'])
  for (const entry of researchEffects(run?.researchRanks ?? {})) {
    if (BASE_KINDS.has(entry.effect.kind)) applyBaseRelic([entry.effect], entry.rank)
    else apply([entry.effect], entry.rank)
  }

  // Crown prestige tree (luck ONLY from cr_tr_rabbits_foot)
  for (const node of META_NODES) {
    apply(node.effects, meta[node.id] ?? 0, node.id === 'cr_tr_rabbits_foot')
  }

  // Run upgrades (tap + castle JSON tracks)
  for (const upgrade of UPGRADES) {
    apply(upgrade.effects, levels[upgrade.id] ?? 0, false)
  }

  // Environmental effects (P2)
  if (run?.envRanks) {
    for (const [id, rank] of Object.entries(run.envRanks)) {
      const def = envEffectById(id)
      if (def && rank > 0) apply(def.effects, rank, false)
    }
  }

  // Biome combat rules + matching env synergies (Item #9)
  if (run?.wave && run.wave > 0) {
    const bRule = biomeCombatRule(run.wave, run.envRanks ?? {})
    critChanceAdd += bRule.critChanceAdd
    critMultAdd += bRule.critMultAdd
    globalSlowAdd += bRule.globalSlowAdd
    moatDpsMultAdd += bRule.moatDpsMultAdd
    towerMultAdd += bRule.towerMultAdd
    flyingMultAdd += bRule.flyingMultAdd
    enemySpeedMult *= bRule.enemySpeedMult
    batWeightMult *= bRule.batWeightMult
    shamanWeightMult *= bRule.shamanWeightMult
    moleWeightMult *= bRule.moleWeightMult
    wardenWeightMult *= bRule.wardenWeightMult
  }

  // Exclusive mid-run build-identity doctrine + Rank-Ups II/III (#5, #25, #26) + Resonance (#15) + Field Manuals (#44)
  const doc = doctrineById(run?.doctrine)
  if (doc) {
    const { mult: rankMult } = doctrineRankForWave(run?.wave ?? 15)
    critChanceAdd += ((doc.bonuses.critChanceAdd ?? 0) - (doc.penalties.critChanceSub ?? 0)) * rankMult
    critMultAdd += ((doc.bonuses.critMultAdd ?? 0) - (doc.penalties.critMultSub ?? 0)) * rankMult
    hornPower += (doc.bonuses.hornPowerAdd ?? 0) * rankMult
    zoneSlow += (doc.bonuses.zoneSlowAdd ?? 0) * rankMult
    moatDpsMultAdd += ((doc.bonuses.moatDpsMultAdd ?? 0) - (doc.penalties.moatDpsMultSub ?? 0)) * rankMult
    pierceAdd += (doc.bonuses.pierceAdd ?? 0) * rankMult
    towerMultAdd += ((doc.bonuses.towerMultAdd ?? 0) - (doc.penalties.towerMultSub ?? 0)) * rankMult
    hpMultAdd += ((doc.bonuses.hpMultAdd ?? 0) - (doc.penalties.hpMultSub ?? 0)) * rankMult
    armorAdd += (doc.bonuses.armorAdd ?? 0) * rankMult
    goldPct += (doc.bonuses.goldPctAdd ?? 0) * rankMult
    interest += (doc.bonuses.interestAdd ?? 0) * rankMult
    tapPct -= (doc.penalties.tapPctSub ?? 0) * rankMult

    // Doctrine Resonance (#15): small capped bonus when >= 2 pieces of matching set held
    const matchSet = RELIC_SETS.find((s) => s.id === doc.resonantSetId)
    if (matchSet && heldSetPieceCount(relics, matchSet) >= 2) {
      doctrineResonant = true
      if (doc.id === 'crit_chorus') hornPower += 0.1
      else if (doc.id === 'briar_gate') moatDpsMultAdd += 0.12
      else if (doc.id === 'keep_bulwark') towerMultAdd += 0.12
      else if (doc.id === 'treasury_scald') goldPct += 0.12
    }

    // Doctrine x Biome Field Manuals (#44)
    if (run?.wave && run.wave > 0) {
      const bRuleNow = biomeCombatRule(run.wave, run.envRanks ?? {})
      const fm = doctrineBiomeBonus(doc.id, bRuleNow.biome)
      critChanceAdd += fm.critChanceAdd ?? 0
      moatDpsMultAdd += fm.moatDpsMultAdd ?? 0
      towerMultAdd += fm.towerMultAdd ?? 0
      goldPct += fm.goldPctAdd ?? 0
    }
  }

  // Lab <-> Tavern <-> Env cross-hub synergies (#24)
  for (const syn of activeHubSynergies({
    researchRanks: run?.researchRanks,
    envRanks: run?.envRanks,
    tavernSpy: run?.tavernSpy,
    tavernHasLoan: run?.tavernHasLoan,
    tavernGambles: run?.tavernGambles,
  })) {
    critChanceAdd += syn.critChanceAdd ?? 0
    critMultAdd += syn.critMultAdd ?? 0
    goldPct += syn.goldPctAdd ?? 0
    waveGoldPct += syn.waveGoldPctAdd ?? 0
    tapPct += syn.tapPctAdd ?? 0
    moatDpsMultAdd += syn.moatDpsMultAdd ?? 0
    bossTapMultAdd += syn.bossTapMultAdd ?? 0
    luck += syn.luckAdd ?? 0
    crownMultAdd += syn.crownMultAdd ?? 0
    pierceAdd += syn.pierceAdd ?? 0
    towerMultAdd += syn.towerMultAdd ?? 0
    shamanWeightMult += syn.shamanWeightMultAdd ?? 0
  }

  // Royal Writs run-only choices (#10)
  for (const wid of run?.writs ?? []) {
    const w = writById(wid)
    if (!w) continue
    pierceAdd += w.effects.pierceAdd ?? 0
    enemyCountMult += w.effects.enemyCountMultAdd ?? 0
    luck += w.effects.luckAdd ?? 0
    hpMultAdd += w.effects.hpMultAdd ?? 0
    moatDpsMultAdd += w.effects.moatDpsMultAdd ?? 0
    goldPct += w.effects.goldPctAdd ?? 0
    enemySpeedMult += w.effects.enemySpeedMultAdd ?? 0
    towerMultAdd += w.effects.towerMultAdd ?? 0
    hornDuration += w.effects.hornDurationAdd ?? 0
    repairAdd += w.effects.repairAdd ?? 0
  }

  // Tavern Spy (next combat wave only)
  if (run?.tavernSpy) {
    tapPct += run.tavernSpy.tapPct
    critChanceAdd += run.tavernSpy.critChance
  }

  // Apply economy.json caps
  const baseTapDamage = Big.from(BASE_TAP).plus(baseTapFlat).plus(upgTapFlat)
  const tapDamage =
    overrides?.tap != null ? Big.from(overrides.tap) : baseTapDamage.times(Math.max(0.1, 1 + tapPct) * tapMultProduct)

  const critChance =
    overrides?.crit != null ? clamp(overrides.crit, 0, 1) : clamp(baseCrit + critChanceAdd, 0, CRIT_CAP)
  const critMult = clamp(baseCritMult + critMultAdd, 1, CRIT_MULT_CAP)
  const multiTapChance = clamp(baseMultiTap + multiTapAdd, 0, MULTI_TAP_CAP)
  const splashPct = clamp(baseSplash + splashAdd, 0, 1)
  const armorPierce = clamp(basePierce + pierceAdd, 0, ARMOR_PIERCE_CAP)

  const goldMult = applySoftHardCap(Math.max(0.1, 1 + goldPct + waveGoldPct * 0.25), economyJson.caps.gold_mult)
  const crownMult = applySoftHardCap(Math.max(0.1, 1 + crownMultAdd), economyJson.caps.crown_mult)

  const maxHp = baseMaxHp.plus(hpAdd).times(Math.max(0.5, 1 + hpMultAdd)).round()
  const armor = clamp(baseArmor + armorAdd, 0, CASTLE_ARMOR_CAP)
  const repairPct = applySoftHardCap(baseRepairPct + repairAdd, economyJson.caps.repair_pct)
  const rawRegen = maxHp.times(repairPct * 0.1).toNumber()
  const regen = Number.isFinite(rawRegen) ? rawRegen : Number.MAX_SAFE_INTEGER

  const globalSlow = clamp(baseSlow + globalSlowAdd, 0, MOAT_SLOW_CAP)
  const clampedZoneSlow = clamp(zoneSlow, 0, MOAT_SLOW_CAP)
  const slowed = clampedZoneSlow > 0 || globalSlow > 0

  return {
    baseTapDamage,
    tapDamage,
    critChance,
    critMult,
    multiTapChance,
    splashPct,
    armorPierce,
    bossTapFlat: baseBossTapFlat,
    bossTapMult: 1 + bossTapMultAdd,
    goldMult,
    goldFlat: baseGoldFlat,
    waveGoldFlat: baseWaveGoldFlat,
    crownMult,
    maxHp,
    armor,
    regen,
    repairPct,
    globalSlow,
    zoneSlow: clampedZoneSlow,
    slowRadius: slowed ? SLOW_RADIUS : 0,
    towerDps: Math.max(0, (baseTowerFlat + towerFlatAdd) * Math.max(0.2, 1 + towerMultAdd)),
    moatDps: Math.max(0, moatDps * Math.max(0.25, 1 + moatDpsMultAdd)),
    flyingMult: 1 + flyingMultAdd,
    bombResist: clamp(bombResist, 0, economyJson.caps.bomb_damage_reduction.hard_cap),
    costReduction: clamp(costReduction, 0, economyJson.caps.cost_reduction.hard_cap),
    autoTapRate: clamp(autoTapRate, 0, leg.autoClickerUnlocked ? Math.min(12, AUTO_TAP_CAP + leg.autoTapRate) : AUTO_TAP_CAP),
    luck: clamp(luck, 0, LUCK_CAP),
    startGold,
    revive: Math.max(0, Math.floor(revive)),
    startGems: Math.max(0, Math.floor(startGems)),
    startWaveFrac: clamp(startWaveFrac, 0, economyJson.caps.start_wave_frac.hard_cap),
    enemyHpMult: Math.max(0.5, enemyHpMult),
    enemySpeedMult: Math.max(economyJson.caps.enemy_speed_mult.hard_min, enemySpeedMult),
    enemyCountMult: Math.max(0.5, enemyCountMult),
    shamanWeightMult: Math.max(0.25, shamanWeightMult),
    batWeightMult: Math.max(0.25, batWeightMult),
    moleWeightMult: Math.max(0.25, moleWeightMult),
    wardenWeightMult: Math.max(0.25, wardenWeightMult),
    onKillGoldPulse: onKillGoldPulse > 0 ? Math.min(1.2, 1.2 * (1 - Math.exp(-onKillGoldPulse / 1.2))) : 0,
    critSlowAura: critSlowAura > 0 ? Math.min(0.35, 0.35 * (1 - Math.exp(-critSlowAura / 0.35))) : 0,
    hornEchoDmg: hornEchoDmg > 0 ? Math.min(12, 12 * (1 - Math.exp(-hornEchoDmg / 12))) : 0,
    executeShatter: executeShatter > 0 ? Math.min(0.8, 0.8 * (1 - Math.exp(-executeShatter / 0.8))) : 0,
    bossPhaseShatter: bossPhaseShatter > 0 ? Math.min(8, 8 * (1 - Math.exp(-bossPhaseShatter / 8))) : 0,
    towerHornVolley: Math.min(3, Math.max(0, Math.floor(towerHornVolley))),
    nestBurnAura: nestBurnAura > 0 ? Math.min(0.6, 0.6 * (1 - Math.exp(-nestBurnAura / 0.6))) : 0,
    doctrineResonant,
    lightningInterval: lightningFraction > 0 ? LIGHTNING_INTERVAL : 0,
    lightningDamage: lightningFraction > 0 ? tapDamage.times(lightningFraction) : Big.zero,
    comboMax: clamp(comboMax, 0, 0.4),
    interest: clamp(interest, 0, economyJson.caps.interest_rate.hard_cap),
    hornDuration: Math.max(0, hornDuration),
    hornCooldown: Math.max(0, hornCooldown),
    hornPower: Math.max(0, hornPower),
  }
}
