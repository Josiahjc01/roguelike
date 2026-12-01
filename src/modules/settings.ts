import type { EventBus } from '../game/events/bus'
import type { GameEventMap } from '../game/events/types'
import { session } from '../game/session'
import { COPY } from './copy'
export { resetSave } from './resetSave'

/** Display scale only. The game buffer stays 640×360. */
export type DisplayScaleChoice = 'auto' | 1 | 2 | 3 | 4
export type ResolutionChoice = '1280x720' | '1600x900' | '1920x1080' | '2560x1440' | '3840x2160'
export type FpsLimitChoice = 30 | 60 | 120 | 144 | 240 | 0

export const RESOLUTION_CHOICES: ResolutionChoice[] = ['1280x720', '1600x900', '1920x1080', '2560x1440', '3840x2160']
export const FPS_LIMIT_CHOICES: FpsLimitChoice[] = [30, 60, 120, 144, 240, 0]

export type GameSettings = {
  masterVolume: number
  sfxVolume: number
  musicVolume: number
  screenshakeIntensity: number
  reducedMotion: boolean
  damageNumbers: boolean
  displayScale: DisplayScaleChoice
  resolution: ResolutionChoice
  fpsLimit: FpsLimitChoice
  fullscreen: boolean
  showFps: boolean
}

export type SettingsPatch = Partial<GameSettings>

export type SettingsControlKind = 'slider' | 'toggle' | 'scale' | 'resolution' | 'fps' | 'action'

/** Still 04 control list for Code (labels + current values; no chrome). */
export type SettingsControl =
  | { id: 'masterVolume' | 'sfxVolume' | 'musicVolume' | 'screenshakeIntensity'; kind: 'slider'; label: string; value: number; display: string; column: 'left' | 'right' }
  | { id: 'reducedMotion' | 'damageNumbers' | 'showFps' | 'fullscreen'; kind: 'toggle'; label: string; value: boolean; display: string; column: 'left' | 'right' }
  | { id: 'displayScale'; kind: 'scale'; label: string; value: DisplayScaleChoice; choices: DisplayScaleChoice[]; column: 'left' | 'right' }
  | { id: 'resolution'; kind: 'resolution'; label: string; value: ResolutionChoice; choices: ResolutionChoice[]; column: 'left' | 'right' }
  | { id: 'fpsLimit'; kind: 'fps'; label: string; value: FpsLimitChoice; choices: FpsLimitChoice[]; column: 'left' | 'right' }
  | { id: 'resetSave'; kind: 'action'; label: string; buttonLabel: string; column: 'left' | 'right' }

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
    resolution: save?.resolution ?? '1280x720',
    fpsLimit: save?.fpsLimit ?? 60,
    fullscreen: save?.fullscreen ?? false,
    showFps: save?.showFps ?? false,
  }
}

function pct(v: number): string {
  return `${Math.round(v * 100)}%`
}

function onOff(v: boolean): string {
  return v ? COPY.settings.on : COPY.settings.off
}

/** Still 04: every slider, toggle, Window scale, Reset save. */
export function settingsControls(settings: GameSettings = readSettings()): SettingsControl[] {
  const S = COPY.settings
  return [
    { id: 'masterVolume', kind: 'slider', label: S.masterVolume, value: settings.masterVolume, display: pct(settings.masterVolume), column: 'left' },
    { id: 'sfxVolume', kind: 'slider', label: S.soundEffects, value: settings.sfxVolume, display: pct(settings.sfxVolume), column: 'left' },
    { id: 'musicVolume', kind: 'slider', label: S.music, value: settings.musicVolume, display: pct(settings.musicVolume), column: 'left' },
    { id: 'screenshakeIntensity', kind: 'slider', label: S.screenshake, value: settings.screenshakeIntensity, display: pct(settings.screenshakeIntensity), column: 'left' },
    { id: 'reducedMotion', kind: 'toggle', label: S.reducedMotion, value: settings.reducedMotion, display: onOff(settings.reducedMotion), column: 'left' },
    { id: 'damageNumbers', kind: 'toggle', label: S.damageNumbers, value: settings.damageNumbers, display: onOff(settings.damageNumbers), column: 'right' },
    { id: 'showFps', kind: 'toggle', label: S.showFps, value: settings.showFps, display: onOff(settings.showFps), column: 'right' },
    { id: 'fpsLimit', kind: 'fps', label: S.fpsLimit, value: settings.fpsLimit, choices: FPS_LIMIT_CHOICES, column: 'right' },
    { id: 'resolution', kind: 'resolution', label: S.resolution, value: settings.resolution, choices: RESOLUTION_CHOICES, column: 'right' },
    { id: 'fullscreen', kind: 'toggle', label: S.fullscreen, value: settings.fullscreen, display: onOff(settings.fullscreen), column: 'right' },
    { id: 'resetSave', kind: 'action', label: S.resetSave, buttonLabel: S.resetEllipsis, column: 'right' },
  ]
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
  setResolution?: (w: number, h: number) => void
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
    const prevRes = save.data.resolution
    if (event.screenshakeIntensity !== undefined) save.setScreenshake(event.screenshakeIntensity, false)
    if (event.sfxVolume !== undefined) save.setSfx(event.sfxVolume, false)
    if (event.displayScale !== undefined) save.setDisplayScale(event.displayScale, false)
    if (event.resolution !== undefined) save.setResolution(event.resolution, false)
    if (event.fpsLimit !== undefined) save.setFpsLimit(event.fpsLimit, false)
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
    if (prevRes !== save.data.resolution) {
      const shell = desktopShell()
      const [rw, rh] = save.data.resolution.split('x').map(Number)
      if (shell?.setResolution && rw && rh) shell.setResolution(rw, rh)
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
  else if (save.data.resolution) {
    const [rw, rh] = save.data.resolution.split('x').map(Number)
    if (rw && rh) shell.setResolution?.(rw, rh)
  }
}
