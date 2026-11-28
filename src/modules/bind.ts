import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { bindAchievements } from './achievements'
import { bindCastleUpgrades } from './castleUpgrades'
import { bindDice } from './dice'
import { bindResearch } from './researchLab'
import { bindSettings } from './settings'
import { bindStats } from './stats'
import { bindTavern } from './tavern'

let bound = false

/** One place that subscribes every module to the shared bus. */
export function bindModules(bus: EventBus<GameEventMap>): void {
  if (bound) return
  bound = true
  bindSettings(bus)
  bindStats(bus)
  bindAchievements(bus)
  bindCastleUpgrades(bus)
  bindTavern(bus)
  bindDice(bus)
  bindResearch(bus)
}
