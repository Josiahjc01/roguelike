import { Big } from '../game/num/Big'
import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'

/** A run-only loan. Gold now, a debt skim later. Gone when the run ends. */
export const TAVERN_LOAN = Big.from(12)
export const TAVERN_DEBT = Big.from(16)

export function bindTavern(bus: EventBus<GameEventMap>): void {
  bus.on('onRequestTavernLoan', () => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission') return
    if (sim.tavernDebt.gt(0)) return
    sim.addGold(TAVERN_LOAN)
    sim.tavernDebt = TAVERN_DEBT
    bus.emit('onTavernLoan', { gold: TAVERN_LOAN, debt: sim.tavernDebt })
  })
  bus.on('onRequestTavernRepay', () => {
    const sim = session.sim
    if (!sim || sim.phase !== 'intermission' || sim.tavernDebt.lte(0)) return
    const pay = sim.gold.min(sim.tavernDebt)
    if (pay.lte(0) || !sim.spendGold(pay)) return
    sim.tavernDebt = sim.tavernDebt.minus(pay)
    bus.emit('onTavernLoan', { gold: pay, debt: sim.tavernDebt })
  })
}
