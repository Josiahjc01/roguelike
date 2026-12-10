import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'
import { createSteamClient } from './Steamworks'

let bound = false

/**
 * Wire local feats → Steam achievements + overlay auto-pause.
 * Safe no-op when Steamworks is unavailable (browser, CI, non-Steam portable).
 */
export function bindSteam(bus: EventBus<GameEventMap>): void {
  if (bound) return
  bound = true
  const steam = createSteamClient()

  bus.on('onAchievement', ({ id }) => {
    steam.unlockAchievement(id)
  })

  // Replay earned feats so Steam stays in sync after offline play.
  const owned = session.save?.data.achievements ?? []
  if (owned.length > 0) steam.syncAchievements(owned)

  // Overlay pause: poll lightly; steamworks.js can push later via IPC if needed.
  if (typeof window === 'undefined' || !steam.available) return
  let overlayWasUp = false
  const tick = () => {
    const up = steam.isOverlayEnabled()
    const sim = session.sim
    if (up && !overlayWasUp && sim && sim.phase !== 'ended') {
      sim.paused = true
    }
    overlayWasUp = up
  }
  const id = window.setInterval(tick, 500)
  window.addEventListener('beforeunload', () => window.clearInterval(id), { once: true })
}
