import { DOCTRINE_UNLOCK_WAVE } from '../../../modules/buildIdentity'
import { waveBossId } from '../../../modules/waveScaling'
import type { RunSim } from '../../sim/sim'

export type AutoNextPauseReason = 'boss_gate' | 'doctrine_fork' | null

export type AutoNextDecision = {
  shouldPause: boolean
  reason: AutoNextPauseReason
  message: string | null
}

/**
 * Boss-gate Auto-Next policy (#22):
 * Automatically pauses Auto-Next before Boss Waves (W10, W20, W30, W40...) and before the
 * exclusive Wave 15 Build Doctrine fork so players never blindly walk into a boss or skip their build pivot.
 *
 * Doctrine fork ignores `acknowledgedWave` — Auto-Next stays paused until a doctrine is chosen
 * (boss gates remain one-shot after the player re-enables Auto-Next).
 */
export function evaluateAutoNextGate(
  sim: Pick<RunSim, 'wave' | 'doctrine'>,
  acknowledgedWave = 0,
): AutoNextDecision {
  const nextWave = sim.wave + 1
  if (nextWave >= DOCTRINE_UNLOCK_WAVE && sim.doctrine === null) {
    return {
      shouldPause: true,
      reason: 'doctrine_fork',
      message: `Auto-Next paused — pick a Build Doctrine before Wave ${nextWave}!`,
    }
  }
  if (acknowledgedWave >= nextWave) {
    return { shouldPause: false, reason: null, message: null }
  }
  const bossId = waveBossId(nextWave)
  if (bossId) {
    return {
      shouldPause: true,
      reason: 'boss_gate',
      message: `Auto-Next paused before Boss Wave ${nextWave}!`,
    }
  }
  return { shouldPause: false, reason: null, message: null }
}
