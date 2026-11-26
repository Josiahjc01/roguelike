import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { PNG } from 'pngjs'

export type RGBA = [number, number, number, number]

export function hex(value: string, alpha = 255): RGBA {
  const n = value.replace('#', '')
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16), alpha]
}

export const PAL = {
  ink: hex('#241820'),
  goblin: hex('#6fbf45'),
  goblinDark: hex('#3d8a30'),
  goblinDeep: hex('#245c22'),
  goblinLight: hex('#c6ee78'),
  cloth: hex('#c4513a'),
  clothDark: hex('#8a3028'),
  wood: hex('#8a5a32'),
  woodDark: hex('#5c3a22'),
  steel: hex('#d5dde6'),
  steelDark: hex('#7e8c9c'),
  steelLight: hex('#f7fbff'),
  eye: hex('#f6f1dc'),
  pupil: hex('#241820'),
  tooth: hex('#fff8ea'),
  imp: hex('#e36a45'),
  impDark: hex('#a83a32'),
  impLight: hex('#f6b090'),
  horn: hex('#f0d090'),
  bat: hex('#6d5d96'),
  batDark: hex('#3c305c'),
  batLight: hex('#c2b4e4'),
  wing: hex('#8d78b4'),
  membrane: hex('#544478'),
  cap: hex('#d4534c'),
  capDark: hex('#8e3034'),
  capLight: hex('#f3a090'),
  spot: hex('#f6ead4'),
  stem: hex('#f0d8b0'),
  stemDark: hex('#c4a078'),
  gold: hex('#ffc857'),
  goldDark: hex('#d09030'),
  boss: hex('#3f8f42'),
  bossDark: hex('#246028'),
  belly: hex('#c6de8a'),
  cape: hex('#7a2438'),
  stone: hex('#c8c0b0'),
  stoneDark: hex('#7a746c'),
  stoneLight: hex('#ebe4d6'),
  mortar: hex('#8d847c'),
  roof: hex('#8d3434'),
  roofDark: hex('#5c2226'),
  roofLight: hex('#c45c52'),
  door: hex('#4a3424'),
  doorDark: hex('#2a1c14'),
  window: hex('#ffe08a'),
  plume: hex('#d24b4b'),
  tabard: hex('#3d6ea5'),
  tabardDark: hex('#2a4d78'),
  skin: hex('#f0c2a4'),
  skinDark: hex('#c89070'),
  parchment: hex('#f3e2c0'),
  parchmentDark: hex('#e4cfa4'),
  parchmentDeep: hex('#c9a878'),
  parchmentInk: hex('#6b4a32'),
  skyTop: hex('#8fd4ee'),
  sky: hex('#b7e6f6'),
  skyHorizon: hex('#e7f6ff'),
  sun: hex('#ffe08a'),
  sunCore: hex('#fff6d0'),
  cloud: hex('#ffffff'),
  cloudShade: hex('#d5e8f0'),
  grass: hex('#63a84a'),
  grassDark: hex('#4a9438'),
  grassLight: hex('#8bc86a'),
  hill: hex('#7eb86a'),
  tree: hex('#2f7a40'),
  treeDark: hex('#1d5230'),
  treeLight: hex('#4e9a52'),
  trunk: hex('#6b4630'),
  flower: hex('#f090b0'),
  flower2: hex('#f0d060'),
}

export class Pix {
  readonly data: Uint8Array
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Uint8Array(w * h * 4)
  }

  set(x: number, y: number, c: RGBA): void {
    const xi = Math.round(x)
    const yi = Math.round(y)
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return
    const i = (yi * this.w + xi) * 4
    const a = c[3] / 255
    if (a >= 1) {
      this.data[i] = c[0]
      this.data[i + 1] = c[1]
      this.data[i + 2] = c[2]
      this.data[i + 3] = 255
      return
    }
    const da = this.data[i + 3] / 255
    const out = a + da * (1 - a)
    if (out <= 0) return
    this.data[i] = Math.round((c[0] * a + this.data[i] * da * (1 - a)) / out)
    this.data[i + 1] = Math.round((c[1] * a + this.data[i + 1] * da * (1 - a)) / out)
    this.data[i + 2] = Math.round((c[2] * a + this.data[i + 2] * da * (1 - a)) / out)
    this.data[i + 3] = Math.round(out * 255)
  }

  alpha(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0
    return this.data[(y * this.w + x) * 4 + 3]
  }

  get(x: number, y: number): RGBA {
    const i = (y * this.w + x) * 4
    return [this.data[i], this.data[i + 1], this.data[i + 2], this.data[i + 3]]
  }

  fillRect(x: number, y: number, w: number, h: number, c: RGBA): void {
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) this.set(x + xx, y + yy, c)
  }

  fillEllipse(cx: number, cy: number, rx: number, ry: number, c: RGBA): void {
    const rrx = Math.max(0.5, rx)
    const rry = Math.max(0.5, ry)
    for (let y = Math.floor(cy - rry); y <= Math.ceil(cy + rry); y++) {
      for (let x = Math.floor(cx - rrx); x <= Math.ceil(cx + rrx); x++) {
        const dx = (x + 0.5 - cx) / rrx
        const dy = (y + 0.5 - cy) / rry
        if (dx * dx + dy * dy <= 1) this.set(x, y, c)
      }
    }
  }

  blit(src: Pix, ox: number, oy: number): void {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.get(x, y)
        if (c[3] === 0) continue
        this.set(ox + x, oy + y, c)
      }
    }
  }

  clone(): Pix {
    const copy = new Pix(this.w, this.h)
    copy.data.set(this.data)
    return copy
  }
}

export function plantFeet(pix: Pix): void {
  let lowest = -1
  for (let y = pix.h - 1; y >= 0 && lowest < 0; y--) {
    for (let x = 0; x < pix.w; x++) {
      if (pix.alpha(x, y) !== 0) {
        lowest = y
        break
      }
    }
  }
  if (lowest < 0 || lowest === pix.h - 1) return
  const shift = pix.h - 1 - lowest
  const copy = pix.clone()
  pix.data.fill(0)
  pix.blit(copy, 0, shift)
}

export function outline(pix: Pix, ink: RGBA = PAL.ink): void {
  const marks: [number, number][] = []
  for (let y = 0; y < pix.h; y++) {
    for (let x = 0; x < pix.w; x++) {
      if (pix.alpha(x, y) !== 0) continue
      let near = false
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue
          if (pix.alpha(x + dx, y + dy) !== 0) {
            near = true
            break
          }
        }
      }
      if (near) marks.push([x, y])
    }
  }
  for (const [x, y] of marks) pix.set(x, y, ink)
}

export function toFlash(pix: Pix): Pix {
  const out = pix.clone()
  for (let y = 0; y < pix.h; y++) {
    for (let x = 0; x < pix.w; x++) {
      const c = pix.get(x, y)
      if (c[3] === 0) continue
      const inkish = c[0] < 50 && c[1] < 45 && c[2] < 50
      if (!inkish) out.set(x, y, [255, 255, 255, 255])
    }
  }
  return out
}

export function transform(src: Pix, angle: number, alpha: number, dy: number): Pix {
  const dst = new Pix(src.w, src.h)
  const cx = (src.w - 1) / 2
  const cy = src.h - 1
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  for (let y = 0; y < dst.h; y++) {
    for (let x = 0; x < dst.w; x++) {
      const dx = x - cx
      const dy0 = y - dy - cy
      const sx = Math.round(cx + dx * cos + dy0 * sin)
      const sy = Math.round(cy + -dx * sin + dy0 * cos)
      if (sx < 0 || sy < 0 || sx >= src.w || sy >= src.h) continue
      const c = src.get(sx, sy)
      if (c[3] === 0) continue
      dst.set(x, y, [c[0], c[1], c[2], Math.round(c[3] * alpha)])
    }
  }
  return dst
}

export const STANDARD_ANIMS = {
  idle: { start: 0, length: 4, repeat: -1 },
  walk: { start: 4, length: 6, repeat: -1 },
  hit: { start: 10, length: 2, repeat: 0 },
  flash: { start: 12, length: 1, repeat: 0 },
  death: { start: 13, length: 5, repeat: 0 },
} as const

export type AnimMap = Record<string, { start: number; length: number; repeat: number }>

export function atlasJson(key: string, frameWidth: number, frameHeight: number, animations: AnimMap) {
  return {
    key,
    image: `${key}.png`,
    frameWidth,
    frameHeight,
    pivot: { x: 0.5, y: 1 },
    fps: 10,
    animations,
  }
}

export function packStrip(frames: Pix[]): Pix {
  const out = new Pix(frames[0].w * frames.length, frames[0].h)
  frames.forEach((frame, index) => out.blit(frame, index * frame.w, 0))
  return out
}

export function writePng(path: string, pix: Pix): void {
  mkdirSync(dirname(path), { recursive: true })
  const png = new PNG({ width: pix.w, height: pix.h })
  png.data.set(pix.data)
  writeFileSync(path, PNG.sync.write(png))
}

export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(value, null, 2) + '\n')
}

export type Pose = {
  bob: number
  lean: number
  step: number
  arm: number
  wing: number
  blink: boolean
  hurt: boolean
  squash: number
}

export function pose(partial: Partial<Pose> = {}): Pose {
  return {
    bob: 0,
    lean: 0,
    step: 0,
    arm: 0,
    wing: 0,
    blink: false,
    hurt: false,
    squash: 0,
    ...partial,
  }
}

export function buildStrip(w: number, h: number, draw: (pix: Pix, pose: Pose) => void, neutral: (pix: Pix) => void): Pix[] {
  const frames: Pix[] = []
  const bake = (p: Pose) => {
    const pix = new Pix(w, h)
    draw(pix, p)
    outline(pix)
    plantFeet(pix)
    return pix
  }
  for (let i = 0; i < 4; i++) frames.push(bake(pose({ bob: i >= 2 ? -1 : 0, blink: i === 2, wing: i % 2 })))
  for (let i = 0; i < 6; i++) {
    const step = Math.round(Math.sin((i / 6) * Math.PI * 2) * 2)
    frames.push(bake(pose({ step, arm: step, bob: Math.abs(step) > 1 ? -1 : 0, wing: i % 3 })))
  }
  frames.push(bake(pose({ lean: -1, squash: 1, hurt: true, arm: -1 })))
  frames.push(bake(pose({ lean: -2, squash: 1, hurt: true, arm: 1 })))
  frames.push(toFlash(frames[11]))
  const base = new Pix(w, h)
  neutral(base)
  outline(base)
  const angles = [0.15, 0.45, 0.9, 1.35, 1.55]
  for (let i = 0; i < 5; i++) frames.push(transform(base, -angles[i], i === 4 ? 0.35 : 1, i > 2 ? 1 : 0))
  return frames
}
