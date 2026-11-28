import { COPY } from '../../../modules/copy'
import { changeSettings, desktopShell, readSettings, resetSave, type DisplayScaleChoice } from '../../../modules/settings'
import { Btn, C, I, iconTile, modal, slider, toggle, txt, type IconRef } from '../kit3'
import type { ScreenCtx } from './common'

/** Settings modal: audio, feel, display, reset save (with confirm). Every change persists to the save. */
export function drawSettings(ctx: ScreenCtx, opts: { onReset: () => void; confirming: boolean; setConfirming: (v: boolean) => void }): void {
  const { scene, root, ui } = ctx
  const s = readSettings()
  const f = modal(scene, root, ui, { w: 540, h: 270, title: COPY.settingsTitle, onClose: ctx.close })
  const S = COPY.settings
  const colW = 248
  const leftX = f.left
  const rightX = f.left + colW + 20
  const rowH = 38
  const label = (x: number, y: number, icon: IconRef, name: string, value?: string) => {
    iconTile(scene, root, x, y + 2, icon, 'norm', 22)
    root.add(txt(scene, x + 28, y + 1, name, 'bold'))
    if (value) root.add(txt(scene, x + colW - 4, y + 2, value, 'body', C.woodMid).setOrigin(1, 0))
  }
  const sliderRow = (x: number, y: number, icon: IconRef, name: string, value: number, set: (v: number) => void) => {
    label(x, y, icon, name, `${Math.round(value * 100)}%`)
    slider(scene, root, ui, x + 28, y + 14, colW - 34, value, (v) => {
      set(v)
      ctx.redraw()
    })
  }
  const toggleRow = (x: number, y: number, icon: IconRef, name: string, on: boolean, set: (v: boolean) => void) => {
    label(x, y, icon, name)
    root.add(txt(scene, x + 28, y + 13, on ? S.on : S.off, 'body', C.woodMid))
    toggle(scene, root, ui, x + colW - 28, y + 6, on, (v) => {
      set(v)
      ctx.redraw()
    })
  }
  let y = f.top
  sliderRow(leftX, y, I.speaker, S.masterVolume, s.masterVolume, (v) => changeSettings({ masterVolume: v }))
  y += rowH
  sliderRow(leftX, y, I.speaker, S.soundEffects, s.sfxVolume, (v) => changeSettings({ sfxVolume: v }))
  y += rowH
  sliderRow(leftX, y, I.note, S.music, s.musicVolume, (v) => changeSettings({ musicVolume: v }))
  y += rowH
  sliderRow(leftX, y, I.shake, S.screenshake, s.screenshakeIntensity, (v) => changeSettings({ screenshakeIntensity: v }))
  y += rowH
  toggleRow(leftX, y, I.motion, S.reducedMotion, s.reducedMotion, (v) => changeSettings({ reducedMotion: v }))

  y = f.top
  toggleRow(rightX, y, I.crit, S.damageNumbers, s.damageNumbers, (v) => changeSettings({ damageNumbers: v }))
  y += rowH
  toggleRow(rightX, y, I.time, S.showFps, s.showFps, (v) => changeSettings({ showFps: v }))
  y += rowH
  label(rightX, y, I.window, S.windowScale)
  const choices: DisplayScaleChoice[] = ['auto', 1, 2, 3, 4]
  choices.forEach((choice, i) => {
    new Btn(scene, root, ui, rightX + 28 + i * 44, y + 14, 42, 18, {
      label: choice === 'auto' ? S.auto : `${choice}x`,
      variant: s.displayScale === choice ? 'gold' : 'brown',
      onPress: () => {
        changeSettings({ displayScale: choice })
        ctx.redraw()
      },
    })
  })
  y += rowH + 4
  toggleRow(rightX, y, I.window, desktopShell() ? S.fullscreen : `${S.fullscreen} (browser)`, s.fullscreen, (v) => changeSettings({ fullscreen: v }))
  y += rowH
  label(rightX, y, I.skull, S.resetSave)
  new Btn(scene, root, ui, rightX + 28, y + 13, 110, 18, { label: S.resetEllipsis, variant: 'red', onPress: () => opts.setConfirming(true) })

  new Btn(scene, root, ui, f.x + f.w / 2 - 70, f.y + f.h - 30, 140, 20, { label: COPY.close, onPress: ctx.close })

  if (opts.confirming) {
    drawConfirm(ctx, {
      title: 'Reset save?',
      body: 'Crowns, the Crown Tree, relics, feats and stats will be wiped. This cannot be undone.',
      yes: 'Wipe it',
      no: 'Keep it',
      onYes: () => {
        opts.setConfirming(false)
        void resetSave().then(() => opts.onReset())
      },
      onNo: () => opts.setConfirming(false),
    })
  }
}

export function drawConfirm(
  ctx: ScreenCtx,
  o: { title: string; body: string; yes: string; no: string; onYes: () => void; onNo: () => void; danger?: boolean },
): void {
  const { scene, root, ui } = ctx
  const f = modal(scene, root, ui, { w: 320, h: 132, title: o.title, onClose: o.onNo, dim: 0.35 })
  root.add(txt(scene, f.left, f.top, o.body, 'body').setMaxWidth(f.w - 24))
  new Btn(scene, root, ui, f.left, f.y + f.h - 32, 140, 22, { label: o.no, onPress: o.onNo })
  new Btn(scene, root, ui, f.right - 140, f.y + f.h - 32, 140, 22, { label: o.yes, variant: o.danger === false ? 'gold' : 'red', onPress: o.onYes })
}
