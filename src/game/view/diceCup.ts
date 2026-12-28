import type Phaser from 'phaser'
import juice from '../data/juice.json'

/** Display size of the roll cup — wide/tall enough for all four dice in the well. */
export const ROLL_CUP_W = juice.dice?.cupW ?? 112
export const ROLL_CUP_H = juice.dice?.cupH ?? 96
/** Mouth center, measured up from the cup base (origin 0.5, 1). */
export const ROLL_CUP_WELL_FROM_BOTTOM = juice.dice?.cupWellFromBottom ?? 68

export const ROLL_CUP_TEX = 'roll_cup'
export const ROLL_CUP_TEX_B = 'roll_cup_b'
export const ROLL_CUP_LIP_TEX = 'roll_cup_lip'
export const ROLL_CUP_LIP_TEX_B = 'roll_cup_lip_b'

const OUT: RGBA = [42, 26, 20, 255]
const BODY: RGBA = [74, 46, 34, 255]
const MID: RGBA = [110, 70, 48, 255]
const HI: RGBA = [154, 106, 68, 255]
const RIM: RGBA = [200, 146, 92, 255]
const WELL: RGBA = [28, 16, 14, 255]
const WELL2: RGBA = [48, 28, 22, 255]

type RGBA = [number, number, number, number]

/** Paint leather cup frames once so the table cup is a tight sprite, not a cropped atlas cell. */
export function ensureRollCupTextures(scene: Phaser.Scene): void {
  paintCupTexture(scene, ROLL_CUP_TEX, false, false)
  paintCupTexture(scene, ROLL_CUP_TEX_B, true, false)
  paintCupTexture(scene, ROLL_CUP_LIP_TEX, false, true)
  paintCupTexture(scene, ROLL_CUP_LIP_TEX_B, true, true)
}

function paintCupTexture(scene: Phaser.Scene, key: string, mirror: boolean, lipOnly: boolean): void {
  if (scene.textures.exists(key)) return
  const w = ROLL_CUP_W
  const h = ROLL_CUP_H
  const canvasTex = scene.textures.createCanvas(key, w, h)
  if (!canvasTex) return
  const ctx = canvasTex.getContext()
  const img = ctx.createImageData(w, h)
  paintCupPixels(img.data, w, h, mirror)
  if (lipOnly) keepFrontLip(img.data, w, h)
  ctx.putImageData(img, 0, 0)
  canvasTex.refresh()
}

/** Near rim + front wall that occludes dice sitting in the well. */
function keepFrontLip(data: Uint8ClampedArray, w: number, h: number): void {
  const cx = (w / 2) | 0
  const my = 28
  const rx = 44
  const ry = 20
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      if ((data[i + 3] ?? 0) === 0) continue
      const nx = (x - cx) / rx
      const ny = (y - my) / ry
      const d = nx * nx + ny * ny
      const onNearRim = d <= 1.18 && d >= 0.72 && y >= my
      const onFrontWall = y >= my + ry - 6 && y <= my + ry + 18
      if (!onNearRim && !onFrontWall) data[i + 3] = 0
    }
  }
}

function paintCupPixels(data: Uint8ClampedArray, w: number, h: number, mirror: boolean): void {
  const set = (x: number, y: number, col: RGBA) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return
    const i = (y * w + x) * 4
    data[i] = col[0]
    data[i + 1] = col[1]
    data[i + 2] = col[2]
    data[i + 3] = col[3]
  }
  for (let i = 0; i < data.length; i += 4) data[i + 3] = 0

  const cx = (w / 2) | 0
  const top = 14
  const bot = h - 3
  for (let y = top; y <= bot; y++) {
    const t = (y - top) / (bot - top)
    const half = Math.round(50 - t * 12)
    for (let x = cx - half; x <= cx + half; x++) {
      const edge = x === cx - half || x === cx + half || y === bot
      let col = BODY
      const side = mirror ? w - 1 - x : x
      if (side < cx - 10) col = MID
      if (side < cx - 22) col = HI
      if (edge) col = OUT
      set(x, y, col)
    }
  }

  const mx = cx
  const my = 28
  const rx = 44
  const ry = 20
  for (let y = my - ry - 2; y <= my + ry + 3; y++) {
    for (let x = mx - rx - 2; x <= mx + rx + 2; x++) {
      const nx = (x - mx) / rx
      const ny = (y - my) / ry
      const d = nx * nx + ny * ny
      if (d <= 1.14 && d >= 0.82) set(x, y, d > 1.02 ? OUT : RIM)
      else if (d < 0.82) set(x, y, y > my + 2 ? WELL2 : WELL)
    }
  }
  for (let y = my - ry - 1; y <= my - ry + 4; y++) {
    for (let x = mx - rx - 1; x <= mx + rx + 1; x++) {
      const d = ((x - mx) / (rx + 1)) ** 2 + ((y - my) / ry) ** 2
      if (d <= 1.08 && y <= my - 6) set(x, y, y <= my - ry ? OUT : RIM)
    }
  }
  for (let y = my + ry - 2; y <= my + ry + 6; y++) {
    const half = Math.round(46 - (y - (my + ry - 2)))
    for (let x = cx - half; x <= cx + half; x++) {
      if (y === my + ry - 2) set(x, y, RIM)
      else if (x === cx - half || x === cx + half || y === my + ry + 6) set(x, y, OUT)
      else {
        const side = mirror ? w - 1 - x : x
        set(x, y, side < cx - 10 ? MID : BODY)
      }
    }
  }

  const snapshot = new Uint8ClampedArray(data)
  const snapA = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : snapshot[(y * w + x) * 4 + 3] ?? 0)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (snapA(x, y) > 0) continue
      if (snapA(x - 1, y) || snapA(x + 1, y) || snapA(x, y - 1) || snapA(x, y + 1)) set(x, y, OUT)
    }
  }
}
