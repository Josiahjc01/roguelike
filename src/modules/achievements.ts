import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'
import { ENEMIES } from '../game/data/enemies'
import { RELICS } from '../game/data/relics'

export type AchievementDef = {
  id: string
  name: string
  blurb: string
  /** Icon frame for the Feats list ("atlas:frame"). */
  icon: string
  /** Progress toward the goal (0..goal) read from the save/run; absent = one-shot. */
  progress?: () => number
  goal?: number
}

const data = () => session.save?.data

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-blood', name: 'First blood', blurb: 'Defeat an enemy.', icon: 'icons:icon_sword', progress: () => Math.min(1, data()?.kills ?? 0), goal: 1 },
  { id: 'wave-5', name: 'Fifth bell', blurb: 'Clear wave 5.', icon: 'icons:icon_wave_flag', progress: () => data()?.bestWave ?? 0, goal: 5 },
  { id: 'wave-10', name: 'Tenth bell', blurb: 'Clear wave 10.', icon: 'icons:icon_wave_flag', progress: () => data()?.bestWave ?? 0, goal: 10 },
  { id: 'wave-20', name: 'Long watch', blurb: 'Clear wave 20.', icon: 'icons:icon_wave_flag', progress: () => data()?.bestWave ?? 0, goal: 20 },
  { id: 'wave-30', name: 'Legend of the gate', blurb: 'Clear wave 30.', icon: 'icons:icon_wave_flag', progress: () => data()?.bestWave ?? 0, goal: 30 },
  { id: 'boss', name: 'Puddle king', blurb: 'Defeat a boss.', icon: 'icons:icon_skull' },
  { id: 'kills-500', name: 'Busy fingers', blurb: 'Defeat 500 enemies in total.', icon: 'icons:icon_multitap', progress: () => data()?.kills ?? 0, goal: 500 },
  { id: 'kills-5000', name: 'Goblin nightmare', blurb: 'Defeat 5000 enemies in total.', icon: 'icons:icon_crit', progress: () => data()?.kills ?? 0, goal: 5000 },
  { id: 'crown', name: 'A crown', blurb: 'Finish a run with at least one crown.', icon: 'icons:icon_crown' },
  { id: 'crown-node', name: 'Royal decree', blurb: 'Buy a node in the Crown Tree.', icon: 'ui_kit3:icon_tree', progress: () => Math.min(1, Object.keys(data()?.ranks ?? {}).length), goal: 1 },
  { id: 'crown-ranks-25', name: 'Well advised', blurb: 'Own 25 Crown Tree ranks.', icon: 'ui_kit3:icon_tree', progress: () => Object.values(data()?.ranks ?? {}).reduce((a, b) => a + b, 0), goal: 25 },
  { id: 'relic-first', name: 'Shiny thing', blurb: 'Find a relic.', icon: 'ui_kit3:icon_chest', progress: () => Math.min(1, data()?.discoveredRelics.length ?? 0), goal: 1 },
  { id: 'relic-8', name: 'Magpie', blurb: 'Discover 8 different relics.', icon: 'ui_kit3:icon_chest', progress: () => data()?.discoveredRelics.length ?? 0, goal: 8 },
  { id: 'relic-all', name: 'Curator', blurb: `Discover all ${RELICS.length} relics.`, icon: 'ui_kit3:icon_chest', progress: () => data()?.discoveredRelics.length ?? 0, goal: RELICS.length },
  { id: 'bestiary', name: 'Field notes', blurb: `See all ${ENEMIES.length} enemy kinds.`, icon: 'ui_kit3:icon_book', progress: () => data()?.discovered.length ?? 0, goal: ENEMIES.length },
  { id: 'tavern-loan', name: 'On the slate', blurb: 'Take a loan at the tavern.', icon: 'ui_kit3:icon_mug' },
  { id: 'spy', name: 'Cloak and dagger', blurb: 'Send a spy that comes back with secrets.', icon: 'ui_kit3:icon_scroll' },
  { id: 'research', name: 'Bookworm', blurb: 'Study at the Research Lab.', icon: 'ui_kit3:icon_flask' },
]

export function featProgress(def: AchievementDef): { value: number; goal: number } | null {
  if (!def.progress || !def.goal || def.goal <= 1) return null
  return { value: Math.min(def.goal, Math.floor(def.progress())), goal: def.goal }
}

/** Unlock any feat whose lifetime total has already been reached (e.g. after a save migration). */
export function syncFeats(): void {
  const d = data()
  if (!d) return
  for (const [wave, id] of [[5, 'wave-5'], [10, 'wave-10'], [20, 'wave-20'], [30, 'wave-30']] as const) if (d.bestWave >= wave) unlock(id)
  if (d.kills > 0) unlock('first-blood')
  checkTotals()
}

function checkTotals(): void {
    const d = data()
    if (!d) return
    if (d.kills >= 500) unlock('kills-500')
    if (d.kills >= 5000) unlock('kills-5000')
    if (d.discoveredRelics.length >= 1) unlock('relic-first')
    if (d.discoveredRelics.length >= 8) unlock('relic-8')
    if (d.discoveredRelics.length >= RELICS.length) unlock('relic-all')
    if (d.discovered.length >= ENEMIES.length) unlock('bestiary')
    const ranks = Object.values(d.ranks).reduce((a, b) => a + b, 0)
    if (ranks >= 1) unlock('crown-node')
    if (ranks >= 25) unlock('crown-ranks-25')
}

export function bindAchievements(bus: EventBus<GameEventMap>): void {
  bus.on('onKill', (event) => {
    unlock('first-blood')
    if (event.isBoss) unlock('boss')
  })
  bus.on('onWaveEnd', (event) => {
    if (event.skipped) return
    if (event.wave >= 5) unlock('wave-5')
    if (event.wave >= 10) unlock('wave-10')
    if (event.wave >= 20) unlock('wave-20')
    if (event.wave >= 30) unlock('wave-30')
    checkTotals()
  })
  bus.on('onRunEnd', (event) => {
    if (event.crowns.gte(1)) unlock('crown')
    setTimeout(checkTotals, 0)
  })
  bus.on('onRelicPickedUp', () => setTimeout(checkTotals, 0))
  bus.on('onPurchase', (event) => {
    if (event.kind === 'meta') checkTotals()
  })
  bus.on('onTavernLoan', (event) => {
    if (event.gold.gt(0)) unlock('tavern-loan')
  })
  bus.on('onTavernSpy', (event) => {
    if (event.succeeded) unlock('spy')
  })
  bus.on('onResearch', () => unlock('research'))
}

export function unlock(id: string): void {
  const save = session.save
  if (!save || save.data.achievements.includes(id)) return
  if (!ACHIEVEMENTS.some((a) => a.id === id)) return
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
