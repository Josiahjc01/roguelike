import Phaser from 'phaser'
import { session } from '../session'

export type Control = {
  x: number
  y: number
  w: number
  h: number
  onPress?: () => void
  onDrag?: (x: number, y: number) => void
  setDown?: (down: boolean) => void
}

export class PointerUi {
  private controls: Control[] = []
  private held = new Map<number, Control>()

  clear(): void {
    this.held.clear()
    this.controls = []
  }

  add(control: Control): void {
    this.controls.push(control)
  }

  down(id: number, x: number, y: number): boolean {
    const control = this.hit(x, y)
    if (!control) return false
    this.held.set(id, control)
    control.setDown?.(true)
    if (control.onDrag) control.onDrag(x, y)
    else {
      control.onPress?.()
      session.bus.emit('onUiClick', {})
    }
    return true
  }

  move(id: number, x: number, y: number): void {
    this.held.get(id)?.onDrag?.(x, y)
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
): Phaser.GameObjects.BitmapText {
  const label = scene.add.bitmapText(Math.round(x), Math.round(y), 'pebble', text.toUpperCase())
  label.setFontSize(size)
  label.setTint(tint)
  return label
}

export function nineSlice(
  scene: Phaser.Scene,
  sourceKey: string,
  outKey: string,
  width: number,
  height: number,
  border: number,
): string {
  if (scene.textures.exists(outKey)) return outKey
  const source = scene.textures.get(sourceKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d')
  if (!ctx) return sourceKey
  ctx.imageSmoothingEnabled = false
  const sw = source.width
  const sh = source.height
  const b = border
  const blit = (sx: number, sy: number, sw0: number, sh0: number, dx: number, dy: number, dw: number, dh: number) => {
    if (sw0 <= 0 || sh0 <= 0 || dw <= 0 || dh <= 0) return
    ctx.drawImage(source, sx, sy, sw0, sh0, dx, dy, dw, dh)
  }
  blit(0, 0, b, b, 0, 0, b, b)
  blit(b, 0, sw - b * 2, b, b, 0, canvas.width - b * 2, b)
  blit(sw - b, 0, b, b, canvas.width - b, 0, b, b)
  blit(0, b, b, sh - b * 2, 0, b, b, canvas.height - b * 2)
  blit(b, b, sw - b * 2, sh - b * 2, b, b, canvas.width - b * 2, canvas.height - b * 2)
  blit(sw - b, b, b, sh - b * 2, canvas.width - b, b, b, canvas.height - b * 2)
  blit(0, sh - b, b, b, 0, canvas.height - b, b, b)
  blit(b, sh - b, sw - b * 2, b, b, canvas.height - b, canvas.width - b * 2, b)
  blit(sw - b, sh - b, b, b, canvas.width - b, canvas.height - b, b, b)
  scene.textures.addCanvas(outKey, canvas)
  if (scene.textures.get(outKey).setFilter) scene.textures.get(outKey).setFilter(Phaser.Textures.FilterMode.NEAREST)
  return outKey
}

export class PixButton {
  readonly image: Phaser.GameObjects.Image
  readonly label: Phaser.GameObjects.BitmapText
  constructor(
    scene: Phaser.Scene,
    readonly x: number,
    readonly y: number,
    readonly w: number,
    readonly h: number,
    text: string,
    tint = 0x3a2418,
  ) {
    const key = nineSlice(scene, 'button', `btn-${w}x${h}`, w, h, 6)
    this.image = scene.add.image(x, y, key).setOrigin(0, 0)
    this.label = inkText(scene, x + w / 2, y + h / 2 - 4, text, 8, tint).setOrigin(0.5, 0.5)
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
    this.label.y = this.y + this.h / 2 - 4 + (down ? 1 : 0)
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
  const source = down ? 'button_down' : 'button'
  return nineSlice(scene, source, `${source}-${w}x${h}`, w, h, 6)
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
