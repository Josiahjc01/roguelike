import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'

describe('Neon fidelity art remakes, Tavern anims (#10) & Legacy Sanctum VFX (#19)', () => {
  it('ships crisp 640x360 biome plates with unified #aaccdf sky token on field.png', () => {
    for (const rel of [
      'public/assets/bg/field.png',
      'public/assets/bg/field_twilight.png',
      'public/assets/bg/field_swamp.png',
      'public/assets/bg/field_night.png',
      'public/assets/legacy/legacy_sanctum.png',
      'public/assets/bg/field_ash.png',
      'public/assets/bg/menu_sky.png',
    ]) {
      const png = PNG.sync.read(readFileSync(rel))
      expect(png.width, rel).toBe(640)
      expect(png.height, rel).toBe(360)
    }

    // Verify top sky row of field.png uses the single #aaccdf (170, 204, 223) token
    const field = PNG.sync.read(readFileSync('public/assets/bg/field.png'))
    const idx = (10 * field.width + 320) * 4
    expect(field.data[idx]).toBe(0xaa)
    expect(field.data[idx + 1]).toBe(0xcc)
    expect(field.data[idx + 2]).toBe(0xdf)
  })

  it('ships crisp remade logo_still, sun, war_horn, and cloud PNGs at exact drop-in dimensions', () => {
    const specs: Array<[string, number, number]> = [
      ['public/assets/ui/logo_still.png', 233, 78],
      ['public/assets/bg/sun.png', 48, 48],
      ['public/assets/ui/war_horn.png', 20, 20],
      ['public/assets/bg/cloud.png', 64, 28],
      ['public/assets/castle/keep_archer.png', 24, 24],
      ['public/assets/bg/tavern_interior.png', 640, 294],
      ['public/assets/bg/dice_interior.png', 640, 286],
      ['public/assets/bg/tavern_hub.png', 640, 360],
      ['public/assets/bg/dice_table.png', 640, 360],
    ]
    for (const [path, w, h] of specs) {
      const png = PNG.sync.read(readFileSync(path))
      expect(png.width, path).toBe(w)
      expect(png.height, path).toBe(h)
    }
  })

  it('ships hard-edge keep_archer (0/255 alpha only) and flat #aaccdf menu_sky', () => {
    const archer = PNG.sync.read(readFileSync('public/assets/castle/keep_archer.png'))
    for (let i = 3; i < archer.data.length; i += 4) {
      const a = archer.data[i]!
      expect(a === 0 || a === 255, `keep_archer soft alpha ${a}`).toBe(true)
    }

    const sky = PNG.sync.read(readFileSync('public/assets/bg/menu_sky.png'))
    const idx = (10 * sky.width + 320) * 4
    expect(sky.data[idx]).toBe(0xaa)
    expect(sky.data[idx + 1]).toBe(0xcc)
    expect(sky.data[idx + 2]).toBe(0xdf)
    expect(sky.data[idx + 3]).toBe(0xff)
  })

  it('ships animated tavern_candles (4f), tavern_npcs_anim (12f), and legacy_vfx (8f) Phaser JSON Hash atlases', () => {
    const atlases: Array<[string, number]> = [
      ['public/assets/ui/tavern_candles', 4],
      ['public/assets/ui/tavern_npcs_anim', 12],
      ['public/assets/legacy/legacy_vfx', 8],
    ]
    for (const [base, expectedFrames] of atlases) {
      const json = JSON.parse(readFileSync(`${base}.json`, 'utf8')) as {
        frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>
      }
      const png = PNG.sync.read(readFileSync(`${base}.png`))
      expect(Object.keys(json.frames).length, base).toBe(expectedFrames)
      for (const f of Object.values(json.frames)) {
        expect(f.frame.x + f.frame.w).toBeLessThanOrEqual(png.width)
        expect(f.frame.y + f.frame.h).toBeLessThanOrEqual(png.height)
      }
    }
  })
})
