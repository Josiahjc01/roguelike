import { effectValue, type Effect, type EffectKind } from '../data/effects'
import { I, type IconRef } from './kit3'

/** Icon for an effect kind (shop, lab, crown tree, environment rows). */
export function iconForKind(kind: EffectKind | undefined): IconRef {
  switch (kind) {
    case 'tapFlat':
    case 'tapPct':
      return I.sword
    case 'critChance':
    case 'critMult':
      return I.crit
    case 'multiTap':
      return I.multitap
    case 'autoTap':
      return I.autotap
    case 'comboMax':
      return I.note
    case 'hornDuration':
    case 'hornCooldown':
    case 'hornPower':
      return I.flag
    case 'splash':
      return I.accuracy
    case 'pierce':
    case 'bombResist':
    case 'armor':
      return I.shield
    case 'bossTapFlat':
    case 'bossTapMult':
      return I.skull
    case 'maxHp':
    case 'hpMult':
    case 'revive':
      return I.heart
    case 'regen':
      return I.repair
    case 'towerFlat':
    case 'towerMult':
    case 'flyingMult':
      return I.tower
    case 'globalSlow':
    case 'zoneSlow':
      return I.terrain
    case 'moatDps':
      return I.moat
    case 'lightning':
      return I.weather
    case 'gemBonus':
    case 'startGems':
      return I.gem
    case 'crownMult':
      return I.crown
    case 'luck':
      return I.chest
    case 'startWaveFrac':
      return I.flag
    case 'enemyHpMult':
    case 'enemySpeedMult':
    case 'enemyCountMult':
    case 'shamanWeightMult':
    case 'batWeightMult':
      return I.weather
    default:
      return I.gold
  }
}

const UPGRADE_ICON: Record<string, IconRef> = {
  tap_pointy_finger: I.sword,
  tap_iron_thimble: I.shield,
  tap_lucky_clover: I.chest,
  tap_gnome_hammer: I.crit,
  tap_double_poke: I.multitap,
  tap_squire: I.autotap,
  tap_rhythm_drum: I.note,
  tap_war_horn: I.flag,
  tap_ricochet: I.accuracy,
  tap_shield_cracker: I.shield,
  tap_giants_bane: I.skull,
  tap_frenzy_bell: I.crit,
}

export function iconForEffects(effects: Effect[]): IconRef {
  return iconForKind(effects[0]?.kind)
}

export function iconForUpgrade(id: string, effects: Effect[]): IconRef {
  return UPGRADE_ICON[id] ?? iconForEffects(effects)
}

function num(n: number): string {
  const r = Math.round(n * 100) / 100
  return Number.isInteger(r) ? String(r) : String(r)
}

function pct(n: number): string {
  const v = Math.round(n * 1000) / 10
  return `${Number.isInteger(v) ? v : v.toFixed(1)}%`
}

/** Compact row label for an effect amount, e.g. +12 Tap, +10% Armor, x1.25 Tap. */
export function shortEffect(kind: EffectKind, amount: number): string {
  const sign = amount < 0 ? '' : '+'
  switch (kind) {
    case 'tapFlat':
      return `${sign}${num(amount)} Tap`
    case 'tapPct':
      return `${sign}${pct(amount)} Tap`
    case 'critChance':
      return `${sign}${pct(amount)} Crit`
    case 'critMult':
      return `+${num(amount)}x Crit`
    case 'multiTap':
      return `${sign}${pct(amount)} Multi`
    case 'autoTap':
      return `+${num(amount)}/s Auto`
    case 'comboMax':
      return `${sign}${pct(amount)} Combo`
    case 'hornDuration':
      return `+${num(amount)}s Horn`
    case 'hornCooldown':
      return `-${num(amount)}s CD`
    case 'hornPower':
      return `${sign}${pct(amount)} Horn`
    case 'splash':
      return `${sign}${pct(amount)} Splash`
    case 'pierce':
      return `${sign}${pct(amount)} Pierce`
    case 'bossTapFlat':
      return `+${num(amount)} Boss`
    case 'bossTapMult':
      return `${sign}${pct(amount)} Boss`
    case 'maxHp':
      return `+${num(amount)} HP`
    case 'hpMult':
      return `${sign}${pct(amount)} HP`
    case 'armor':
      return `${sign}${pct(amount)} Armor`
    case 'regen':
      return `${sign}${pct(amount)} Repair`
    case 'towerFlat':
      return `+${num(amount)} DPS`
    case 'towerMult':
      return `${sign}${pct(amount)} DPS`
    case 'flyingMult':
      return `${sign}${pct(amount)} Air`
    case 'globalSlow':
    case 'zoneSlow':
      return `${sign}${pct(amount)} Slow`
    case 'moatDps':
      return `+${num(amount)} Moat`
    case 'goldPct':
      return `${sign}${pct(amount)} Gold`
    case 'goldFlat':
      return `+${num(amount)} Gold`
    case 'waveGoldPct':
      return `${sign}${pct(amount)} Bonus`
    case 'waveGoldFlat':
      return `+${num(amount)} Bonus`
    case 'interest':
      return `${sign}${pct(amount)} Int.`
    case 'costReduction':
      return `-${pct(amount)} Cost`
    case 'bombResist':
      return `${sign}${pct(amount)} Bomb`
    case 'gemBonus':
    case 'startGems':
      return `+${num(amount)} Gem`
    case 'startGold':
      return `+${num(amount)} Gold`
    case 'revive':
      return `+${num(amount)} Life`
    case 'crownMult':
      return `${sign}${pct(amount)} Crowns`
    case 'luck':
      return `${sign}${pct(amount)} Luck`
    case 'lightning':
      return `${pct(amount)} Bolt`
    case 'startWaveFrac':
      return `${sign}${pct(amount)} Start`
    case 'enemyHpMult':
      return `${sign}${pct(amount)} Foe HP`
    case 'enemySpeedMult':
      return `${sign}${pct(amount)} Foe Spd`
    case 'enemyCountMult':
      return `${sign}${pct(amount)} Foes`
    case 'shamanWeightMult':
      return `${sign}${pct(amount)} Shaman`
    case 'batWeightMult':
      return `${sign}${pct(amount)} Bats`
    default:
      return `${sign}${num(amount)}`
  }
}

/** What the next level adds (or the total at max). */
export function nextGain(effect: Effect | undefined, level: number, maxed: boolean): string {
  if (!effect) return ''
  if (effect.curve?.type === 'exponential') return `x${effect.curve.ratio} Tap`
  const delta = maxed ? effectValue(effect, level) : effectValue(effect, level + 1) - effectValue(effect, level)
  return shortEffect(effect.kind, delta)
}
