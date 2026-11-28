import { Big } from '../game/num/Big'
import { session } from '../game/session'

/** Dual currency snapshot for HUD / screens. Gold is run-only; crowns are meta. */
export type Currencies = {
  gold: Big
  crowns: Big
}

export function readGold(): Big {
  return session.sim?.gold ?? Big.zero
}

export function readCrowns(): Big {
  return session.save?.data.crowns ?? Big.zero
}

export function readCurrencies(): Currencies {
  return { gold: readGold(), crowns: readCrowns() }
}

export function canAffordGold(cost: Big | number): boolean {
  return readGold().gte(cost)
}

export function canAffordCrowns(cost: Big | number): boolean {
  return readCrowns().gte(cost)
}
