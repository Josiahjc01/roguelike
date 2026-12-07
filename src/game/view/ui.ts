import Phaser from 'phaser'
import { session } from '../session'
import { announce } from './a11y'

export type Control = {
  x: number
  y: number
  w: number
  h: number
  onPress?: () => void
  onDrag?: (x: number, y: number) => void
  setDown?: (down: boolean) => void
  /** Mouse-over highlight (desktop). */
  setHover?: (over: boolean) => void
  /** Swallows taps without a click sound (modal backdrops). */
  silent?: boolean
  /** Screen-reader / focus name for shop rows, Crown Tree nodes, and buttons. */
  label?: string
}

export class PointerUi {
  private controls: Control[] = []
  private held = new Map<number, Control>()
  /** Optional hover handler (mouse move without a press), e.g. the Relic Chamber lift. */
  hover: ((x: number, y: number) => void) | null = null

  private hovered: Control | null = null

  clear(): void {
    this.held.clear()
    this.controls = []
    this.hover = null
    this.hovered = null
  }

  /** Remove the last n controls (closing a modal layer). */
  pop(n: number): void {
    this.controls.splice(Math.max(0, this.controls.length - n), n)
  }

  /** Number of registered controls (for layered modals). */
  get size(): number {
    return this.controls.length
  }

  /** Drop controls back to a previous size (closing a layered modal). */
  truncate(size: number): void {
    this.controls.length = Math.min(this.controls.length, Math.max(0, size))
  }

  add(control: Control): void {
    this.controls.push(control)
  }

  down(id: number, x: number, y: number): boolean {
    const control = this.hit(x, y)
    if (!control) return false
    this.held.set(id, control)
    control.setDown?.(true)
    if (control.label) announce(control.label)
    if (control.onDrag) control.onDrag(x, y)
    else {
      control.onPress?.()
      if (!control.silent && control.onPress) session.bus.emit('onUiClick', {})
    }
    return true
  }

  move(id: number, x: number, y: number): void {
    this.hover?.(x, y)
    this.held.get(id)?.onDrag?.(x, y)
    const over = this.hit(x, y)
    if (over !== this.hovered) {
      if (this.hovered && this.controls.includes(this.hovered)) this.hovered.setHover?.(false)
      this.hovered = over
      over?.setHover?.(true)
      if (over?.label) announce(over.label)
    }
  }

  up(id: number): void {
    const control = this.held.get(id)
    if (!control) return
    this.held.delete(id)
    control.setDown?.(false)
  }

  private hit(x: number, y: number): Control | null {
    for (let i = this.controls.length - 1; i >= 0; i--) {
      const control = this.controls[i]
      if (x >= control.x && y >= control.y && x < control.x + control.w && y < control.y + control.h) return control
    }
    return null
  }
}

export function inkText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size = 8,
  tint = 0x3a2418,
): Phaser.GameObjects.Text {
  const useInk = tint === INK
  const colorNum = useInk ? 0x5a3a28 : tint === CREAM || tint === LIGHT ? 0xf8f0da : tint
  const colorHex = `#${colorNum.toString(16).padStart(6, '0')}`
  const pxSize = size >= 16 ? 14 : Math.max(7, Math.round(size))
  const label = scene.add.text(Math.round(x), Math.round(y), text, {
    fontFamily: '"Silkscreen", "Courier New", monospace',
    fontSize: `${pxSize}px`,
    fontStyle: useInk ? 'normal' : 'bold',
    color: colorHex,
    stroke: useInk ? undefined : '#2a1a14',
    strokeThickness: useInk ? 0 : 2,
    resolution: 1,
  })
  if (!useInk) label.setShadow(1, 1, '#2a1a14', 0.85, false, true)
  const origSetTint = label.setTint.bind(label)
  label.setTint = ((c: number) => {
    label.setColor(`#${c.toString(16).padStart(6, '0')}`)
    return origSetTint(c)
  }) as typeof label.setTint
  return label
}

export const INK = 0x3a2418 // sentinel: 'parchment ink' (rendered as warm brown #5a3a28)
export const CREAM = 0xffffff
const LIGHT = 0xfff6dc

/** Accepts a plain texture key or an "atlas:frame" key (e.g. "ui_kit2:btn_wide_normal"). */
function sourceRect(scene: Phaser.Scene, sourceKey: string): { img: CanvasImageSource; x: number; y: number; w: number; h: number } {
  const [key, frameName] = sourceKey.includes(':') ? sourceKey.split(':') : [sourceKey, undefined]
  const frame = scene.textures.getFrame(key, frameName)
  const img = frame.source.image as CanvasImageSource
  return { img, x: frame.cutX, y: frame.cutY, w: frame.cutWidth, h: frame.cutHeight }
}

/** ui_kit2 frame + its authored slice borders. */
export const KIT = {
  panel: { key: 'ui_kit2:panel_screen_wood', l: 10, r: 10, t: 10, b: 10 },
  card: { key: 'ui_kit2:card_inset', l: 4, r: 4, t: 4, b: 4 },
  hud: { key: 'relic_frames:hud_strip', l: 8, r: 8, t: 5, b: 5 },
  sq: { key: 'ui_kit2:btn_sq_normal', l: 5, r: 5, t: 6, b: 5 },
  sqOff: { key: 'ui_kit2:btn_sq_disabled', l: 5, r: 5, t: 6, b: 5 },
  sqGold: { key: 'ui_kit2:card_inset_selected', l: 4, r: 4, t: 4, b: 4 },
  btn: { key: 'ui_kit2:btn_wide_normal', l: 6, r: 6, t: 6, b: 5 },
  btnDown: { key: 'ui_kit2:btn_wide_pressed', l: 6, r: 6, t: 6, b: 5 },
} as const

export function kitSlice(
  scene: Phaser.Scene,
  part: { key: string; l: number; r: number; t: number; b: number },
  outKey: string,
  width: number,
  height: number,
): string {
  return nineSliceLRTB(scene, part.key, outKey, width, height, part.l, part.r, part.t, part.b)
}

export function nineSlice(
  scene: Phaser.Scene,
  sourceKey: string,
  outKey: string,
  width: number,
  height: number,
  border: number,
): string {
  return nineSliceLRTB(scene, sourceKey, outKey, width, height, border, border, border, border)
}

function nineSliceLRTB(
  scene: Phaser.Scene,
  sourceKey: string,
  outKey: string,
  width: number,
  height: number,
  l: number,
  r: number,
  t: number,
  b: number,
): string {
  if (scene.textures.exists(outKey)) return outKey
  const src = sourceRect(scene, sourceKey)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) return sourceKey
  ctx.imageSmoothingEnabled = false
  const W = canvas.width
  const H = canvas.height
  const sw = src.w
  const sh = src.h
  const blit = (sx: number, sy: number, sw0: number, sh0: number, dx: number, dy: number, dw: number, dh: number) => {
    if (sw0 <= 0 || sh0 <= 0 || dw <= 0 || dh <= 0) return
    ctx.drawImage(src.img, src.x + sx, src.y + sy, sw0, sh0, dx, dy, dw, dh)
  }
  const mw = sw - l - r
  const mh = sh - t - b
  blit(0, 0, l, t, 0, 0, l, t)
  blit(l, 0, mw, t, l, 0, W - l - r, t)
  blit(sw - r, 0, r, t, W - r, 0, r, t)
  blit(0, t, l, mh, 0, t, l, H - t - b)
  blit(l, t, mw, mh, l, t, W - l - r, H - t - b)
  blit(sw - r, t, r, mh, W - r, t, r, H - t - b)
  blit(0, sh - b, l, b, 0, H - b, l, b)
  blit(l, sh - b, mw, b, l, H - b, W - l - r, b)
  blit(sw - r, sh - b, r, b, W - r, H - b, r, b)
  scene.textures.addCanvas(outKey, canvas)
  if (scene.textures.get(outKey).setFilter) scene.textures.get(outKey).setFilter(Phaser.Textures.FilterMode.NEAREST)
  return outKey
}

export class PixButton {
  readonly image: Phaser.GameObjects.Image
  readonly label: Phaser.GameObjects.Text
  constructor(
    scene: Phaser.Scene,
    readonly x: number,
    readonly y: number,
    readonly w: number,
    readonly h: number,
    text: string,
    tint = CREAM,
  ) {
    const key = kitSlice(scene, KIT.btn, `kbtn-${w}x${h}`, w, h)
    this.image = scene.add.image(x, y, key).setOrigin(0, 0)
    this.label = inkText(scene, x + w / 2, y + h / 2 - 1, text, 8, tint === INK ? CREAM : tint).setOrigin(0.5, 0.5)
  }

  setText(text: string): void {
    this.label.setText(text.toUpperCase())
  }

  setVisible(visible: boolean): void {
    this.image.setVisible(visible)
    this.label.setVisible(visible)
  }

  setDown(down: boolean): void {
    if (!this.image.scene) return
    this.label.y = this.y + this.h / 2 - 1 + (down ? 2 : 0)
    this.image.setTexture(down ? nineExisting(this.image.scene, this.w, this.h, true) : nineExisting(this.image.scene, this.w, this.h, false))
  }

  control(onPress: () => void): Control {
    return {
      x: this.x,
      y: this.y,
      w: this.w,
      h: this.h,
      onPress,
      setDown: (down) => this.setDown(down),
    }
  }
}

function nineExisting(scene: Phaser.Scene, w: number, h: number, down: boolean): string {
  return down ? kitSlice(scene, KIT.btnDown, `kbtnd-${w}x${h}`, w, h) : kitSlice(scene, KIT.btn, `kbtn-${w}x${h}`, w, h)
}

export function slider(x: number, y: number, w: number, set: (value: number) => void): Control {
  return {
    x,
    y,
    w,
    h: 22,
    onDrag: (px) => {
      const next = Math.max(0, Math.min(1, (px - x) / w))
      set(Math.round(next * 20) / 20)
    },
    onPress: () => {
      /* drag handles the value */
    },
  }
}

void slider
