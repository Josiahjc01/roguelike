import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'
export { resetSave } from './resetSave'

/** Display scale only. The game buffer stays 640×360. */
export type DisplayScaleChoice = 'auto' | 1 | 2 | 3 | 4

export type GameSettings = {
  masterVolume: number
  sfxVolume: number
  musicVolume: number
  screenshakeIntensity: number
  reducedMotion: boolean
  damageNumbers: boolean
  displayScale: DisplayScaleChoice
  fullscreen: boolean
  showFps: boolean
}

export type SettingsPatch = Partial<GameSettings>

export function readSettings(): GameSettings {
  const save = session.save?.data
  return {
    masterVolume: save?.masterVolume ?? 0.9,
    sfxVolume: save?.sfx ?? 0.8,
    musicVolume: save?.music ?? 0.5,
    screenshakeIntensity: save?.screenshakeIntensity ?? 0.25,
    reducedMotion: save?.reducedMotion ?? false,
    damageNumbers: save?.damageNumbers ?? true,
    displayScale: save?.displayScale ?? 'auto',
    fullscreen: save?.fullscreen ?? false,
    showFps: save?.showFps ?? false,
  }
}

export function screenshakeIntensity(): number {
  const s = readSettings()
  return s.reducedMotion ? Math.min(0.25, s.screenshakeIntensity) : s.screenshakeIntensity
}

/** Effective SFX gain (master x sfx). */
export function sfxGain(): number {
  const s = readSettings()
  return s.masterVolume * s.sfxVolume
}

/** Effective music gain (master x music). */
export function musicGain(): number {
  const s = readSettings()
  return s.masterVolume * s.musicVolume
}

/** One call site for every settings write: emits on the bus, the module persists. */
export function changeSettings(patch: SettingsPatch): void {
  session.bus.emit('onSettingsChanged', patch)
}

type DesktopShell = {
  desktop?: boolean
  setFullscreen?: (on: boolean) => void
  setWindowScale?: (scale: number) => void
  quit?: () => void
}

export function desktopShell(): DesktopShell | null {
  if (typeof window === 'undefined') return null
  const shell = (window as unknown as { tapkeepShell?: DesktopShell }).tapkeepShell
  return shell?.desktop ? shell : null
}

function applyFullscreen(on: boolean): void {
  const shell = desktopShell()
  if (shell?.setFullscreen) {
    shell.setFullscreen(on)
    return
  }
  if (typeof document === 'undefined') return
  try {
    if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {})
    if (!on && document.fullscreenElement) void document.exitFullscreen?.().catch(() => {})
  } catch {
    /* fullscreen needs a user gesture in browsers */
  }
}

export function bindSettings(bus: EventBus<GameEventMap>): void {
  let persistTimer: ReturnType<typeof setTimeout> | null = null

  bus.on('onSettingsChanged', (event) => {
    const save = session.save
    if (!save) return
    const prevScale = save.data.displayScale
    if (event.screenshakeIntensity !== undefined) save.setScreenshake(event.screenshakeIntensity, false)
    if (event.sfxVolume !== undefined) save.setSfx(event.sfxVolume, false)
    if (event.displayScale !== undefined) save.setDisplayScale(event.displayScale, false)
    if (event.reducedMotion !== undefined) save.setReducedMotion(event.reducedMotion, false)
    if (event.masterVolume !== undefined) save.setFlag('masterVolume', event.masterVolume, false)
    if (event.musicVolume !== undefined) save.setFlag('music', event.musicVolume, false)
    if (event.damageNumbers !== undefined) save.setFlag('damageNumbers', event.damageNumbers, false)
    if (event.showFps !== undefined) {
      save.setFlag('showFps', event.showFps, false)
      session.showFps = event.showFps
    }
    if (event.fullscreen !== undefined) {
      save.setFlag('fullscreen', event.fullscreen, false)
      applyFullscreen(event.fullscreen)
    }

    if (persistTimer) clearTimeout(persistTimer)
    persistTimer = setTimeout(() => {
      persistTimer = null
      void save.persist()
    }, 150)

    if (prevScale !== save.data.displayScale) {
      const shell = desktopShell()
      if (shell?.setWindowScale && save.data.displayScale !== 'auto') shell.setWindowScale(save.data.displayScale)
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('resize'))
    }
  })
}

/** Desktop: restore the saved fullscreen / window scale when the game boots. */
export function applyStartupDisplay(): void {
  const shell = desktopShell()
  const save = session.save
  if (!shell || !save) return
  if (save.data.fullscreen) shell.setFullscreen?.(true)
  else if (save.data.displayScale !== 'auto') shell.setWindowScale?.(save.data.displayScale)
}
