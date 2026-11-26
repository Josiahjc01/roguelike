import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'

export type AchievementDef = {
  id: string
  name: string
  blurb: string
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-blood', name: 'First blood', blurb: 'Defeat an enemy.' },
  { id: 'wave-5', name: 'Fifth bell', blurb: 'Clear wave 5.' },
  { id: 'wave-10', name: 'Tenth bell', blurb: 'Clear wave 10.' },
  { id: 'boss', name: 'Puddle king', blurb: 'Defeat a boss.' },
  { id: 'crown', name: 'A crown', blurb: 'Finish a run with at least one crown.' },
]

export function bindAchievements(bus: EventBus<GameEventMap>): void {
  bus.on('onKill', (event) => {
    unlock('first-blood')
    if (event.isBoss) unlock('boss')
  })
  bus.on('onWaveEnd', (event) => {
    if (event.skipped) return
    if (event.wave >= 5) unlock('wave-5')
    if (event.wave >= 10) unlock('wave-10')
  })
  bus.on('onRunEnd', (event) => {
    if (event.crowns.gte(1)) unlock('crown')
  })
}

export function unlock(id: string): void {
  const save = session.save
  if (!save || save.data.achievements.includes(id)) return
  save.data.achievements.push(id)
  void save.persist()
  session.bus.emit('onAchievement', { id })
}

export function resetAchievements(): void {
  const save = session.save
  if (!save) return
  save.data.achievements = []
  void save.persist()
}
