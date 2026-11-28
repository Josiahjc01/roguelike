import economyJson from '../game/data/json/economy.json'
import { evalPiecewiseGrowth, type GrowthSegment } from '../game/balance'
import { enemyById } from '../game/data/enemies'
import type { Big } from '../game/num/Big'

const HP_SEGMENTS = economyJson.waves.enemy_hp.segments as GrowthSegment[]
const DMG_SEGMENTS = economyJson.waves.enemy_damage.segments as GrowthSegment[]
const GOLD_SEGMENTS = economyJson.waves.kill_gold.segments as GrowthSegment[]
const WAVE_BONUS_SEGMENTS = economyJson.waves.wave_bonus_gold.segments as GrowthSegment[]
const BOSS_EVERY = economyJson.waves.boss_every

export function waveHp(baseHp: number, wave: number): Big {
  const ratio = baseHp / economyJson.waves.enemy_hp.base
  return evalPiecewiseGrowth(economyJson.waves.enemy_hp.base, HP_SEGMENTS, wave, BOSS_EVERY, economyJson.waves.enemy_hp.boss_step)
    .times(ratio)
    .max(1)
    .round()
}

export function waveDamage(baseDamage: number, wave: number): Big {
  const ratio = baseDamage / economyJson.waves.enemy_damage.base
  return evalPiecewiseGrowth(economyJson.waves.enemy_damage.base, DMG_SEGMENTS, wave)
    .times(ratio)
    .max(1)
    .round()
}

export function waveKillGold(baseGold: number, wave: number): Big {
  const ratio = baseGold / economyJson.waves.kill_gold.base
  return evalPiecewiseGrowth(economyJson.waves.kill_gold.base, GOLD_SEGMENTS, wave, BOSS_EVERY, economyJson.waves.kill_gold.boss_step)
    .times(ratio)
    .max(1)
    .round()
}

export function waveClearBonusGold(wave: number): Big {
  return evalPiecewiseGrowth(
    economyJson.waves.wave_bonus_gold.base,
    WAVE_BONUS_SEGMENTS,
    wave,
    BOSS_EVERY,
    economyJson.waves.wave_bonus_gold.boss_step,
  )
}

export function totalWaveEnemyCount(wave: number, countMult = 1): number {
  const cfg = economyJson.waves.enemy_count
  const raw = Math.min(cfg.max, Math.floor(cfg.base + cfg.per_wave * Math.max(0, wave - 1)))
  return Math.max(1, Math.round(raw * countMult))
}

export function waveSpawnWindowSec(wave: number): number {
  const cfg = economyJson.waves.spawn_window_s
  return Math.min(cfg.max, cfg.base + cfg.per_wave * Math.max(0, wave - 1))
}

export function waveBossId(wave: number): string | null {
  if (wave <= 0 || wave % BOSS_EVERY !== 0) return null
  const rot = economyJson.waves.boss_rotation
  const idx = Math.floor(wave / BOSS_EVERY - 1) % rot.length
  return rot[idx] ?? rot[0]
}

export function waveEliteCount(wave: number): number {
  const unlock = enemyById(economyJson.waves.elite_count.type).unlockWave
  if (wave < unlock) return 0
  return 1 + Math.floor((wave - unlock) / 15)
}
