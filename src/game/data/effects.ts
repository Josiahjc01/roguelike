export type EffectKind =
  | 'tapFlat'
  | 'tapPct'
  | 'critChance'
  | 'critMult'
  | 'goldPct'
  | 'goldFlat'
  | 'waveGoldPct'
  | 'waveGoldFlat'
  | 'bossTapFlat'
  | 'bossTapMult'
  | 'towerFlat'
  | 'towerMult'
  | 'multiTap'
  | 'splash'
  | 'pierce'
  | 'maxHp'
  | 'hpMult'
  | 'armor'
  | 'regen'
  | 'globalSlow'
  | 'zoneSlow'
  | 'moatDps'
  | 'lightning'
  | 'autoTap'
  | 'interest'
  | 'costReduction'
  | 'bombResist'
  | 'flyingMult'
  | 'comboMax'
  | 'hornDuration'
  | 'hornCooldown'
  | 'hornPower'
  | 'startGold'
  | 'startWaveFrac'
  | 'startGems'
  | 'gemBonus'
  | 'revive'
  | 'crownMult'
  | 'luck'
  | 'enemyHpMult'
  | 'enemySpeedMult'
  | 'enemyCountMult'
  | 'shamanWeightMult'
  | 'batWeightMult'
  | 'onKillGoldPulse'
  | 'critSlowAura'
  | 'hornEchoDmg'
  | 'executeShatter'
  | 'bossPhaseShatter'
  | 'towerHornVolley'
  | 'nestBurnAura'

/** Per-level curve from the JSON. Linear when absent (amount x level). */
export type EffectCurve =
  | { type: 'diminishing'; base: number; cap: number }
  | { type: 'exponential'; ratio: number }

export type Effect = { kind: EffectKind; amount: number; curve?: EffectCurve }

/** Total contribution of an effect at level n (linear unless the JSON names a curve). */
export function effectValue(effect: Effect, n: number): number {
  if (n <= 0) return 0
  const curve = effect.curve
  if (!curve) return effect.amount * n
  if (curve.type === 'diminishing') {
    // Each level closes base/cap of the remaining gap to the cap.
    const step = Math.max(0, Math.min(1, curve.base / Math.max(1e-9, curve.cap)))
    return curve.cap * (1 - Math.pow(1 - step, n))
  }
  // exponential: x ratio per level, expressed as an additive bonus (ratio^n - 1).
  return Math.pow(curve.ratio, n) - 1
}

type RawPerLevel = { type?: string; params?: { step?: number; cap?: number; ratio?: number } }

/** JSON effect -> Effect, honouring linear / diminishing / exponential per_level curves. */
export function mapRawEffect(raw: { stat: string; op: string; base?: number; per_level?: RawPerLevel }): Effect | null {
  const params = raw.per_level?.params ?? {}
  const type = raw.per_level?.type ?? 'linear'
  const base = raw.base ?? 0
  if (type === 'diminishing' && typeof params.cap === 'number') {
    const mapped = mapJsonEffect(raw.stat, raw.op, base)
    return mapped ? { ...mapped, curve: { type: 'diminishing', base, cap: params.cap } } : null
  }
  if (type === 'exponential' && typeof params.ratio === 'number') {
    const mapped = mapJsonEffect(raw.stat, raw.op, base)
    return mapped ? { ...mapped, curve: { type: 'exponential', ratio: params.ratio } } : null
  }
  return mapJsonEffect(raw.stat, raw.op, params.step ?? base)
}

const TAP_KINDS = new Set<EffectKind>([
  'tapFlat',
  'tapPct',
  'critChance',
  'critMult',
  'multiTap',
  'splash',
  'pierce',
  'bossTapFlat',
  'bossTapMult',
  'comboMax',
  'hornDuration',
  'hornCooldown',
  'hornPower',
  'hornEchoDmg',
  'executeShatter',
  'bossPhaseShatter',
  'nestBurnAura',
])

const SUPPORT_KINDS = new Set<EffectKind>([
  'goldPct',
  'goldFlat',
  'waveGoldPct',
  'waveGoldFlat',
  'maxHp',
  'hpMult',
  'armor',
  'regen',
  'globalSlow',
  'zoneSlow',
  'moatDps',
  'lightning',
  'towerFlat',
  'towerMult',
  'autoTap',
  'interest',
  'costReduction',
  'bombResist',
  'flyingMult',
  'startGold',
  'startWaveFrac',
  'startGems',
  'gemBonus',
  'revive',
  'crownMult',
  'luck',
  'enemyHpMult',
  'enemySpeedMult',
  'enemyCountMult',
  'shamanWeightMult',
  'batWeightMult',
  'onKillGoldPulse',
  'critSlowAura',
  'towerHornVolley',
])

export function isTapEffect(kind: EffectKind): boolean {
  return TAP_KINDS.has(kind)
}

export function isAllowedEffect(kind: EffectKind): boolean {
  return TAP_KINDS.has(kind) || SUPPORT_KINDS.has(kind)
}

const STAT_TO_KIND: Record<string, { add?: EffectKind; mult?: EffectKind }> = {
  tap_damage: { add: 'tapFlat', mult: 'tapPct' },
  tap_damage_mult: { add: 'tapPct', mult: 'tapPct' },
  crit_chance: { add: 'critChance' },
  crit_mult: { add: 'critMult' },
  multi_tap_chance: { add: 'multiTap' },
  splash_pct: { add: 'splash' },
  armor_pierce: { add: 'pierce' },
  boss_damage_flat: { add: 'bossTapFlat' },
  boss_damage_mult: { add: 'bossTapMult', mult: 'bossTapMult' },
  combo_bonus_max: { add: 'comboMax' },
  horn_duration: { add: 'hornDuration' },
  horn_cooldown: { add: 'hornCooldown' },
  horn_power: { add: 'hornPower', mult: 'hornPower' },
  castle_hp: { add: 'maxHp', mult: 'hpMult' },
  castle_hp_mult: { add: 'hpMult', mult: 'hpMult' },
  castle_armor_pct: { add: 'armor' },
  repair_pct: { add: 'regen' },
  moat_slow: { add: 'globalSlow' },
  moat_dps: { add: 'moatDps' },
  tower_dps: { add: 'towerFlat', mult: 'towerMult' },
  tower_dps_mult: { add: 'towerMult', mult: 'towerMult' },
  flying_damage_mult: { add: 'flyingMult', mult: 'flyingMult' },
  gold_mult: { add: 'goldPct', mult: 'goldPct' },
  gold_per_kill: { add: 'goldFlat' },
  wave_bonus_mult: { add: 'waveGoldPct', mult: 'waveGoldPct' },
  wave_bonus_add: { add: 'waveGoldFlat' },
  interest_rate: { add: 'interest' },
  cost_reduction: { add: 'costReduction' },
  bomb_damage_reduction: { add: 'bombResist' },
  auto_tap_rate: { add: 'autoTap' },
  start_gold: { add: 'startGold' },
  start_wave_frac: { add: 'startWaveFrac' },
  start_gems: { add: 'startGems' },
  gem_bonus: { add: 'gemBonus' },
  revive_count: { add: 'revive' },
  crown_mult: { add: 'crownMult', mult: 'crownMult' },
  luck: { add: 'luck' },
  enemy_hp_mult: { add: 'enemyHpMult', mult: 'enemyHpMult' },
  enemy_speed_mult: { add: 'enemySpeedMult', mult: 'enemySpeedMult' },
  enemy_count_mult: { add: 'enemyCountMult', mult: 'enemyCountMult' },
  shaman_weight_mult: { add: 'shamanWeightMult', mult: 'shamanWeightMult' },
  bat_weight_mult: { add: 'batWeightMult', mult: 'batWeightMult' },
  on_kill_gold_pulse: { add: 'onKillGoldPulse' },
  crit_slow_aura: { add: 'critSlowAura' },
  horn_echo_dmg: { add: 'hornEchoDmg' },
  execute_shatter: { add: 'executeShatter' },
  boss_phase_shatter: { add: 'bossPhaseShatter' },
  tower_horn_volley: { add: 'towerHornVolley' },
  nest_burn_aura: { add: 'nestBurnAura' },
}

export function mapJsonEffect(stat: string, op: string, perLevel: number): Effect | null {
  const entry = STAT_TO_KIND[stat]
  if (!entry) return null
  if (op === 'mult') {
    const kind = entry.mult ?? entry.add
    if (!kind) return null
    return { kind, amount: perLevel }
  }
  const kind = entry.add ?? entry.mult
  if (!kind) return null
  return { kind, amount: perLevel }
}

export function effectLine(kind: EffectKind, amount: number): string {
  const n = Math.round(amount * 100) / 100
  const pct = `${Math.round(amount * 100)}%`
  switch (kind) {
    case 'tapFlat':
      return `+${n} tap damage`
    case 'tapPct':
      return `+${pct} tap damage`
    case 'critChance':
      return `+${pct} crit chance`
    case 'critMult':
      return `+${n} crit power`
    case 'goldPct':
      return `+${pct} gold`
    case 'goldFlat':
      return `+${n} gold/kill`
    case 'waveGoldPct':
      return `+${pct} wave bonus`
    case 'waveGoldFlat':
      return `+${n} wave gold`
    case 'bossTapFlat':
      return `+${n} boss damage`
    case 'bossTapMult':
      return `+${pct} boss damage`
    case 'towerFlat':
      return `+${n} tower DPS`
    case 'towerMult':
      return `+${pct} tower DPS`
    case 'multiTap':
      return `+${pct} multi-tap`
    case 'splash':
      return `+${pct} splash`
    case 'pierce':
      return `+${pct} armor pierce`
    case 'maxHp':
      return `+${n} gate HP`
    case 'hpMult':
      return `+${pct} gate HP`
    case 'armor':
      return `+${pct} armor`
    case 'regen':
      return `+${pct} repair/s`
    case 'globalSlow':
      return `+${pct} slow`
    case 'zoneSlow':
      return `+${pct} briar slow`
    case 'moatDps':
      return `+${n} moat DPS`
    case 'lightning':
      return `bolt ${pct} of a tap`
    case 'autoTap':
      return `+${n} auto-tap/s`
    case 'interest':
      return `+${pct} wave interest`
    case 'costReduction':
      return `-${pct} upgrade cost`
    case 'bombResist':
      return `-${pct} bomb damage`
    case 'flyingMult':
      return `+${pct} vs fliers`
    case 'comboMax':
      return `+${pct} max combo`
    case 'hornDuration':
      return `+${n}s War Horn`
    case 'hornCooldown':
      return `-${n}s Horn CD`
    case 'hornPower':
      return `+${pct} Horn power`
    case 'startGold':
      return `+${n} starting gold`
    case 'startWaveFrac':
      return `+${pct} start wave`
    case 'startGems':
      return `+${n} starting gems`
    case 'gemBonus':
      return `+${n} bonus gems`
    case 'revive':
      return `+${n} revive`
    case 'crownMult':
      return `+${pct} crowns`
    case 'luck':
      return `+${pct} relic luck`
    case 'enemyHpMult':
      return `${pct} enemy HP`
    case 'enemySpeedMult':
      return `${pct} enemy speed`
    case 'enemyCountMult':
      return `${pct} enemy count`
    case 'shamanWeightMult':
      return `${pct} shaman rate`
    case 'batWeightMult':
      return `${pct} bat rate`
    case 'onKillGoldPulse':
      return `25% on-kill +${pct} gold pulse`
    case 'critSlowAura':
      return `crits chill nearby ${pct} (2.2s)`
    case 'hornEchoDmg':
      return `Horn echo ${n}x tap shockwave`
    case 'executeShatter':
      return `+${pct} dmg vs <25% HP foes`
    case 'bossPhaseShatter':
      return `${n}x tap burst on boss phase break`
    case 'towerHornVolley':
      return `+${n} tower volley on War Horn`
    case 'nestBurnAura':
      return `+${pct} dmg vs summoners`
    default: {
      const neverKind: never = kind
      return neverKind
    }
  }
}
