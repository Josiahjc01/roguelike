import { activeLegacyBonuses } from './legacyPrestige'
import tavernJson from '../game/data/json/tavern.data.json'
import { Big } from '../game/num/Big'
import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'
import { COPY } from './copy'
import { gambleUnlocked, loansUnlocked, spyUnlocked } from './featureUnlocks'
import { waveClearBonusGold } from './waveScaling'

export const TAVERN_DATA = tavernJson

const DEFAULT_LOAN_TIER = tavernJson.loan.tiers[0]
export const TAVERN_LOAN = Big.from(DEFAULT_LOAN_TIER.principal)
export const TAVERN_LOAN_INTEREST = DEFAULT_LOAN_TIER.interestPerWave // 0.07 (7-9% by tier)
export const TAVERN_DEFAULT_WAVES = DEFAULT_LOAN_TIER.graceWaves
export const TAVERN_AUTO_REPAY_FRACTION = tavernJson.loan.autoRepayFractionOfGold
export const TAVERN_LOAN_CAP_MULT = tavernJson.loan.interestCapMultiplier ?? 2.5
export const TAVERN_GARNISH_FRACTION = tavernJson.loan.garnishFractionOfGold ?? 0.5

export const TAVERN_SPY_COST = Big.from(tavernJson.spy.cost)
export const TAVERN_SPY_SUCCESS_CHANCE = tavernJson.spy.successChance

export type TavernSpyState = {
  tapPct: number
  critChance: number
  succeeded: boolean
}

export function scaledLoanPrincipal(wave: number, tierIndex = 0): Big {
  const tier = tavernJson.loan.tiers[tierIndex] ?? DEFAULT_LOAN_TIER
  if (!tavernJson.loan.principalScalesWithWaveGold) return Big.from(tier.principal)
  const scale = waveClearBonusGold(Math.max(1, wave)).div(6).max(1)
  return Big.from(tier.principal).times(scale).round()
}

export function tavernSpyCostForWave(wave: number): Big {
  const minCost = Big.from(tavernJson.spy.minCost ?? tavernJson.spy.cost)
  const scaled = waveClearBonusGold(Math.max(1, wave)).times(tavernJson.spy.costWavesOfIncome ?? 0.1).round()
  return scaled.gt(minCost) ? scaled : minCost
}

/** Never allows negative gold: repays min(gold, debt). */
export function repayAmount(gold: Big, debt: Big): Big {
  if (gold.lte(0) || debt.lte(0)) return Big.zero
  return gold.min(debt)
}

/** unpaidAtRunEnd: crowns * (1 - min(0.5, owed / max(1, goldEarnedThisRun))) */
export function applyUnpaidLoanCrownCut(crowns: Big, owed: Big, goldEarnedThisRun: Big): Big {
  if (owed.lte(0) || crowns.lte(0)) return crowns
  const denom = goldEarnedThisRun.gt(1) ? goldEarnedThisRun : Big.from(1)
  const ratio = Math.min(0.5, owed.div(denom).toNumber())
  return crowns.times(1 - ratio).floor().max(0)
}

/** Tavern action labels (still 05 + Next Wave). */
export const TAVERN_COPY = {
  bar: COPY.tavern.bar,
  borrowGold: COPY.tavern.borrowGold,
  settleTheTab: COPY.tavern.settleTheTab,
  sendASpy: COPY.tavern.sendASpy,
  gamble: COPY.tavern.gamble,
  nextWave: COPY.tavern.nextWave,
  backToShop: COPY.tavern.backToShop,
} as const

export type TavernActionId = 'bar' | 'borrow' | 'spy' | 'gamble' | 'nextWave' | 'backToShop'

/** Still 05 bottom row bind model (Code draws icons/chrome). */
export type TavernAction = {
  id: TavernActionId
  label: string
  /** Bus emit or sim call Code should wire. */
  bind: 'tab' | 'onRequestTavernLoan' | 'onRequestTavernSpy' | 'onRequestEnterGamble' | 'beginNextWave' | 'closeTavern'
  enabled: boolean
  detail?: string
}

export function tavernActions(sim: {
  wave: number
  gold: Big
  tavernDebt: Big
  tavernSpyState: TavernSpyState | null
  phase: string
  highestCleared: number
} | null): TavernAction[] {
  const intermission = sim?.phase === 'intermission'
  const cleared = sim?.highestCleared ?? 0
  const hasDebt = Boolean(sim && sim.tavernDebt.gt(0))
  const spySent = Boolean(sim?.tavernSpyState)
  const spyCost = sim ? tavernSpyCostForWave(sim.wave) : TAVERN_SPY_COST
  const principal = sim ? scaledLoanPrincipal(sim.wave) : TAVERN_LOAN
  const loansOpen = loansUnlocked(cleared)
  const spyOpen = spyUnlocked(cleared)
  const gambleOpen = gambleUnlocked(cleared)
  return [
    { id: 'bar', label: TAVERN_COPY.bar, bind: 'tab', enabled: true },
    {
      id: 'borrow',
      label: loansOpen ? TAVERN_COPY.borrowGold : `Loans W10`,
      bind: 'onRequestTavernLoan',
      enabled: Boolean(intermission && loansOpen && !hasDebt),
      detail: loansOpen ? `+${principal.format()}` : 'Locked',
    },
    {
      id: 'spy',
      label: spyOpen ? TAVERN_COPY.sendASpy : 'Spy W13',
      bind: 'onRequestTavernSpy',
      enabled: Boolean(intermission && spyOpen && !spySent && sim && sim.gold.gte(spyCost)),
      detail: !spyOpen ? 'Locked' : spySent ? 'Sent' : spyCost.format(),
    },
    {
      id: 'gamble',
      label: gambleOpen ? TAVERN_COPY.gamble : 'Gamble W15',
      bind: 'onRequestEnterGamble',
      enabled: Boolean(intermission && gambleOpen),
      detail: gambleOpen ? undefined : 'Locked',
    },
    { id: 'nextWave', label: TAVERN_COPY.nextWave, bind: 'beginNextWave', enabled: Boolean(intermission) },
    { id: 'backToShop', label: TAVERN_COPY.backToShop, bind: 'closeTavern', enabled: true },
  ]
}

/** Still 05: open the dice table from the tavern. Code listens for onEnterGamble. */
export function requestEnterGamble(): void {
  session.bus.emit('onRequestEnterGamble', {})
}

export function requestLeaveGamble(): void {
  session.bus.emit('onRequestLeaveGamble', {})
}

export function requestDiceBet(amount: number): void {
  session.bus.emit('onRequestDiceBet', { amount })
}

/** Still 05 Next Wave — starts the next combat wave from intermission. */
export function requestNextWave(): boolean {
  const sim = session.sim
  if (!sim || sim.phase !== 'intermission') return false
  sim.beginNextWave()
  return true
}

export function bindTavern(bus: EventBus<GameEventMap>): void {
  bus.on('onRequestTavernLoan', (payload) => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission') return
    if (!loansUnlocked(sim.highestCleared)) return
    if (sim.tavernDebt.gt(0)) return
    const tierIndex = Math.max(0, Math.min(tavernJson.loan.tiers.length - 1, payload?.tierIndex ?? 0))
    const tier = tavernJson.loan.tiers[tierIndex] ?? DEFAULT_LOAN_TIER
    const principal = scaledLoanPrincipal(sim.wave, tierIndex)
    sim.addGold(principal)
    sim.tavernLoanPrincipal = principal
    sim.tavernLoanCap = principal.times(TAVERN_LOAN_CAP_MULT).round()
    sim.tavernDebt = principal
    sim.tavernLoanInterest = tier.interestPerWave
    sim.tavernLoanGraceWaves = tier.graceWaves
    sim.tavernLoanWavesOverdue = 0
    sim.tavernLoanDefaulted = false
    bus.emit('onTavernLoan', { gold: principal, debt: sim.tavernDebt })
  })

  bus.on('onRequestTavernRepay', () => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission' || sim.tavernDebt.lte(0)) return
    const pay = repayAmount(sim.gold, sim.tavernDebt)
    if (pay.lte(0) || !sim.spendGold(pay)) return
    sim.tavernDebt = sim.tavernDebt.minus(pay)
    if (sim.tavernDebt.lte(0)) {
      sim.tavernDebt = Big.zero
      sim.tavernLoanPrincipal = Big.zero
      sim.tavernLoanCap = Big.zero
      sim.tavernLoanWavesOverdue = 0
      sim.tavernLoanDefaulted = false
    }
    bus.emit('onTavernLoan', { gold: pay.times(-1), debt: sim.tavernDebt })
  })

  bus.on('onRequestTavernSpy', () => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission' || sim.tavernSpyState !== null) return
    if (!spyUnlocked(sim.highestCleared)) return
    const cost = tavernSpyCostForWave(sim.wave)
    if (!sim.spendGold(cost)) return
    const spyChance = Math.min(0.95, TAVERN_SPY_SUCCESS_CHANCE + activeLegacyBonuses().spySuccessFlat)
    const succeeded = sim.nextRandom() < spyChance
    const spy: TavernSpyState = succeeded
      ? {
          tapPct: tavernJson.spy.successAttackBonus,
          critChance: tavernJson.spy.successCritBonus,
          succeeded: true,
        }
      : {
          tapPct: tavernJson.spy.failAttackPenalty,
          critChance: tavernJson.spy.failCritPenalty,
          succeeded: false,
        }
    sim.tavernSpyState = spy
    sim.recomputePublic()
    bus.emit('onTavernSpy', {
      succeeded,
      tapPct: spy.tapPct,
      critChance: spy.critChance,
    })
  })
}
