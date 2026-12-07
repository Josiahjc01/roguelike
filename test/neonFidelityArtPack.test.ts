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
    ]
    for (const [path, w, h] of specs) {
      const png = PNG.sync.read(readFileSync(path))
      expect(png.width, path).toBe(w)
      expect(png.height, path).toBe(h)
    }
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
