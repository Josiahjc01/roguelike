/**
 * How a wave gets meaner. Counts and multipliers live here so later phases
 * can retune the climb without touching combat code.
 *
 * Each wave adds a full step until wave 18. After that the step is half,
 * so a fresh tapper falls inside 5–7 minutes and each Keen Tap rank adds
 * about 3 to 4.5 minutes.
 */
export const WAVE_HP_GROWTH = 0.35
export const WAVE_DAMAGE_GROWTH = 0.08
const LATE_FROM_WAVE = 19
const LATE_FACTOR = 0.5

function steppedGrowth(wave: number, growth: number): number {
  const steps = Math.max(0, wave - 1)
  const lateSteps = Math.max(0, wave - (LATE_FROM_WAVE - 1))
  return 1 + (steps - lateSteps) * growth + lateSteps * growth * LATE_FACTOR
}

export function hpMultiplier(wave: number): number {
  return steppedGrowth(wave, WAVE_HP_GROWTH)
}

export function damageMultiplier(wave: number): number {
  return steppedGrowth(wave, WAVE_DAMAGE_GROWTH)
}

export function enemyCount(id: string, wave: number): number {
  if (id === 'goblin') return 4 + wave
  if (id === 'imp') return wave >= 2 ? 1 + Math.floor((wave - 1) / 2) : 0
  if (id === 'moonbat') return wave >= 3 ? Math.max(1, Math.floor(wave / 3)) : 0
  if (id === 'sulkcap') return wave >= 6 ? (wave >= 12 ? 2 : 1) : 0
  if (id === 'bogtyrant') return wave % 5 === 0 ? 1 : 0
  return 0
}
