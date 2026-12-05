import type Phaser from 'phaser'
import { sanitizeAscensionMods } from '../../modules/ascension'
import { effectiveSoftLandWave } from '../../modules/legacyPrestige'
import { audio } from '../audio/sfx'
import { session } from '../session'
import { mulberry32 } from '../sim/rng'
import { RunSim } from '../sim/sim'

/** Start a fresh run (drops any saved active run) and switch to the game scene. */
export function startNewRun(scene: Phaser.Scene, data?: object): void {
  const save = session.save
  if (!save) return
  if (save.data.activeRun) save.saveActiveRun(null)
  session.runToken += 1
  session.autoTapRate = 0
  session.devOpen = false
  const presetSeed = (session as unknown as { nextSeed?: number }).nextSeed
  const seed = presetSeed ?? ((Date.now() ^ (session.runToken * 997)) >>> 0)
  audio.setRng(seed)
  const streakGems = save.consumePendingStreakGems()
  const sim = new RunSim({
    bus: session.bus,
    metaRanks: save.data.ranks,
    rng: mulberry32(seed),
    seed,
    bestWave: save.data.bestWave,
    softLandWave: effectiveSoftLandWave(),
    ascensionMods: sanitizeAscensionMods(save.data.ascensionMods),
  })
  if (streakGems > 0) sim.gems += streakGems
  session.sim = sim
  scene.scene.start('game', data)
}

/** Resume the in-memory run if one is alive, else the saved snapshot. */
export function resumeRun(scene: Phaser.Scene, data?: object): boolean {
  const save = session.save
  if (session.sim && session.sim.phase !== 'ended') {
    scene.scene.start('game', data)
    return true
  }
  const snap = save?.data.activeRun
  if (!save || !snap) return false
  session.runToken += 1
  session.autoTapRate = save.data.devAutoTapRate ?? 0
  session.devOpen = false
  const seed = snap.seed || 1
  audio.setRng(seed)
  session.sim = RunSim.fromSnapshot(snap, { bus: session.bus, metaRanks: save.data.ranks, rng: mulberry32(seed), seed })
  scene.scene.start('game', data)
  return true
}

export function hasResumableRun(): boolean {
  return Boolean((session.sim && session.sim.phase !== 'ended') || session.save?.data.activeRun)
}
