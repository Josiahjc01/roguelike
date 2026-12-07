import tavernJson from '../game/data/json/tavern.data.json'
import { Big } from '../game/num/Big'
import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'
import { COPY } from './copy'
import { gambleUnlocked } from './featureUnlocks'

const GAMBLE = tavernJson.gamble

/** Still 06: Bet 10 / Bet 50. */
export const DICE_BET_OPTIONS: readonly number[] = Object.freeze(
  (GAMBLE.betOptions ?? [GAMBLE.minWager, 50]).map((n) => Math.max(1, Math.floor(n))),
)

/** Player-facing dice chrome (ui-cohesion / still 06). */
export const DICE_COPY = {
  rollDice: COPY.dice.rollDice,
  backToTavern: COPY.dice.backToTavern,
  gamble: COPY.tavern.gamble,
  betLabel: (amount: number) => COPY.dice.bet(amount),
  betLabels: () => DICE_BET_OPTIONS.map((n) => COPY.dice.bet(n)),
} as const

export const DICE_WIN_MULTIPLIER = GAMBLE.winMultiplier
export const DICE_MAX_PER_VISIT = GAMBLE.maxGamblesPerShopVisit
export const DICE_MAX_WAGER_FRACTION = GAMBLE.maxWagerFractionOfGold
export const DICE_SIDES = GAMBLE.sides ?? 6
export const DICE_COUNT = GAMBLE.dice ?? 2

export type DiceFaces = number[]

export type DiceRoll = {
  player: DiceFaces
  house: DiceFaces
  playerSum: number
  houseSum: number
}

export type DiceOutcome = 'win' | 'lose' | 'push'

export type DiceResult = {
  bet: Big
  roll: DiceRoll
  outcome: DiceOutcome
  /** Gold credited after the stake was taken (0 lose, bet push, bet * mult win). */
  payout: Big
  /** Net change vs pre-bet gold (negative on lose). */
  net: Big
}

export type DiceDenyReason = 'no_run' | 'wrong_phase' | 'limit' | 'broke' | 'bad_bet' | 'cap'

export function maxAllowedBet(gold: Big): Big {
  if (gold.lte(0)) return Big.zero
  const fracCap = gold.times(DICE_MAX_WAGER_FRACTION).floor()
  return gold.min(fracCap.gt(0) ? fracCap : gold)
}

export function canPlaceDiceBet(gold: Big, bet: Big | number, gamblesUsed: number): DiceDenyReason | null {
  if (gamblesUsed >= DICE_MAX_PER_VISIT) return 'limit'
  const amount = Big.from(bet)
  if (amount.lte(0) || !amount.eq(amount.floor())) return 'bad_bet'
  if (gold.lt(amount)) return 'broke'
  if (amount.gt(maxAllowedBet(gold))) return 'cap'
  return null
}

/** Still 06 bottom bar: Bet 10 / Bet 50 chips for Code to bind. */
export type DiceBetChip = {
  amount: number
  label: string
  affordable: boolean
}

export function diceBetChips(gold: Big, gamblesUsed = 0): DiceBetChip[] {
  return DICE_BET_OPTIONS.map((amount) => ({
    amount,
    label: COPY.dice.bet(amount),
    affordable: canPlaceDiceBet(gold, amount, gamblesUsed) === null,
  }))
}

/** Payout line after ROLL DICE settles. */
export function dicePayoutText(result: DiceResult): string {
  if (result.outcome === 'win') return COPY.dice.win(result.payout.format())
  if (result.outcome === 'lose') return COPY.dice.lose(result.bet.format())
  return COPY.dice.push
}

/** Full still-06 bind model (no chrome). */
export type DiceScreenModel = {
  betChips: DiceBetChip[]
  rollLabel: string
  backLabel: string
  lastResult: DiceResult | null
  payoutText: string | null
}

export function diceScreenModel(
  gold: Big,
  gamblesUsed = 0,
  lastResult: DiceResult | null = null,
): DiceScreenModel {
  return {
    betChips: diceBetChips(gold, gamblesUsed),
    rollLabel: DICE_COPY.rollDice,
    backLabel: DICE_COPY.backToTavern,
    lastResult,
    payoutText: lastResult ? dicePayoutText(lastResult) : null,
  }
}

export function rollDie(rng: () => number, sides = DICE_SIDES): number {
  return 1 + Math.floor(rng() * sides)
}

export function rollDiceSet(rng: () => number, count = DICE_COUNT, sides = DICE_SIDES): DiceFaces {
  const out: number[] = []
  for (let i = 0; i < count; i++) out.push(rollDie(rng, sides))
  return out
}

export function sumFaces(faces: DiceFaces): number {
  return faces.reduce((a, b) => a + b, 0)
}

/** Player vs house 2d6. Higher sum wins; tie pushes the stake. */
export function resolveRoll(player: DiceFaces, house: DiceFaces): DiceOutcome {
  const playerSum = sumFaces(player)
  const houseSum = sumFaces(house)
  if (playerSum > houseSum) return 'win'
  if (playerSum < houseSum) return 'lose'
  return 'push'
}

export function payoutFor(bet: Big, outcome: DiceOutcome): Big {
  if (outcome === 'win') return bet.times(DICE_WIN_MULTIPLIER).round()
  if (outcome === 'push') return bet
  return Big.zero
}

/** Pure settle: stake already deducted from gold by the caller. */
export function settleDiceBet(bet: Big, rng: () => number): DiceResult {
  const player = rollDiceSet(rng)
  const house = rollDiceSet(rng)
  const outcome = resolveRoll(player, house)
  const payout = payoutFor(bet, outcome)
  return {
    bet,
    roll: {
      player,
      house,
      playerSum: sumFaces(player),
      houseSum: sumFaces(house),
    },
    outcome,
    payout,
    net: payout.minus(bet),
  }
}

export function bindDice(bus: EventBus<GameEventMap>): void {
  bus.on('onRequestEnterGamble', () => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission') return
    if (!gambleUnlocked(sim.highestCleared)) return
    bus.emit('onEnterGamble', {})
  })

  bus.on('onRequestLeaveGamble', () => {
    bus.emit('onLeaveGamble', {})
  })

  bus.on('onRequestDiceBet', (event) => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission') {
      bus.emit('onDiceDenied', { reason: 'wrong_phase' })
      return
    }
    if (!gambleUnlocked(sim.highestCleared)) {
      bus.emit('onDiceDenied', { reason: 'wrong_phase' })
      return
    }
    const bet = Big.from(event.amount)
    const deny = canPlaceDiceBet(sim.gold, bet, sim.tavernGamblesThisVisit)
    if (deny) {
      bus.emit('onDiceDenied', { reason: deny })
      return
    }
    if (!sim.spendGold(bet)) {
      bus.emit('onDiceDenied', { reason: 'broke' })
      return
    }
    const result = settleDiceBet(bet, () => sim.nextRandom())
    if (result.payout.gt(0)) sim.addGold(result.payout)
    sim.tavernGamblesThisVisit += 1
    bus.emit('onDiceResult', {
      bet: result.bet,
      outcome: result.outcome,
      payout: result.payout,
      net: result.net,
      player: result.roll.player,
      house: result.roll.house,
      playerSum: result.roll.playerSum,
      houseSum: result.roll.houseSum,
    })
  })
}
