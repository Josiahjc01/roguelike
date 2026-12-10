import type Phaser from 'phaser'
import { COPY } from '../../../modules/copy'
import {
  changeSettings,
  desktopShell,
  readSettings,
  resetSave,
  settingsControls,
  type FpsLimitChoice,
  type ResolutionChoice,
  type SettingsControl,
} from '../../../modules/settings'
import { Btn, C, I, iconTile, modal, nine, playModalEnter, slider, toggle, txt, type IconRef } from '../kit3'
// iconTile used by slider rows + action/toggle labels
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

const ART_ICON: Partial<Record<SettingsControl['id'], IconRef>> = {
  masterVolume: I.setSpeaker,
  sfxVolume: I.setSfx,
  musicVolume: I.setNote,
  screenshakeIntensity: I.setShake,
  reducedMotion: I.setMotion,
  damageNumbers: I.setBurst,
  showFps: I.setHourglass,
  fpsLimit: I.setHourglass,
  resolution: I.setWindow,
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
  fpsLimit: I.time,
  resolution: I.window,
  displayScale: I.window,
  fullscreen: I.window,
  resetSave: I.skull,
}

const RES_SHORT: Record<ResolutionChoice, string> = {
  '1280x720': '720p',
  '1600x900': '900p',
  '1920x1080': '1080p',
  '2560x1440': '1440p',
  '3840x2160': '4K',
}

function controlIcon(scene: Phaser.Scene, id: SettingsControl['id']): IconRef {
  const art = ART_ICON[id]
  if (art && scene.textures.exists(art.key) && scene.textures.get(art.key).has(art.frame)) return art
  return KIT_ICON[id]
}

export function drawSettings(
  ctx: ScreenCtx,
  opts: {
    onReset: () => void
    confirming: boolean
    setConfirming: (v: boolean) => void
    /** Optional: open the Controls help sheet (main menu / pause). */
    onControls?: () => void
  },
): void {
  const { scene, root, ui } = ctx
  const s = readSettings()
  const f = modal(scene, root, ui, { w: 564, h: 306, title: COPY.settingsTitle, onClose: ctx.close })
  const S = COPY.settings
  const colW = 260
  const leftX = f.left
  const rightX = f.left + colW + 20
  const rowH = 38

  const label = (x: number, y: number, icon: IconRef, name: string, value?: string) => {
    if (icon.key === 'icons_settings') {
      root.add(scene.add.image(x, y + 2, nine(scene, 'tile_norm', 24, 24)).setOrigin(0, 0))
      root.add(scene.add.image(x + 12, y + 14, icon.key, icon.frame).setOrigin(0.5, 0.5).setDisplaySize(20, 20))
    } else {
      iconTile(scene, root, x, y + 2, icon, 'norm', LAYOUT.iconTile)
    }
    root.add(txt(scene, x + 28, y + 1, name, 'bold'))
    if (value) root.add(txt(scene, x + colW - 2, y + 2, value, 'body', C.woodMid).setOrigin(1, 0))
  }

  const leftY = { y: f.top }
  const rightY = { y: f.top }

  for (const control of settingsControls(s)) {
    const x = control.column === 'left' ? leftX : rightX
    const cursor = control.column === 'left' ? leftY : rightY
    const y = cursor.y
    const icon = controlIcon(scene, control.id)

    if (control.kind === 'slider') {
      if (icon.key === 'icons_settings') {
        root.add(scene.add.image(x, y + 2, nine(scene, 'tile_norm', 24, 24)).setOrigin(0, 0))
        root.add(scene.add.image(x + 12, y + 14, icon.key, icon.frame).setOrigin(0.5, 0.5).setDisplaySize(20, 20))
      } else {
        iconTile(scene, root, x, y + 2, icon, 'norm', LAYOUT.iconTile)
      }
      root.add(txt(scene, x + 28, y + 1, control.label, 'bold'))
      const valueLabel = txt(scene, x + colW - 2, y + 2, control.display, 'body', C.woodMid).setOrigin(1, 0)
      root.add(valueLabel)
      // Live knob drag without full-screen redraw (smooth scrubbing).
      slider(
        scene,
        root,
        ui,
        x + 28,
        y + 15,
        colW - 34,
        control.value,
        (v) => {
          if (control.id === 'masterVolume') changeSettings({ masterVolume: v })
          else if (control.id === 'sfxVolume') changeSettings({ sfxVolume: v })
          else if (control.id === 'musicVolume') changeSettings({ musicVolume: v })
          else changeSettings({ screenshakeIntensity: v })
        },
        { liveLabel: valueLabel },
      )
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
      cursor.y += rowH - 2
    } else if (control.kind === 'fps') {
      label(x, y, icon, control.label, control.value === 0 ? 'Unlimited' : `${control.value} FPS`)
      control.choices.forEach((choice, i) => {
        const bw = choice === 0 ? 44 : 34
        const bx = x + 28 + i * 37
        new Btn(scene, root, ui, bx, y + 14, bw, 18, {
          label: choice === 0 ? 'Unlim' : String(choice),
          variant: control.value === choice ? 'gold' : 'brown',
          onPress: () => {
            changeSettings({ fpsLimit: choice as FpsLimitChoice })
            ctx.redraw()
          },
        })
      })
      cursor.y += rowH + 2
    } else if (control.kind === 'resolution') {
      label(x, y, icon, control.label, control.value)
      control.choices.forEach((choice, i) => {
        new Btn(scene, root, ui, x + 28 + i * 46, y + 14, 44, 18, {
          label: RES_SHORT[choice],
          variant: control.value === choice ? 'gold' : 'brown',
          onPress: () => {
            changeSettings({ resolution: choice })
            ctx.redraw()
          },
        })
      })
      cursor.y += rowH + 2
    } else if (control.kind === 'action') {
      label(x, y, icon, control.label)
      new Btn(scene, root, ui, x + 28, y + 13, 110, 18, {
        label: control.buttonLabel,
        variant: 'red',
        onPress: () => {
          opts.setConfirming(true)
          ctx.redraw()
        },
      })
      cursor.y += rowH
    }
  }

  if (opts.onControls) {
    new Btn(scene, root, ui, f.left, f.y + f.h - 28, 120, 22, {
      label: 'Controls',
      icon: I.scroll,
      variant: 'brown',
      onPress: opts.onControls,
    })
    new Btn(scene, root, ui, f.right - 140, f.y + f.h - 28, 140, 22, {
      label: COPY.close,
      variant: 'brown',
      onPress: ctx.close,
    })
  } else {
    new Btn(scene, root, ui, f.x + f.w / 2 - 70, f.y + f.h - 28, 140, 22, {
      label: COPY.close,
      variant: 'brown',
      onPress: ctx.close,
    })
  }
  if (desktopShell()) {
    root.add(txt(scene, f.left, f.y + f.h - 14, 'Desktop · save in app data folder', 'body', C.woodMid))
  }

  if (opts.confirming) {
    const c = modal(scene, root, ui, { w: 320, h: 120, title: S.resetSave, dim: 0.5 })
    root.add(txt(scene, c.left, c.top + 4, 'Erase crowns, tree ranks, feats and the saved run?', 'body').setMaxWidth(c.w - 24))
    new Btn(scene, root, ui, c.left, c.y + c.h - 30, 120, 22, {
      label: 'Cancel',
      onPress: () => {
        opts.setConfirming(false)
        ctx.redraw()
      },
    })
    new Btn(scene, root, ui, c.right - 130, c.y + c.h - 30, 130, 22, {
      label: 'Erase everything',
      variant: 'red',
      onPress: () => {
        void resetSave().then(() => {
          opts.setConfirming(false)
          opts.onReset()
        })
      },
    })
  }
  playModalEnter(scene, root)
}

export function drawConfirm(
  ctx: ScreenCtx,
  o: { title: string; body: string; yes: string; no?: string; danger?: boolean; onYes: () => void; onNo: () => void },
): void {
  const { scene, root, ui } = ctx
  const f = modal(scene, root, ui, { w: 320, h: 122, title: o.title, onClose: o.onNo, dim: 0.5 })
  root.add(txt(scene, f.left, f.top + 4, o.body, 'body').setMaxWidth(f.w - 24))
  new Btn(scene, root, ui, f.left, f.y + f.h - 30, 118, 22, { label: o.no ?? 'Cancel', onPress: o.onNo })
  new Btn(scene, root, ui, f.right - 132, f.y + f.h - 30, 132, 22, {
    label: o.yes,
    variant: o.danger === false ? 'gold' : 'red',
    onPress: o.onYes,
  })
}
