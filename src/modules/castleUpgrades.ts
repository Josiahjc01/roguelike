import { Big } from '../game/num/Big'
import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'

/** Run-only wall levels. Reset when a new run starts. Bought with gold. */
export const CASTLE_MAX_LEVEL = 4
export const CASTLE_HP_PER_LEVEL = 3

export function castleUpgradeCost(level: number): Big {
  return Big.from(8).times(Big.from(1.6).pow(level)).round()
}

export function bindCastleUpgrades(bus: EventBus<GameEventMap>): void {
  bus.on('onRequestCastleUpgrade', () => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission') return
    if (sim.castleLevel >= CASTLE_MAX_LEVEL) return
    const cost = castleUpgradeCost(sim.castleLevel)
    if (!sim.spendGold(cost)) return
    sim.castleLevel += 1
    sim.recomputePublic()
    bus.emit('onCastleLevel', { level: sim.castleLevel, cost })
    bus.emit('onPurchase', { kind: 'upgrade', id: 'castle-wall', cost, level: sim.castleLevel, x: 320, y: 180 })
  })
}
