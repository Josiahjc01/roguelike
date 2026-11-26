import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'

/** Display scale only. The game buffer stays 640×360. */
export type DisplayScaleChoice = 'auto' | 1 | 2 | 3 | 4

export type GameSettings = {
  screenshakeIntensity: number
  sfxVolume: number
  displayScale: DisplayScaleChoice
}

export function readSettings(): GameSettings {
  const save = session.save?.data
  return {
    screenshakeIntensity: save?.screenshakeIntensity ?? 1,
    sfxVolume: save?.sfx ?? 0.8,
    displayScale: save?.displayScale ?? 'auto',
  }
}

export function screenshakeIntensity(): number {
  return readSettings().screenshakeIntensity
}

export function bindSettings(bus: EventBus<GameEventMap>): void {
  bus.on('onSettingsChanged', (event) => {
    const save = session.save
    if (!save) return
    save.setScreenshake(event.screenshakeIntensity)
    save.setSfx(event.sfxVolume)
    save.setDisplayScale(event.displayScale)
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('resize'))
  })
}
