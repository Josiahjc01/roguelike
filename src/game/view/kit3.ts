import Phaser from 'phaser'
import { session } from '../session'
import {
  BITMAP_UI_CAP_H,
  BITMAP_UI_DISPLAY_SIZE,
  sanitizeBitmapUiText,
  type BitmapUiStyle,
} from './bitmapUiText'
import { adaptBitmapAsHighResText, toColorHex } from './highResTextAdapt'
import { enterOverlay, prefersReducedMotion } from './motion'
import { C, INK } from './theme'
import { kitSlice, type Control, type PointerUi } from './ui'

export { adaptBitmapAsHighResText } from './highResTextAdapt'
export {
  BITMAP_UI_CAP_H,
  BITMAP_UI_DISPLAY_SIZE,
  FONT_DAMAGE_SIZE,
  FONT_UI_SIZE,
  FONT_UI_TITLE_DISPLAY,
  FONT_UI_TITLE_SIZE,
  sanitizeBitmapUiText,
} from './bitmapUiText'

export { C, INK, LAYOUT, CHROME, hex, CSS_VARS } from './theme'

type Part = { key: string; l: number; r: number; t: number; b: number }

/** ui_kit3 nine-slice borders (mirrors ui_kit3.json meta.slices). */
const P3: Record<string, Part> = {}
const SLICES: Record<string, [number, number, number, number]> = {
  modal: [6, 6, 6, 6],
  card: [3, 3, 3, 3],
  tab_on: [5, 5, 5, 2],
  tab_off: [5, 5, 5, 2],
  tile_norm: [4, 4, 4, 4],
  tile_gold: [4, 4, 4, 4],
  tile_lock: [4, 4, 4, 4],
  tile_dark: [4, 4, 4, 4],
  badge: [3, 3, 3, 3],
  sq_normal: [5, 5, 5, 5],
  sq_hover: [5, 5, 5, 5],
  sq_pressed: [5, 5, 5, 5],
  scroll_track: [2, 2, 3, 3],
  scroll_thumb: [2, 2, 3, 3],
  wood_bar: [6, 6, 5, 5],
  wood_frame: [6, 6, 6, 6],
  slot_normal: [5, 5, 5, 5],
  slot_ready: [5, 5, 5, 5],
  slot_press: [5, 5, 5, 5],
  bar_track: [3, 3, 3, 3],
  bar_fill_red: [1, 1, 2, 2],
  bar_fill_teal: [1, 1, 2, 2],
  bar_fill_gold: [1, 1, 2, 2],
  bar_fill_green: [1, 1, 2, 2],
}
for (const [name, [l, r, t, b]] of Object.entries(SLICES)) P3[name] = { key: `ui_kit3:${name}`, l, r, t, b }
// Art #5 Design-gap chrome (art_code_wiring.json → design_gap_art).
// Art tip `8d5970a` ships true frame sizes (no padded 64×48 cells).
P3.frame_riveted = { key: 'frame_riveted:frame_riveted', l: 12, r: 12, t: 12, b: 12 }
P3.modal_riveted = { key: 'chrome_still:modal_riveted', l: 7, r: 7, t: 7, b: 7 }
P3.wood_bar_rivets = { key: 'chrome_still:wood_bar_rivets', l: 8, r: 8, t: 2, b: 2 }
P3.stat_tile_riveted = { key: 'chrome_still:stat_tile_riveted', l: 4, r: 4, t: 4, b: 4 }

/** Prefer Art riveted chrome when atlases are loaded; else kit3 `modal` / `wood_bar`. */
export function chromeNine(scene: Phaser.Scene, kind: 'modal' | 'wood_bar' | 'tile', w: number, h: number): string {
  // Prefer standalone 48×48 hatched frame (still 02) over chrome_still's smaller modal_riveted.
  if (kind === 'modal' && scene.textures.exists('frame_riveted')) {
    return nine(scene, 'frame_riveted', w, h)
  }
  if (kind === 'modal' && scene.textures.exists('chrome_still') && scene.textures.get('chrome_still').has('modal_riveted')) {
    return nine(scene, 'modal_riveted', w, h)
  }
  if (kind === 'wood_bar' && scene.textures.exists('chrome_still') && scene.textures.get('chrome_still').has('wood_bar_rivets')) {
    return nine(scene, 'wood_bar_rivets', w, h)
  }
  if (kind === 'tile' && scene.textures.exists('chrome_still') && scene.textures.get('chrome_still').has('stat_tile_riveted')) {
    return nine(scene, 'stat_tile_riveted', w, h)
  }
  return nine(scene, kind === 'wood_bar' ? 'wood_bar' : kind === 'tile' ? 'tile_norm' : 'modal', w, h)
}

/** ui_kit2 wide buttons (meta.codeKeyMapping): brown / gold / grey / red. */
const BTN: Record<BtnVariant, { normal: string; hover: string; pressed: string }> = {
  brown: { normal: 'btn_wide_normal', hover: 'btn_wide_hover', pressed: 'btn_wide_pressed' },
  gold: { normal: 'btn_wide_gold_normal', hover: 'btn_wide_gold_hover', pressed: 'btn_wide_gold_pressed' },
  grey: { normal: 'btn_wide_disabled', hover: 'btn_wide_disabled', pressed: 'btn_wide_disabled' },
  red: { normal: 'btn_wide_red_normal', hover: 'btn_wide_red_hover', pressed: 'btn_wide_red_pressed' },
}

export type BtnVariant = 'brown' | 'gold' | 'grey' | 'red'
export type IconRef = { key: string; frame: string }

export function nine(scene: Phaser.Scene, name: string, w: number, h: number): string {
  const part = P3[name]
  return kitSlice(scene, part, `k3-${name}-${Math.round(w)}x${Math.round(h)}`, w, h)
}

function btnTex(scene: Phaser.Scene, frame: string, w: number, h: number): string {
  return kitSlice(scene, { key: `ui_kit2:${frame}`, l: 6, r: 6, t: 6, b: 5 }, `k2-${frame}-${w}x${h}`, w, h)
}

// ------------------------------------------------------------------ text

export type TextStyle = BitmapUiStyle

/** Visual cap height (px) of each style, for vertical centring. */
export const CAP_H: Record<TextStyle, number> = { ...BITMAP_UI_CAP_H }

/**
 * Tapkeep UI pixel font (tools/art/font_ui.py): mixed case, 1px letter gaps, integer sizes only.
 * body: regular strokes in warm ink. bold: baked heavier strokes for names/buttons.
 * title: bold + baked dark outline at exact 2× (fill tinted light brown). light: bold cream on wood.
 * Always draw at native BMFont size (or 2× title) — fractional sizes half-erase glyphs.
 */
export type HighResText = Phaser.GameObjects.Text & {
  setMaxWidth: (w: number) => HighResText
  setCenterAlign: () => HighResText
}

function bitmapFontKey(style: TextStyle): string | null {
  if (style === 'title') return 'font_ui_title'
  if (style === 'body') return 'font_ui'
  return 'font_ui_bold'
}

/**
 * Prefer authored bitmap UI fonts (nearest, integer sizes) so text stays crisp at 1×–4×.
 * Falls back to Silkscreen canvas text only when the bitmap pack is missing.
 */
export function txt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: TextStyle = 'body',
  tint?: number,
): HighResText {
  const sanitized = sanitizeBitmapUiText(text)
  const display = style === 'title' ? sanitized.toUpperCase() : sanitized
  const colorNum = tint ?? (style === 'title' ? 0xf2bc42 : INK[style])
  const fontKey = bitmapFontKey(style)
  const size = BITMAP_UI_DISPLAY_SIZE[style]
  if (fontKey && scene.cache.bitmapFont.exists(fontKey)) {
    const bt = scene.add.bitmapText(Math.round(x), Math.round(y), fontKey, display, size)
    bt.setTint(colorNum)
    const origSetText = bt.setText.bind(bt)
    bt.setText = ((value: string | string[]) => {
      const next = typeof value === 'string' ? sanitizeBitmapUiText(value) : value.map(sanitizeBitmapUiText)
      return origSetText(next)
    }) as typeof bt.setText
    return adaptBitmapAsHighResText(bt, colorNum) as unknown as HighResText
  }
  const colorHex = toColorHex(colorNum)
  const label = scene.add.text(Math.round(x), Math.round(y), display, {
    fontFamily: '"Silkscreen", "Courier New", monospace',
    fontSize: `${size}px`,
    fontStyle: style === 'body' ? 'normal' : 'bold',
    color: colorHex,
    stroke: style === 'title' || style === 'light' ? '#2a1a14' : undefined,
    strokeThickness: style === 'title' ? 3 : style === 'light' ? 2 : 0,
    // resolution 1 + roundPixels keeps canvas glyphs on the pixel grid (avoids soft stretch).
    resolution: 1,
    lineSpacing: 2,
  }) as HighResText
  if (style === 'title') label.setShadow(0, 2, '#2a1a14', 0.9, true, true)
  else if (style === 'light') label.setShadow(1, 1, '#2a1a14', 0.9, false, true)
  label.setCenterAlign = () => {
    label.setAlign('center')
    return label
  }
  label.setMaxWidth = (w: number) => {
    label.setWordWrapWidth(w, false)
    return label
  }
  const origSetTint = label.setTint.bind(label)
  label.setTint = ((c: number) => {
    label.setColor(toColorHex(c))
    return origSetTint(c)
  }) as typeof label.setTint
  return label
}

// ------------------------------------------------------------------ buttons

export type BtnOptions = {
  label?: string
  icon?: IconRef | null
  variant?: BtnVariant
  onPress?: () => void
  /** Small cream label under/next to the icon (e.g. quick-buy cost). */
  textStyle?: TextStyle
  /** Optional screen-reader name; defaults to visible label. */
  a11y?: string
}

/** Wood/gold/grey/red pixel button with hover + press states. */
export class Btn {
  readonly image: Phaser.GameObjects.Image
  readonly parts: Phaser.GameObjects.GameObject[] = []
  private label: HighResText | null = null
  private iconImg: Phaser.GameObjects.Image | null = null
  private variant: BtnVariant
  private down = false
  private a11y = ''

  constructor(
    private scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    ui: PointerUi | null,
    readonly x: number,
    readonly y: number,
    readonly w: number,
    readonly h: number,
    opts: BtnOptions,
  ) {
    this.variant = opts.variant ?? 'brown'
    this.a11y = opts.a11y ?? opts.label ?? ''
    this.image = scene.add.image(x, y, btnTex(scene, BTN[this.variant].normal, w, h)).setOrigin(0, 0)
    this.parts.push(this.image)
    const hasIcon = Boolean(opts.icon)
    let contentW = 0
    if (opts.label) {
      const style: TextStyle = opts.textStyle ?? (this.variant === 'gold' ? 'bold' : 'light')
      this.label = txt(scene, 0, 0, opts.label, style, this.variant === 'gold' ? C.woodDark : undefined)
      contentW += this.label.width
    }
    if (hasIcon) contentW += 16 + (opts.label ? 2 : 0)
    let cx = Math.round(x + (w - contentW) / 2)
    if (opts.icon) {
      this.iconImg = scene.add.image(cx, Math.round(y + h / 2 - 8), opts.icon.key, opts.icon.frame).setOrigin(0, 0)
      this.parts.push(this.iconImg)
      cx += 18
    }
    if (this.label) {
      this.label.setOrigin(0, 0.5).setPosition(cx, Math.round(y + h / 2))
      if (this.variant === 'grey') this.label.setAlpha(0.75)
      this.parts.push(this.label)
    }
    parent.add(this.parts)
    if (ui && opts.onPress) ui.add(this.control(opts.onPress))
  }

  control(onPress: () => void): Control {
    return {
      x: this.x,
      y: this.y,
      w: this.w,
      h: this.h,
      onPress,
      label: this.a11y || undefined,
      setDown: (d) => this.setDown(d),
      setHover: (o) => this.setHover(o),
    }
  }

  private setDown(down: boolean): void {
    if (!this.image.scene) return
    this.down = down
    this.image.setTexture(btnTex(this.scene, down ? BTN[this.variant].pressed : BTN[this.variant].normal, this.w, this.h))
    // Push-in: content shifts down 2px and the plate squashes while held.
    const dy = down ? 2 : 0
    if (this.label) this.label.y = Math.round(this.y + this.h / 2) + dy
    if (this.iconImg) this.iconImg.y = Math.round(this.y + this.h / 2 - 8) + dy
    if (down && !prefersReducedMotion()) {
      this.image.setScale(0.98, 0.9)
      this.image.y = this.y + 1
      this.scene.tweens.killTweensOf(this.image)
      this.scene.tweens.add({
        targets: this.image,
        scaleX: 0.98,
        scaleY: 0.9,
        duration: 40,
        ease: 'Quad.easeOut',
      })
    } else if (!down) {
      this.image.y = this.y
      if (!prefersReducedMotion()) {
        this.scene.tweens.killTweensOf(this.image)
        this.scene.tweens.add({
          targets: this.image,
          scaleX: 1,
          scaleY: 1,
          duration: 100,
          ease: 'Back.easeOut',
        })
      } else {
        this.image.setScale(1, 1)
      }
    }
  }

  private setHover(over: boolean): void {
    if (!this.image.scene || this.down) return
    // Cohesion §4: skip hover flourish when Reduced motion is on.
    if (prefersReducedMotion()) {
      this.image.setTexture(btnTex(this.scene, BTN[this.variant].normal, this.w, this.h))
      this.image.setScale(1)
      return
    }
    this.image.setTexture(btnTex(this.scene, over ? BTN[this.variant].hover : BTN[this.variant].normal, this.w, this.h))
    this.image.setScale(over ? 1.02 : 1)
  }
}

/** Small square wood button with a 16px icon (pause, arrows). */
export function sqButton(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  ui: PointerUi | null,
  x: number,
  y: number,
  size: number,
  icon: IconRef,
  onPress: () => void,
): Control {
  const img = scene.add.image(x, y, nine(scene, 'sq_normal', size, size)).setOrigin(0, 0)
  const ic = scene.add.image(Math.round(x + size / 2 - 8), Math.round(y + size / 2 - 8), icon.key, icon.frame).setOrigin(0, 0)
  parent.add([img, ic])
  const control: Control = {
    x,
    y,
    w: size,
    h: size,
    onPress,
    setDown: (d) => {
      if (!img.scene) return
      img.setTexture(nine(scene, d ? 'sq_pressed' : 'sq_normal', size, size))
      ic.y = Math.round(y + size / 2 - 8) + (d ? 1 : 0)
    },
    setHover: (o) => {
      if (!img.scene || prefersReducedMotion()) return
      img.setTexture(nine(scene, o ? 'sq_hover' : 'sq_normal', size, size))
    },
  }
  ui?.add(control)
  return control
}

export function closeButton(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, ui: PointerUi, x: number, y: number, onPress: () => void): void {
  const bg = scene.add.rectangle(x, y, 16, 16, 0xb83228).setOrigin(0, 0).setStrokeStyle(1, C.outline)
  const hi = scene.add.rectangle(x + 1, y + 1, 14, 2, 0xdc5244).setOrigin(0, 0)
  const glyph = txt(scene, x + 8, y + 8, 'X', 'light').setOrigin(0.5, 0.5)
  parent.add([bg, hi, glyph])
  ui.add({
    x: x - 2,
    y: y - 2,
    w: 20,
    h: 20,
    onPress,
    setDown: (d) => {
      if (!bg.scene) return
      bg.setFillStyle(d ? 0x8a221a : 0xb83228)
      glyph.y = d ? y + 9 : y + 8
    },
    setHover: (o) => {
      if (!bg.scene || prefersReducedMotion()) return
      bg.setFillStyle(o ? 0xd23e32 : 0xb83228)
    },
  })
}

// ------------------------------------------------------------------ modal

export type ModalOptions = {
  x?: number
  y?: number
  w: number
  h: number
  title: string
  onClose?: () => void
  dim?: number
  /** Folder tabs above the panel's top-left. */
  tabs?: Array<{ id: string; icon: IconRef; label?: string }>
  activeTab?: string
  onTab?: (id: string) => void
}

export type ModalFrame = { x: number; y: number; w: number; h: number; top: number; left: number; right: number; bottom: number }

/** Cream parchment modal: dim backdrop, drop shadow, chunky title + divider, close X, optional folder tabs. */
export function modal(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, o: ModalOptions): ModalFrame {
  const x = Math.round(o.x ?? (640 - o.w) / 2)
  const y = Math.round(o.y ?? (360 - o.h) / 2)
  const start = root.length
  if (o.dim !== 0) root.add(scene.add.rectangle(0, 0, 640, 360, C.night, o.dim ?? 0.45).setOrigin(0, 0))
  ui.add({ x: 0, y: 0, w: 640, h: 360, silent: true })
  const labeled = Boolean(o.tabs?.some((t) => t.label))
  const tabW = labeled ? 56 : 34
  const tabH = labeled ? 28 : 18
  const drawTab = (tab: { id: string; icon: IconRef; label?: string }, i: number, active: boolean) => {
    const tx = x + 8 + i * (tabW + 2)
    const ty = y - (active ? tabH - 1 : tabH - 3)
    const img = scene.add.image(tx, ty, nine(scene, active ? 'tab_on' : 'tab_off', tabW, active ? tabH + 2 : tabH)).setOrigin(0, 0)
    const ic = scene.add.image(tx + 4, ty + 2, tab.icon.key, tab.icon.frame).setOrigin(0, 0)
    if (!active) ic.setAlpha(0.8)
    root.add([img, ic])
    if (tab.label) {
      // tab_on is parchment (dark ink); tab_off is dark wood (cream ink).
      const cap = txt(scene, tx + 22, ty + 7, tab.label, 'bold', active ? C.woodDark : C.cream)
      root.add(cap)
    }
    ui.add({
      x: tx,
      y: ty,
      w: tabW,
      h: tabH + 2,
      label: tab.label ?? tab.id,
      onPress: () => o.onTab?.(tab.id),
    })
  }
  // Panel first, then ALL tabs on top so inactive labels are not buried under parchment.
  root.add(scene.add.rectangle(x + 3, y + 3, o.w, o.h, C.outline, 0.35).setOrigin(0, 0))
  // Design LAYOUT.modal.border ~8 / Art frame_riveted 12-slice when available
  root.add(scene.add.image(x, y, chromeNine(scene, 'modal', o.w, o.h)).setOrigin(0, 0))
  ui.add({ x, y, w: o.w, h: o.h, silent: true })
  o.tabs?.forEach((tab, i) => {
    if (tab.id !== o.activeTab) drawTab(tab, i, false)
  })
  o.tabs?.forEach((tab, i) => {
    if (tab.id === o.activeTab) drawTab(tab, i, true)
  })
  // Title draws at exact 2× native (22px); keep divider clear of glyph descenders/outline.
  const title = txt(scene, x + 12, y + 6, o.title, 'title')
  root.add(title)
  divider(scene, root, x + 10, y + 34, o.w - 20)
  if (o.onClose) closeButton(scene, root, ui, x + o.w - 22, y + 8, o.onClose)
  root.setData('modalEnterFrom', start)
  return { x, y, w: o.w, h: o.h, top: y + 40, left: x + 12, right: x + o.w - 12, bottom: y + o.h - 8 }
}

/** Play open animation for the modal last started via `modal()`. Call after body content is added. */
export function playModalEnter(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  opts?: { durationMs?: number; fromY?: number; fromScale?: number },
): void {
  const from = root.getData('modalEnterFrom') as number | undefined
  root.setData('modalEnterFrom', undefined)
  if (from === undefined) {
    enterOverlay(scene, root, opts)
    return
  }
  const kids = root.list.slice(from) as Phaser.GameObjects.GameObject[]
  if (kids.length === 0) return
  const wrap = scene.add.container(0, 0)
  for (const kid of kids) {
    root.remove(kid, false)
    wrap.add(kid)
  }
  root.add(wrap)
  enterOverlay(scene, wrap, opts)
}

export function divider(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, w: number, color: number = C.woodLight): void {
  root.add(scene.add.rectangle(x, y, w, 1, color).setOrigin(0, 0))
  root.add(scene.add.rectangle(x, y + 1, w, 1, C.cream).setOrigin(0, 0))
}

export function hline(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, w: number, color: number = C.parchShadow): void {
  root.add(scene.add.rectangle(x, y, w, 1, color).setOrigin(0, 0))
}

// ------------------------------------------------------------------ pieces

export function iconTile(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
  icon: IconRef | null,
  kind: 'norm' | 'gold' | 'lock' | 'dark' = 'norm',
  size = 22,
  silhouette?: number,
): Phaser.GameObjects.Image | null {
  root.add(scene.add.image(x, y, nine(scene, `tile_${kind}`, size, size)).setOrigin(0, 0))
  if (!icon) return null
  const img = scene.add.image(x + size / 2, y + size / 2, icon.key, icon.frame).setOrigin(0.5, 0.5)
  if (silhouette !== undefined) img.setTintFill(silhouette)
  root.add(img)
  return img
}

/** Level pips: up to 10 squares; for long tracks each pip stands for max/10 levels. */
export function pips(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, level: number, max: number, slots = 10): number {
  const n = Math.min(slots, Math.max(1, max))
  const per = max / n
  const filled = level >= max ? n : Math.floor(level / per)
  for (let i = 0; i < n; i++) {
    const frame = level >= max ? 'pip_gold' : i < filled ? 'pip_on' : 'pip_off'
    root.add(scene.add.image(x + i * 6, y, 'ui_kit3', frame).setOrigin(0, 0))
  }
  return n * 6
}

export function badge(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, text: string): number {
  const label = txt(scene, 0, 0, text, 'light')
  const w = label.width + 10
  const h = 16
  root.add(scene.add.image(x, y, nine(scene, 'badge', w, h)).setOrigin(0, 0))
  label.setOrigin(0.5, 0.5).setPosition(Math.round(x + w / 2), Math.round(y + h / 2))
  root.add(label)
  return w
}

export function bar(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  kind: 'red' | 'teal' | 'gold' | 'green' = 'red',
): void {
  root.add(scene.add.image(x, y, nine(scene, 'bar_track', w, h)).setOrigin(0, 0))
  const fw = Math.round((w - 2) * Math.max(0, Math.min(1, ratio)))
  if (fw >= 2) root.add(scene.add.image(x + 1, y + 1, nine(scene, `bar_fill_${kind}`, fw, h - 2)).setOrigin(0, 0))
  if (kind === 'teal' && fw > 8) {
    for (let sx = x + 6; sx < x + fw - 2; sx += 13) {
      root.add(scene.add.image(sx, y + Math.floor(h / 2) - 1 + ((sx / 13) % 2 === 0 ? -1 : 0), 'ui_kit3', 'sparkle').setOrigin(0, 0))
    }
  }
}

export function card(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number): void {
  root.add(scene.add.image(x, y, nine(scene, 'card', w, h)).setOrigin(0, 0))
}

/** Framed icon + CAPS label + value (Stats modal cell). */
export function statCell(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
  icon: IconRef,
  label: string,
  value: string,
): HighResText {
  iconTile(scene, root, x, y, icon, 'norm', 22)
  root.add(txt(scene, x + 27, y + 1, label.toUpperCase(), 'body', C.woodMid))
  const v = txt(scene, x + 27, y + 10, value, 'bold')
  root.add(v)
  return v
}

// ------------------------------------------------------------------ list rows

export type RowSpec = {
  icon: IconRef | null
  name: string
  level?: number
  max?: number
  effect?: string
  sub?: string
  badge?: string
  price?: { text: string; icon?: IconRef | null; variant: BtnVariant }
  onBuy?: () => void
  tile?: 'norm' | 'gold' | 'lock' | 'dark'
  silhouette?: number
  /** Optional pin control for quick-buy favorites. */
  pinned?: boolean
  onPin?: () => void
  a11y?: string
}

export const ROW_H = 30

/** One shop/lab row: icon tile, underlined bold name, pips, effect, optional wave badge, wide price button. */
export function row(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, x: number, y: number, w: number, spec: RowSpec): void {
  iconTile(scene, root, x, y + 3, spec.icon, spec.tile ?? 'norm', 24, spec.silhouette)
  const name = txt(scene, x + 30, y + 3, spec.name, 'bold')
  root.add(name)
  root.add(scene.add.rectangle(x + 30, y + 15, Math.min(name.width, 150), 1, C.woodLight).setOrigin(0, 0))
  if (spec.max !== undefined && spec.level !== undefined) {
    const pw = pips(scene, root, x + 30, y + 19, spec.level, spec.max)
    root.add(txt(scene, x + 32 + pw, y + 17, `${spec.level}/${spec.max}`, 'body', C.woodMid))
  } else if (spec.sub) {
    root.add(txt(scene, x + 30, y + 17, spec.sub, 'body', C.woodMid))
  }
  const priceW = spec.price ? 74 : 0
  const pinW = spec.onPin ? 18 : 0
  const priceX = x + w - priceW
  let badgeW = 0
  if (spec.badge) {
    const bw = txt(scene, -100, -100, spec.badge, 'light')
    badgeW = bw.width + 10
    bw.destroy()
    badge(scene, root, priceX - pinW - badgeW - 6, y + 8, spec.badge)
  }
  // Skip effect text only for lock/Need pills (they share the effect column). Offer/wave badges sit by the price.
  const badgeBlocksEffect = Boolean(spec.badge && /^Need\b/i.test(spec.badge))
  if (spec.effect && !badgeBlocksEffect) {
    const fx = x + 30 + 158
    const ew = Math.max(40, priceX - pinW - badgeW - 8 - fx)
    const eff = txt(scene, fx + ew / 2, y + 10, spec.effect, 'bold', C.woodMid).setOrigin(0.5, 0)
    if (eff.width > ew) eff.setMaxWidth(ew)
    root.add(eff)
  }
  if (spec.onPin) {
    const pinX = priceX - 18
    if (spec.pinned && scene.textures.exists('ui_kit3') && scene.textures.get('ui_kit3').has('sparkle')) {
      root.add(scene.add.image(pinX + 8, y + 14, 'ui_kit3', 'sparkle').setOrigin(0.5, 0.5))
    } else {
      root.add(txt(scene, pinX + 8, y + 14, '*', 'bold', spec.pinned ? C.gold : C.woodMid).setOrigin(0.5, 0.5))
    }
    ui.add({
      x: pinX,
      y: y + 4,
      w: 16,
      h: 20,
      label: `${spec.pinned ? 'Unpin' : 'Pin'} ${spec.name}`,
      onPress: spec.onPin,
    })
  }
  if (spec.price) {
    new Btn(scene, root, ui, priceX, y + 5, priceW, 20, {
      label: spec.price.text,
      icon: spec.price.icon ?? null,
      variant: spec.price.variant,
      onPress: spec.onBuy,
      a11y: spec.a11y ?? `Buy ${spec.name} for ${spec.price.text}`,
    })
  }
  hline(scene, root, x, y + ROW_H - 1, w)
}

// ------------------------------------------------------------------ scrolling list

const scrollOffsets = new Map<string, number>()

export function resetScroll(id?: string): void {
  if (id) scrollOffsets.delete(id)
  else scrollOffsets.clear()
}

/**
 * A clipped list: renders only rows that fit in h (offset by whole rows), with a slim scrollbar,
 * mouse-wheel and drag scrolling. Re-renders itself into its own container.
 */
export function scrollList(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  ui: PointerUi,
  o: { id: string; x: number; y: number; w: number; h: number; rowH: number; count: number; render: (i: number, y: number, c: Phaser.GameObjects.Container) => void },
): void {
  const container = scene.add.container(0, 0)
  root.add(container)
  const visible = Math.max(1, Math.floor(o.h / o.rowH))
  const maxOffset = Math.max(0, o.count - visible)
  const base = ui.size
  const draw = () => {
    container.removeAll(true)
    ui.truncate(base)
    const offset = Math.max(0, Math.min(maxOffset, scrollOffsets.get(o.id) ?? 0))
    scrollOffsets.set(o.id, offset)
    for (let i = offset; i < Math.min(o.count, offset + visible); i++) o.render(i, o.y + (i - offset) * o.rowH, container)
    if (maxOffset > 0) {
      const tx = o.x + o.w + 4
      container.add(scene.add.image(tx, o.y, nine(scene, 'scroll_track', 6, visible * o.rowH)).setOrigin(0, 0))
      const trackH = visible * o.rowH
      const thumbH = Math.max(14, Math.round((trackH * visible) / o.count))
      const ty = o.y + Math.round(((trackH - thumbH) * offset) / maxOffset)
      container.add(scene.add.image(tx, ty, nine(scene, 'scroll_thumb', 6, thumbH)).setOrigin(0, 0))
      ui.add({
        x: tx - 3,
        y: o.y,
        w: 12,
        h: trackH,
        onDrag: (_px, py) => {
          const next = Math.round(((py - o.y - thumbH / 2) / Math.max(1, trackH - thumbH)) * maxOffset)
          if (next !== scrollOffsets.get(o.id)) {
            scrollOffsets.set(o.id, Math.max(0, Math.min(maxOffset, next)))
            draw()
          }
        },
      })
    }
  }
  draw()
  session.wheel = (dy) => {
    if (!container.scene) return
    const cur = scrollOffsets.get(o.id) ?? 0
    const next = Math.max(0, Math.min(maxOffset, cur + (dy > 0 ? 1 : -1)))
    if (next !== cur) {
      scrollOffsets.set(o.id, next)
      draw()
    }
  }
}

// ------------------------------------------------------------------ toggles + sliders (ui_kit2)

export function slider(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  ui: PointerUi,
  x: number,
  y: number,
  w: number,
  value: number,
  onChange: (v: number) => void,
  opts?: { liveLabel?: HighResText; format?: (v: number) => string },
): void {
  const stillChrome = scene.textures.exists('chrome_still') && scene.textures.get('chrome_still').has('slider_knob_notched')
  const knobW = stillChrome ? 14 : 9
  let current = value
  let fill: Phaser.GameObjects.Rectangle | Phaser.GameObjects.Image | null = null

  const placeKnob = (v: number) => Math.round(x + (w - knobW) * v)

  if (stillChrome) {
    const track = kitSlice(scene, { key: 'chrome_still:slider_track_gold', l: 8, r: 8, t: 0, b: 0 }, `chrome-slider-${w}`, w, 6)
    root.add(scene.add.image(x, y + 4, track).setOrigin(0, 0))
    const fillW = Math.round((w - 4) * value)
    fill = scene.add.rectangle(x + 2, y + 5, Math.max(0, fillW), 4, C.gold).setOrigin(0, 0)
    root.add(fill)
    const knob = scene.add.image(placeKnob(value), y, 'chrome_still', 'slider_knob_notched').setOrigin(0, 0)
    root.add(knob)
    const apply = (px: number) => {
      // Smooth continuous value (no 5% quantize while dragging).
      const v = Math.max(0, Math.min(1, (px - x) / w))
      if (Math.abs(v - current) < 0.001) return
      current = v
      knob.x = placeKnob(v)
      const fw = Math.round((w - 4) * v)
      fill?.setDisplaySize(Math.max(0, fw), 4)
      if (opts?.liveLabel) opts.liveLabel.setText(opts.format ? opts.format(v) : `${Math.round(v * 100)}%`)
      onChange(v)
    }
    ui.add({
      x: x - 4,
      y: y - 4,
      w: w + 8,
      h: 22,
      onDrag: apply,
      setDown: (d) => {
        if (!knob.scene || prefersReducedMotion()) return
        knob.setFrame(d ? 'slider_knob_notched_press' : 'slider_knob_notched')
      },
      setHover: (o) => {
        if (!knob.scene || prefersReducedMotion()) return
        knob.setFrame(o ? 'slider_knob_notched_press' : 'slider_knob_notched')
      },
    })
    return
  }
  const track = kitSlice(scene, { key: 'ui_kit2:slider_track', l: 4, r: 4, t: 0, b: 0 }, `k2-slider-${w}`, w, 8)
  root.add(scene.add.image(x, y + 3, track).setOrigin(0, 0))
  const fillW = Math.round((w - 4) * value)
  fill = scene.add.image(x + 2, y + 5, 'ui_kit2', 'slider_fill').setOrigin(0, 0).setDisplaySize(Math.max(0, fillW), 4)
  root.add(fill)
  const knob = scene.add.image(placeKnob(value), y, 'ui_kit2', 'slider_knob_normal').setOrigin(0, 0)
  root.add(knob)
  const apply = (px: number) => {
    const v = Math.max(0, Math.min(1, (px - x) / w))
    if (Math.abs(v - current) < 0.001) return
    current = v
    knob.x = placeKnob(v)
    fill?.setDisplaySize(Math.max(0, Math.round((w - 4) * v)), 4)
    if (opts?.liveLabel) opts.liveLabel.setText(opts.format ? opts.format(v) : `${Math.round(v * 100)}%`)
    onChange(v)
  }
  ui.add({
    x: x - 4,
    y: y - 4,
    w: w + 8,
    h: 22,
    onDrag: apply,
    setHover: (o) => {
      if (!knob.scene || prefersReducedMotion()) return
      knob.setFrame(o ? 'slider_knob_hover' : 'slider_knob_normal')
    },
  })
}

export function toggle(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, x: number, y: number, on: boolean, onChange: (v: boolean) => void): void {
  // ui_kit2 toggle_on is the Design `C.toggleOn` green track (still 04).
  root.add(scene.add.image(x, y, 'ui_kit2', on ? 'toggle_on' : 'toggle_off').setOrigin(0, 0))
  ui.add({ x: x - 2, y: y - 3, w: 28, h: 18, onPress: () => onChange(!on) })
}

export function icon(key: string, frame: string): IconRef {
  return { key, frame }
}

export const I = {
  gold: icon('icons', 'icon_gold'),
  crown: icon('icons', 'icon_crown'),
  heart: icon('icons', 'icon_heart'),
  shield: icon('icons', 'icon_shield'),
  sword: icon('icons', 'icon_sword'),
  crit: icon('icons', 'icon_crit'),
  multitap: icon('icons', 'icon_multitap'),
  autotap: icon('icons', 'icon_autotap'),
  tower: icon('icons', 'icon_archer_tower'),
  repair: icon('icons', 'icon_repair'),
  moat: icon('icons', 'icon_moat'),
  weather: icon('icons', 'icon_weather'),
  terrain: icon('icons', 'icon_terrain'),
  skull: icon('icons', 'icon_skull'),
  flag: icon('icons', 'icon_wave_flag'),
  accuracy: icon('statIcons', 'icon_stat_accuracy'),
  wasted: icon('statIcons', 'icon_stat_wasted_tap'),
  time: icon('statIcons', 'icon_stat_time'),
  trophy: icon('statIcons', 'icon_stat_trophy'),
  gear: icon('ui_kit3', 'icon_gear'),
  door: icon('ui_kit3', 'icon_door'),
  book: icon('ui_kit3', 'icon_book'),
  chest: icon('ui_kit3', 'icon_chest'),
  lock: icon('ui_kit3', 'icon_lock'),
  mug: icon('ui_kit3', 'icon_mug'),
  flask: icon('ui_kit3', 'icon_flask'),
  gem: icon('ui_kit3', 'icon_gem'),
  pause: icon('ui_kit3', 'icon_pause'),
  scroll: icon('ui_kit3', 'icon_scroll'),
  chart: icon('ui_kit3', 'icon_chart'),
  speaker: icon('ui_kit3', 'icon_speaker'),
  note: icon('ui_kit3', 'icon_note'),
  window: icon('ui_kit3', 'icon_window'),
  shake: icon('ui_kit3', 'icon_shake'),
  motion: icon('ui_kit3', 'icon_motion'),
  play: icon('ui_kit3', 'icon_play'),
  tree: icon('ui_kit3', 'icon_tree'),
  back: icon('ui_kit3', 'icon_back'),
  /** Gemini stills pack — Art lane extras (stills 03–06). */
  dice: icon('ui_kit3', 'icon_dice'),
  dicePair: icon('ui_kit3', 'icon_dice_pair'),
  target: icon('ui_kit3', 'icon_target'),
  gateDamage: icon('ui_kit3', 'icon_heart_broken'),
  gateDamageStat: icon('statIcons', 'icon_stat_gate_damage'),
  goldEarned: icon('statIcons', 'icon_stat_gold_earned'),
  /** Art fidelity settings icons (still 04). Fall back via drawSettings if atlas missing. */
  setSpeaker: icon('icons_settings', 'icon_speaker'),
  setSfx: icon('icons_settings', 'icon_sfx'),
  setNote: icon('icons_settings', 'icon_note'),
  setShake: icon('icons_settings', 'icon_shake'),
  setMotion: icon('icons_settings', 'icon_motion'),
  setBurst: icon('icons_settings', 'icon_burst'),
  setHourglass: icon('icons_settings', 'icon_hourglass'),
  setWindow: icon('icons_settings', 'icon_window'),
  setFullscreen: icon('icons_settings', 'icon_fullscreen'),
  setSkull: icon('icons_settings', 'icon_skull_reset'),
}
