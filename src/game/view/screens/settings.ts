import { COPY } from '../../../modules/copy'
import {
  changeSettings,
  desktopShell,
  readSettings,
  resetSave,
  settingsControls,
  type DisplayScaleChoice,
  type SettingsControl,
} from '../../../modules/settings'
import { Btn, C, I, iconTile, modal, slider, toggle, txt, type IconRef } from '../kit3'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

/** Art #5 `8d5970a` — tight 24×24 settings glyphs (built-in frame). */
const ART_ICON: Partial<Record<SettingsControl['id'], IconRef>> = {
  masterVolume: I.setSpeaker,
  sfxVolume: I.setSfx,
  musicVolume: I.setNote,
  screenshakeIntensity: I.setShake,
  reducedMotion: I.setMotion,
  damageNumbers: I.setBurst,
  showFps: I.setHourglass,
  displayScale: I.setWindow,
  fullscreen: I.setFullscreen,
  resetSave: I.setSkull,
}

const KIT_ICON: Record<SettingsControl['id'], IconRef> = {
  masterVolume: I.speaker,
  sfxVolume: I.speaker,
  musicVolume: I.note,
  screenshakeIntensity: I.shake,
  reducedMotion: I.motion,
  damageNumbers: I.crit,
  showFps: I.time,
  displayScale: I.window,
  fullscreen: I.window,
  resetSave: I.skull,
}

function artSettingsReady(scene: Phaser.Scene, ref: IconRef): boolean {
  if (!scene.textures.exists(ref.key) || !scene.textures.get(ref.key).has(ref.frame)) return false
  const frame = scene.textures.get(ref.key).get(ref.frame)
  // Art 8d5970a ships tight 24×24; reject older padded 32×16 placeholders.
  return frame.cutWidth >= 20 && frame.cutWidth <= 26 && frame.cutHeight >= 20 && frame.cutHeight <= 26
}

function controlIcon(scene: Phaser.Scene, id: SettingsControl['id']): IconRef {
  const art = ART_ICON[id]
  if (art && artSettingsReady(scene, art)) return art
  return KIT_ICON[id]
}

/** Settings modal (still 04): bind from Logic `settingsControls()`. */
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
    // Art 24×24 glyphs already include a frame — skip kit tile to avoid double chrome.
    if (icon.key === 'icons_settings') {
      root.add(scene.add.image(x, y + 2, icon.key, icon.frame).setOrigin(0, 0))
    } else {
      iconTile(scene, root, x, y + 2, icon, 'norm', LAYOUT.iconTile)
    }
    root.add(txt(scene, x + 28, y + 1, name, 'bold'))
    if (value) root.add(txt(scene, x + colW - 4, y + 2, value, 'body', C.woodMid).setOrigin(1, 0))
  }

  const leftY = { y: f.top }
  const rightY = { y: f.top }
  for (const control of settingsControls(s)) {
    const x = control.column === 'left' ? leftX : rightX
    const cursor = control.column === 'left' ? leftY : rightY
    const y = cursor.y
    const icon = controlIcon(scene, control.id)

    if (control.kind === 'slider') {
      label(x, y, icon, control.label, control.display)
      slider(scene, root, ui, x + 28, y + 14, colW - 34, control.value, (v) => {
        if (control.id === 'masterVolume') changeSettings({ masterVolume: v })
        else if (control.id === 'sfxVolume') changeSettings({ sfxVolume: v })
        else if (control.id === 'musicVolume') changeSettings({ musicVolume: v })
        else changeSettings({ screenshakeIntensity: v })
        ctx.redraw()
      })
      cursor.y += rowH
    } else if (control.kind === 'toggle') {
      label(x, y, icon, control.label)
      root.add(txt(scene, x + 28, y + 13, control.display, 'body', C.woodMid))
      toggle(scene, root, ui, x + colW - 28, y + 6, control.value, (v) => {
        if (control.id === 'reducedMotion') changeSettings({ reducedMotion: v })
        else if (control.id === 'damageNumbers') changeSettings({ damageNumbers: v })
        else if (control.id === 'showFps') changeSettings({ showFps: v })
        else changeSettings({ fullscreen: v })
        ctx.redraw()
      })
      cursor.y += rowH
    } else if (control.kind === 'scale') {
      label(x, y, icon, control.label)
      control.choices.forEach((choice, i) => {
        new Btn(scene, root, ui, x + 28 + i * 44, y + 14, 42, 18, {
          label: choice === 'auto' ? S.auto : `${choice}x`,
          variant: control.value === choice ? 'gold' : 'brown',
          onPress: () => {
            changeSettings({ displayScale: choice as DisplayScaleChoice })
            ctx.redraw()
          },
        })
      })
      cursor.y += rowH + 4
    } else if (control.kind === 'action') {
      label(x, y, icon, control.label)
      new Btn(scene, root, ui, x + 28, y + 13, 110, 18, {
        label: control.buttonLabel,
        variant: 'red',
        onPress: () => opts.setConfirming(true),
      })
      cursor.y += rowH
    }
  }

  new Btn(scene, root, ui, f.x + f.w / 2 - 70, f.y + f.h - 30, 140, LAYOUT.btn.secondaryH, { label: COPY.close, onPress: ctx.close })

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
  new Btn(scene, root, ui, f.right - 140, f.y + f.h - 32, 140, 22, {
    label: o.yes,
    variant: o.danger === false ? 'gold' : 'red',
    onPress: o.onYes,
  })
  void desktopShell
}
