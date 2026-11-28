import type { Big } from '../game/num/Big'
import { CASTLE_UPGRADES, upgradeById, upgradeNodeCost } from '../game/data/upgrades'
import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'

/**
 * Castle upgrades now come directly from castle_upgrades.json (Stone Walls, Shingle Armor, etc.).
 * No separate third wall line is maintained.
 */
export const CASTLE_PRIMARY_ID = 'cas_stone_walls'
export const CASTLE_MAX_LEVEL = upgradeById(CASTLE_PRIMARY_ID).maxLevel
export const CASTLE_HP_PER_LEVEL = 20

export function castleUpgradeCost(level: number): Big {
  return upgradeNodeCost(upgradeById(CASTLE_PRIMARY_ID), level)
}

export function getCastleUpgrades() {
  return CASTLE_UPGRADES
}

export function bindCastleUpgrades(bus: EventBus<GameEventMap>): void {
  bus.on('onRequestCastleUpgrade', () => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission') return
    if (sim.buy(CASTLE_PRIMARY_ID)) {
      const level = sim.level(CASTLE_PRIMARY_ID)
      sim.castleLevel = level
      bus.emit('onCastleLevel', { level, cost: castleUpgradeCost(Math.max(0, level - 1)) })
    }
  })
}
