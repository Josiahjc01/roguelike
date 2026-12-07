import { describe, expect, it, beforeEach } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { META_NODES, metaRequirementsMet } from '../src/game/data/meta'
import { Big } from '../src/game/num/Big'
import { MemoryBackend } from '../src/game/save/storage'
import { SaveGame } from '../src/game/save/save'
import { session } from '../src/game/session'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import type { WaveStat } from '../src/game/sim/csv'
import { COPY } from '../src/modules/copy'
import { inspectCrownNode, crownNodesByBranch, buyCrownNode, CROWN_BRANCH_LABEL } from '../src/modules/crownTree'
import { readCurrencies, canAffordGold, canAffordCrowns, CURRENCY_LABEL } from '../src/modules/currency'
import {
  DICE_BET_OPTIONS,
  DICE_COPY,
  canPlaceDiceBet,
  settleDiceBet,
  resolveRoll,
  payoutFor,
  maxAllowedBet,
  dicePayoutText,
  diceScreenModel,
} from '../src/modules/dice'
import { resetSave, readSettings, changeSettings, settingsControls } from '../src/modules/settings'
import { TAVERN_COPY, tavernActions, requestNextWave } from '../src/modules/tavern'
import { summarizeWaveClear, tapAccuracyPct, wastedTaps } from '../src/modules/waveClear'

describe('crown tree (Scepter / Bulwark / Treasury)', () => {
  it('exposes the three playable branches plus root and capstone', () => {
    expect(CROWN_BRANCH_LABEL.scepter).toBe(COPY.branch.scepter)
    expect(CROWN_BRANCH_LABEL.bulwark).toBe('Bulwark')
    expect(CROWN_BRANCH_LABEL.treasury).toBe('Treasury')
    expect(COPY.crownTree).toBe('Crown Tree')
    expect(CURRENCY_LABEL.crowns).toBe('Crowns')
    expect(CURRENCY_LABEL.gold).toBe('Gold')
    expect(crownNodesByBranch('scepter').length).toBeGreaterThan(0)
    expect(crownNodesByBranch('bulwark').length).toBeGreaterThan(0)
    expect(crownNodesByBranch('treasury').length).toBeGreaterThan(0)
    expect(META_NODES.some((n) => n.id === 'cr_kp_old_tower' && n.name === 'Old Watchtower')).toBe(true)
    expect(META_NODES.some((n) => n.id === 'cr_kp_veterans' && n.name === 'Veteran Archers')).toBe(true)
  })

  it('locks Old Watchtower until Veteran Archers 1 and reports still copy', () => {
    const ranks: Record<string, number> = { cr_royal_seal: 1, cr_kp_stone: 1 }
    const status = inspectCrownNode('cr_kp_old_tower', ranks, Big.from(100))
    expect(status.name).toBe('Old Watchtower')
    expect(status.levelLabel).toBe('0/5')
    expect(status.pipsFilled).toBe(0)
    expect(status.pipsTotal).toBe(5)
    expect(status.effectText).toContain('tower DPS')
    expect(status.locked).toBe(true)
    expect(status.requirementLine).toBe(COPY.crown.needs('Veteran Archers 1'))
    expect(status.hint).toBe(COPY.crown.buyParentFirst)
    expect(status.buttonLabel).toBe(COPY.locked)
    ranks.cr_kp_veterans = 1
    const open = inspectCrownNode('cr_kp_old_tower', ranks, Big.from(100))
    expect(open.open).toBe(true)
    expect(open.requirementLine).toBeNull()
    expect(open.cost?.gt(0)).toBe(true)
    expect(open.maxRank).toBe(5)
    expect(open.levelLabel).toBe('0/5')
  })

  it('enforces prereqs, levels, and crown costs on buy', async () => {
    const backend = new MemoryBackend()
    const save = new SaveGame(backend)
    await save.load()
    session.save = save
    session.bus = new EventBus<GameEventMap>()
    expect(buyCrownNode('cr_sc_might')).toBe(false)
    save.addCrowns(Big.from(50))
    expect(buyCrownNode('cr_royal_seal')).toBe(true)
    expect(buyCrownNode('cr_sc_might')).toBe(true)
    expect(save.rank('cr_sc_might')).toBe(1)
    const tower = META_NODES.find((n) => n.id === 'cr_kp_old_tower')!
    expect(metaRequirementsMet(tower, save.data.ranks)).toBe(false)
  })
})

describe('wave-clear stats', () => {
  it('computes accuracy, wasted taps, gate damage, gold, and defeated list', () => {
    const stat: WaveStat = {
      wave: 1,
      killTimeS: 12.5,
      goldEarned: Big.from(12),
      castleDamageTaken: Big.from(0),
      kills: 6,
      taps: 8,
      hits: 6,
      killsByType: { goblin: 6, bat: 0 },
      outcome: 'cleared',
      durationS: 12.5,
    }
    expect(tapAccuracyPct(8, 6)).toBe(75)
    expect(wastedTaps(8, 6)).toBe(2)
    const summary = summarizeWaveClear(stat)
    expect(summary.title).toBe('Wave 1 cleared')
    expect(summary.accuracyPct).toBe(75)
    expect(summary.wastedTaps).toBe(2)
    expect(summary.gateDamage.eq(0)).toBe(true)
    expect(summary.goldEarned.eq(12)).toBe(true)
    expect(summary.tiles).toHaveLength(4)
    expect(summary.tiles.map((t) => t.id)).toEqual(['tapAccuracy', 'wastedTaps', 'gateDamage', 'goldEarned'])
    expect(summary.tiles[0]).toMatchObject({ label: 'Tap accuracy', display: '75%' })
    expect(summary.tiles[1]).toMatchObject({ label: 'Wasted taps', display: '2' })
    expect(summary.tiles[2]).toMatchObject({ label: 'Gate damage', display: '0' })
    expect(summary.tiles[3]).toMatchObject({ label: 'Gold earned', display: '12' })
    expect(summary.defeated).toEqual([{ id: 'goblin', count: 6, countLabel: 'x6' }])
    expect(summary.defeatedHeading).toBe('DEFEATED')
    expect(summary.toTheShop).toBe('To the shop')
  })

  it('treats zero taps as perfect accuracy', () => {
    expect(summarizeWaveClear(undefined).accuracyPct).toBe(100)
    expect(tapAccuracyPct(0, 0)).toBe(100)
  })
})

describe('settings persistence', () => {
  beforeEach(async () => {
    const backend = new MemoryBackend()
    const save = new SaveGame(backend)
    await save.load()
    session.save = save
    session.bus = new EventBus<GameEventMap>()
    // bindSettings only once globally — call handlers via emit after manual bind
    const { bindSettings } = await import('../src/modules/settings')
    bindSettings(session.bus)
  })

  it('persists volumes, screenshake, toggles, scale, and fullscreen', async () => {
    changeSettings({
      masterVolume: 0.9,
      sfxVolume: 0.8,
      musicVolume: 0.5,
      screenshakeIntensity: 0.25,
      reducedMotion: false,
      damageNumbers: true,
      showFps: false,
      displayScale: 'auto',
      fullscreen: false,
    })
    await new Promise((r) => setTimeout(r, 200))
    const s = readSettings()
    expect(s.masterVolume).toBe(0.9)
    expect(s.sfxVolume).toBe(0.8)
    expect(s.musicVolume).toBe(0.5)
    expect(s.screenshakeIntensity).toBe(0.25)
    expect(s.reducedMotion).toBe(false)
    expect(s.damageNumbers).toBe(true)
    expect(s.showFps).toBe(false)
    expect(s.displayScale).toBe('auto')
    expect(s.resolution).toBe('1280x720')
    expect(s.fpsLimit).toBe(60)
    expect(s.fullscreen).toBe(false)

    const controls = settingsControls(s)
    expect(controls.map((c) => c.id)).toEqual([
      'masterVolume',
      'sfxVolume',
      'musicVolume',
      'screenshakeIntensity',
      'reducedMotion',
      'damageNumbers',
      'showFps',
      'fpsLimit',
      'resolution',
      'fullscreen',
      'resetSave',
    ])
    expect(controls.find((c) => c.id === 'resetSave')).toMatchObject({
      kind: 'action',
      label: 'Reset save',
      buttonLabel: 'Reset...',
    })

    changeSettings({ reducedMotion: true, showFps: true, displayScale: 2, screenshakeIntensity: 0.1 })
    await new Promise((r) => setTimeout(r, 200))
    const next = readSettings()
    expect(next.reducedMotion).toBe(true)
    expect(next.showFps).toBe(true)
    expect(next.displayScale).toBe(2)
    expect(next.screenshakeIntensity).toBe(0.1)
  })

  it('reset save wipes crowns and ranks', async () => {
    session.save!.addCrowns(Big.from(40))
    expect(session.save!.buyMeta('cr_royal_seal')).toBe(true)
    await resetSave()
    expect(session.save!.data.crowns.eq(0)).toBe(true)
    expect(session.save!.rank('cr_royal_seal')).toBe(0)
  })
})

describe('currency', () => {
  it('reads gold from the run and crowns from the save', async () => {
    const backend = new MemoryBackend()
    const save = new SaveGame(backend)
    await save.load()
    save.addCrowns(Big.from(140))
    session.save = save
    session.bus = new EventBus<GameEventMap>()
    session.sim = new RunSim({ bus: session.bus, rng: mulberry32(1) })
    session.sim.addGold(Big.from(18))
    const both = readCurrencies()
    expect(both.gold.eq(18)).toBe(true)
    expect(both.crowns.eq(140)).toBe(true)
    expect(canAffordGold(15)).toBe(true)
    expect(canAffordCrowns(200)).toBe(false)
  })
})

describe('dice bets + RNG + payouts', () => {
  it('offers Bet 10 and Bet 50 like the Gemini still', () => {
    expect(DICE_BET_OPTIONS).toEqual([10, 50])
    expect(DICE_COPY.betLabels()).toEqual(['Bet 10', 'Bet 50'])
    expect(DICE_COPY.rollDice).toBe('ROLL DICE')
    expect(DICE_COPY.backToTavern).toBe('Back to Tavern')
    expect(TAVERN_COPY.borrowGold).toBe('Borrow gold')
    expect(TAVERN_COPY.sendASpy).toBe('Send a spy')
    expect(TAVERN_COPY.gamble).toBe('Gamble')
    expect(COPY.feats).toBe('Feats')
    expect(COPY.gate).toBe('Gate')
  })

  it('caps wager by gold fraction and visit limit', () => {
    expect(maxAllowedBet(Big.from(100)).eq(25)).toBe(true)
    expect(canPlaceDiceBet(Big.from(100), 10, 0)).toBeNull()
    expect(canPlaceDiceBet(Big.from(100), 50, 0)).toBe('cap')
    expect(canPlaceDiceBet(Big.from(5), 10, 0)).toBe('broke')
    expect(canPlaceDiceBet(Big.from(100), 10, 3)).toBe('limit')
  })

  it('settles player-vs-house 2d6 with win / lose / push payouts', () => {
    expect(resolveRoll([6, 6], [1, 1])).toBe('win')
    expect(resolveRoll([1, 1], [6, 6])).toBe('lose')
    expect(resolveRoll([3, 4], [5, 2])).toBe('push')
    expect(payoutFor(Big.from(10), 'win').eq(20)).toBe(true)
    expect(payoutFor(Big.from(10), 'push').eq(10)).toBe(true)
    expect(payoutFor(Big.from(10), 'lose').eq(0)).toBe(true)

    const winRng = (() => {
      const seq = [0.99, 0.99, 0.0, 0.0] // 6,6 vs 1,1
      let i = 0
      return () => seq[i++] ?? 0
    })()
    const win = settleDiceBet(Big.from(10), winRng)
    expect(win.outcome).toBe('win')
    expect(win.roll.player).toEqual([6, 6])
    expect(win.roll.house).toEqual([1, 1])
    expect(win.payout.eq(20)).toBe(true)
    expect(win.net.eq(10)).toBe(true)
    expect(dicePayoutText(win)).toBe('You win 20 gold')
    const model = diceScreenModel(Big.from(100), 0, win)
    expect(model.betChips.map((c) => c.label)).toEqual(['Bet 10', 'Bet 50'])
    expect(model.rollLabel).toBe('ROLL DICE')
    expect(model.backLabel).toBe('Back to Tavern')
    expect(model.payoutText).toBe('You win 20 gold')
  })

  it('binds enter-gamble and applies bets through the bus', async () => {
    // Reset module bind flag by using a dedicated bus and invoking bindDice directly
    const { bindDice } = await import('../src/modules/dice')
    const bus = new EventBus<GameEventMap>()
    bindDice(bus)
    session.bus = bus
    session.sim = new RunSim({ bus, rng: mulberry32(42) })
    session.sim.phase = 'intermission'
    session.sim.highestCleared = 15
    session.sim.addGold(Big.from(200))
    session.sim.tavernGamblesThisVisit = 0

    let entered = false
    bus.on('onEnterGamble', () => {
      entered = true
    })
    bus.emit('onRequestEnterGamble', {})
    expect(entered).toBe(true)

    const results: Array<GameEventMap['onDiceResult']> = []
    bus.on('onDiceResult', (e) => results.push(e))
    const before = session.sim.gold
    bus.emit('onRequestDiceBet', { amount: 10 })
    expect(results).toHaveLength(1)
    expect(session.sim.tavernGamblesThisVisit).toBe(1)
    expect(session.sim.gold.eq(before.minus(10).plus(results[0].payout))).toBe(true)
  })
})

describe('tavern borrow / spy / gamble entry helpers', () => {
  it('loan and spy remain callable in intermission', async () => {
    const { bindTavern, scaledLoanPrincipal, tavernSpyCostForWave, requestEnterGamble } = await import('../src/modules/tavern')
    const { bindDice } = await import('../src/modules/dice')
    const bus = new EventBus<GameEventMap>()
    bindTavern(bus)
    bindDice(bus)
    session.bus = bus
    session.sim = new RunSim({ bus, rng: mulberry32(7) })
    session.sim.phase = 'intermission'
    session.sim.highestCleared = 15
    const principal = scaledLoanPrincipal(session.sim.wave)
    expect(principal.gt(0)).toBe(true)
    bus.emit('onRequestTavernLoan', {})
    expect(session.sim.tavernDebt.eq(principal)).toBe(true)

    session.sim.addGold(tavernSpyCostForWave(session.sim.wave).plus(50))
    bus.emit('onRequestTavernSpy', {})
    expect(session.sim.tavernSpyState).not.toBeNull()

    let gamble = false
    bus.on('onEnterGamble', () => {
      gamble = true
    })
    requestEnterGamble()
    expect(gamble).toBe(true)

    const actions = tavernActions(session.sim)
    expect(actions.map((a) => a.id)).toEqual(['bar', 'borrow', 'spy', 'gamble', 'nextWave', 'backToShop'])
    expect(actions.find((a) => a.id === 'nextWave')?.label).toBe('Next Wave')
    expect(TAVERN_COPY.nextWave).toBe('Next Wave')
    const waveBefore = session.sim.wave
    expect(requestNextWave()).toBe(true)
    expect(session.sim.wave).toBe(waveBefore + 1)
    expect(session.sim.phase).toBe('combat')
  })
})
