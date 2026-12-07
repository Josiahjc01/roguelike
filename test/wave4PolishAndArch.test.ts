import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Big } from '../src/game/num/Big'
import { derive } from '../src/game/sim/derive'
import { evaluateAutoNextGate } from '../src/game/view/game/autoNextPolicy'
import { safeBigRatio } from '../src/game/view/game/combatBars'
import { formatDamageSplit, visibleKeepArcherCount } from '../src/game/view/game/hudFormat'
import { resolveOverlayOnEscape, sanitizeOverlayForPhase } from '../src/game/view/game/overlayNav'
import { setChaseSummaries } from '../src/game/data/relics'
import { activeHubSynergies } from '../src/modules/hubSynergies'

describe('Wave 4 architecture, Boss-gate Auto-Next, Hub Synergies, Set-Chase HQ & Steam docs', () => {
  it('#16 extracts pure combatBars, hudFormat, and overlayNav modules with behavior parity', () => {
    expect(safeBigRatio(Big.from('5e300'), Big.from('1e301'))).toBeCloseTo(0.5, 4)
    expect(safeBigRatio(Big.zero, Big.zero)).toBe(0)

    const split = formatDamageSplit({ tap: 50, crit: 30, tower: 20 })
    expect(split.label).toBe('T50 C30 W20')
    expect(visibleKeepArcherCount(0, 0)).toBe(0)
    expect(visibleKeepArcherCount(10, 0)).toBe(1)
    expect(visibleKeepArcherCount(25, 0)).toBe(2)
    expect(visibleKeepArcherCount(100, 0)).toBe(3)

    expect(resolveOverlayOnEscape('none', 'combat').next).toBe('pause')
    expect(resolveOverlayOnEscape('dice', 'intermission').leaveGamble).toBe(true)
    expect(resolveOverlayOnEscape('settings', 'combat').next).toBe('pause')
    expect(resolveOverlayOnEscape('settings', 'intermission').next).toBe('none')
    expect(sanitizeOverlayForPhase('chamber', 'combat')).toBe('none')
    expect(sanitizeOverlayForPhase('chamber', 'intermission')).toBe('chamber')
  })

  it('#22 pauses Auto-Next before Boss Waves and Wave 15 Doctrine fork unless acknowledged', () => {
    const preBoss = evaluateAutoNextGate({ wave: 9, doctrine: null }, 0)
    expect(preBoss.shouldPause).toBe(true)
    expect(preBoss.reason).toBe('boss_gate')
    expect(preBoss.message).toMatch(/Boss Wave 10/i)

    // Once player acknowledges W10, Auto-Next can proceed
    expect(evaluateAutoNextGate({ wave: 9, doctrine: null }, 10).shouldPause).toBe(false)

    // Before W15 Doctrine fork with no doctrine picked
    const preDoc = evaluateAutoNextGate({ wave: 14, doctrine: null }, 0)
    expect(preDoc.shouldPause).toBe(true)
    expect(preDoc.reason).toBe('doctrine_fork')

    // Doctrine fork ignores acknowledgment — Auto-Next stays gated until a pick
    const stillDoc = evaluateAutoNextGate({ wave: 14, doctrine: null }, 15)
    expect(stillDoc.shouldPause).toBe(true)
    expect(stillDoc.reason).toBe('doctrine_fork')

    // Normal wave with doctrine chosen does not pause
    expect(evaluateAutoNextGate({ wave: 15, doctrine: 'crit_chorus' }, 0).shouldPause).toBe(false)
  })

  it('#24 activates Lab <-> Tavern <-> Env cross-hub synergies and applies them in derive()', () => {
    const syns = activeHubSynergies({
      researchRanks: { res_a: 2, res_b: 1 },
      envRanks: { env_twilight: 1 },
      tavernSpy: { succeeded: true, tapPct: 0.1, critChance: 0.05 },
      tavernHasLoan: true,
    })
    const ids = syns.map((s) => s.id)
    expect(ids).toContain('alchemists_brew')
    expect(ids).toContain('field_botanist')
    expect(ids).toContain('tavern_weather_watch')
    expect(ids).toContain('grand_keep_council')

    const base = derive({}, {})
    const withHubs = derive({}, {}, undefined, [], {
      researchRanks: { res_a: 2, res_b: 1 },
      envRanks: { env_twilight: 1 },
      tavernSpy: { succeeded: true, tapPct: 0.1, critChance: 0.05 },
      tavernHasLoan: true,
    })
    expect(withHubs.bossTapMult).toBeGreaterThan(base.bossTapMult)
    expect(withHubs.luck).toBeGreaterThan(base.luck)
  })

  it('#25 computes live Relic Chamber Set-Chase HQ progress and missing piece unlock waves', () => {
    const summaries = setChaseSummaries([{ id: 'brassMouthpiece', stacks: 1 }])
    const chorus = summaries.find((s) => s.id === 'set_war_chorus')!
    expect(chorus).toBeDefined()
    expect(chorus.have).toBe(1)
    expect(chorus.total).toBeGreaterThanOrEqual(5)
    expect(chorus.complete).toBe(false)
    expect(chorus.nextMissingName).toBeTruthy()
    expect(chorus.nextMissingMinWave).toBeGreaterThanOrEqual(10)
  })

  it('#23 ships Steam readiness documentation covering Steamworks, Cloud Saves, Achievements, Capsules & Deck', () => {
    expect(existsSync('docs/STEAM_READINESS.md')).toBe(true)
    const doc = readFileSync('docs/STEAM_READINESS.md', 'utf8')
    expect(doc).toMatch(/steamworks\.js/i)
    expect(doc).toMatch(/Steam Cloud/i)
    expect(doc).toMatch(/Achievements/i)
    expect(doc).toMatch(/Steam Deck/i)
  })
})
