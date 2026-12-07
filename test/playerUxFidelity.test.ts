import { describe, expect, it } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import { Big } from '../src/game/num/Big'
import { FEATURE_UNLOCK, hornUnlocked, loansUnlocked, spyUnlocked, gambleUnlocked, unlockSplashesFor } from '../src/modules/featureUnlocks'
import { bindResearch, RESEARCH, researchStudyWaves, tickPendingResearch } from '../src/modules/researchLab'
import { computeDisplayScale } from '../src/game/view/scale'
import { session } from '../src/game/session'

describe('player UX fidelity gates', () => {
  it('locks loans/spy/gamble/horn behind playtest waves', () => {
    expect(loansUnlocked(9)).toBe(false)
    expect(loansUnlocked(FEATURE_UNLOCK.loansWave)).toBe(true)
    expect(spyUnlocked(12)).toBe(false)
    expect(spyUnlocked(FEATURE_UNLOCK.spyWave)).toBe(true)
    expect(gambleUnlocked(14)).toBe(false)
    expect(gambleUnlocked(FEATURE_UNLOCK.gambleWave)).toBe(true)
    expect(hornUnlocked(0)).toBe(false)
    expect(hornUnlocked(1)).toBe(true)
    const splashes = unlockSplashesFor(15, 1, new Set())
    expect(splashes.map((s) => s.id).sort()).toEqual(['gamble', 'horn', 'loans', 'spy'])
  })

  it('researches over waves before applying the rank', () => {
    const bus = new EventBus<GameEventMap>()
    bindResearch(bus)
    const run = new RunSim({ bus, rng: mulberry32(3), seed: 3 })
    session.bus = bus
    session.sim = run
    run.phase = 'intermission'
    run.gold = Big.from(10_000)
    const def = RESEARCH[0]!
    expect(researchStudyWaves(def)).toBeGreaterThanOrEqual(1)
    bus.emit('onRequestResearch', { id: def.id })
    expect(run.pendingResearch?.id).toBe(def.id)
    expect(run.researchRanks[def.id] ?? 0).toBe(0)
    const waves = run.pendingResearch!.wavesLeft
    for (let i = 0; i < waves; i++) tickPendingResearch(run)
    expect(run.researchRanks[def.id] ?? 0).toBe(1)
    expect(run.pendingResearch).toBeNull()
  })

  it('keeps display scale crisp with css size fields', () => {
    const s = computeDisplayScale(2560, 1440, 'auto', '2560x1440')
    expect(s.integer).toBe(true)
    expect(s.scale).toBe(4)
    expect(s.cssW).toBe(2560)
    expect(s.cssH).toBe(1440)
  })
})
