import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'

/** Lifetime numbers. Only this screen reads the save; wave results are separate. */
export type LifetimeStats = {
  bestWave: number
  runs: number
  kills: number
  crowns: string
  achievements: number
}

export function lifetimeStats(): LifetimeStats {
  const data = session.save?.data
  return {
    bestWave: data?.bestWave ?? 0,
    runs: data?.runs ?? 0,
    kills: data?.kills ?? 0,
    crowns: data?.crowns.format() ?? '0',
    achievements: data?.achievements.length ?? 0,
  }
}

export function bindStats(bus: EventBus<GameEventMap>): void {
  bus.on('onKill', (event) => {
    session.save?.noteKill(event.defId)
  })
  bus.on('onRunEnd', () => {
    /* SaveGame.commitRun already records the lifetime totals. This listener is the stats hook. */
  })
}
