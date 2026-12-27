import { describe, expect, it, vi, beforeEach } from 'vitest'
import juice from '../src/game/data/juice.json'

vi.mock('../src/modules/settings', () => ({
  readSettings: vi.fn(() => ({
    reducedMotion: false,
    screenshakeIntensity: 0.25,
    damageNumbers: true,
    masterVolume: 1,
    sfxVolume: 1,
    musicVolume: 1,
    displayScale: 'auto', resolution: '1280x720', fpsLimit: 60,
    fullscreen: false,
    showFps: false,
  })),
}))

import { readSettings } from '../src/modules/settings'
import { cloudDriftSpeed, prefersReducedMotion } from '../src/game/view/motion'
import { diceTumbleDurationMs } from '../src/game/view/diceMotion'

describe('motion reduced-motion gates', () => {
  beforeEach(() => {
    vi.mocked(readSettings).mockReturnValue({
      reducedMotion: false,
      screenshakeIntensity: 0.25,
      damageNumbers: true,
      masterVolume: 1,
      sfxVolume: 1,
      musicVolume: 1,
      displayScale: 'auto', resolution: '1280x720', fpsLimit: 60,
      fullscreen: false,
      showFps: false,
    })
  })

  it('exposes dice tumble tunables in juice.json', () => {
    expect(juice.dice.tumbleMs).toBeGreaterThan(0)
    expect(juice.dice.settleMs).toBeGreaterThan(0)
    expect(juice.dice.liftPx).toBeGreaterThan(0)
    expect(juice.menu.inMs).toBeGreaterThan(0)
    // Cup well must fit a 2×2 cluster of table dice (28px × 1.1).
    const diePx = 28 * 1.1
    expect(juice.dice.cupW).toBeGreaterThan(diePx * 2)
    expect(juice.dice.cupH).toBeGreaterThan(diePx * 2)
    expect(juice.dice.cupWellFromBottom).toBeGreaterThan(diePx)
    expect(juice.dice.insideScale).toBeGreaterThan(0.5)
  })

  it('drifts clouds and tumbles dice when reduced motion is off', () => {
    expect(prefersReducedMotion()).toBe(false)
    expect(cloudDriftSpeed()).toBeGreaterThan(0)
    // Gather → shake → pour → dump → hops → settle.
    expect(diceTumbleDurationMs()).toBeGreaterThan(juice.dice.tumbleMs * 0.5)
    expect(diceTumbleDurationMs()).toBe(
      juice.dice.gatherMs +
        juice.dice.shakeMs +
        juice.dice.pourMs +
        juice.dice.dumpMs +
        juice.dice.hopMs * juice.dice.hopCount +
        juice.dice.settleMs,
    )
  })

  it('freezes ambient and snaps dice when reduced motion is on', () => {
    vi.mocked(readSettings).mockReturnValue({
      reducedMotion: true,
      screenshakeIntensity: 0.25,
      damageNumbers: true,
      masterVolume: 1,
      sfxVolume: 1,
      musicVolume: 1,
      displayScale: 'auto', resolution: '1280x720', fpsLimit: 60,
      fullscreen: false,
      showFps: false,
    })
    expect(prefersReducedMotion()).toBe(true)
    expect(cloudDriftSpeed()).toBe(0)
    expect(diceTumbleDurationMs()).toBe(0)
  })
})
