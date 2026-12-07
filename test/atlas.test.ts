import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { ENEMIES } from '../src/game/data/enemies'

describe('atlases', () => {
  it('ships finished JSON Hash enemy atlases with required frames, pivots, and PNG/JSON sync', () => {
    for (const enemy of ENEMIES) {
      const key = enemy.artKey
      const json = JSON.parse(readFileSync(`public/assets/enemies/${key}.json`, 'utf8')) as {
        frames: Record<
          string,
          { frame: { x: number; y: number; w: number; h: number }; pivot?: { x: number; y: number } }
        >
        meta?: { size?: { w: number; h: number } }
      }
      const png = PNG.sync.read(readFileSync(`public/assets/enemies/${key}.png`))
      const names = Object.keys(json.frames)
      expect(names.some((n) => n.startsWith(`${key}_idle_`)), `${key}:idle`).toBe(true)
      expect(names.some((n) => n.startsWith(`${key}_walk_`)), `${key}:walk`).toBe(true)
      expect(names.some((n) => n.startsWith(`${key}_hit_`)), `${key}:hit`).toBe(true)
      expect(names.some((n) => n.startsWith(`${key}_death_`)), `${key}:death`).toBe(true)
      if (enemy.requiresSpecialAnim) {
        expect(names.some((n) => n.startsWith(`${key}_special_`)), `${key}:special`).toBe(true)
      }
      expect(png.width).toBeGreaterThan(0)
      expect(png.height).toBeGreaterThan(0)
      if (json.meta?.size) {
        expect(json.meta.size.w, `${key}:meta.w`).toBe(png.width)
        expect(json.meta.size.h, `${key}:meta.h`).toBe(png.height)
      }
      for (const [fname, f] of Object.entries(json.frames)) {
        expect(f.frame.x + f.frame.w, `${key}:${fname}:boundsX`).toBeLessThanOrEqual(png.width)
        expect(f.frame.y + f.frame.h, `${key}:${fname}:boundsY`).toBeLessThanOrEqual(png.height)
        if (f.pivot) {
          expect(f.pivot.x, `${key}:${fname}:pivotX`).toBe(0.5)
          expect(f.pivot.y, `${key}:${fname}:pivotY`).toBe(1)
        }
      }
    }
  })

  it('ships castle_tiers, keep_archer, and relic atlases', () => {
    for (const rel of ['castle/castle_tiers', 'relics/relics', 'relics/relic_frames', 'relics/chest_chamber']) {
      const json = JSON.parse(readFileSync(`public/assets/${rel}.json`, 'utf8')) as {
        frames: Record<string, unknown>
      }
      const png = PNG.sync.read(readFileSync(`public/assets/${rel}.png`))
      expect(Object.keys(json.frames).length, rel).toBeGreaterThan(0)
      expect(png.width).toBeGreaterThan(0)
    }
    const archerPng = PNG.sync.read(readFileSync('public/assets/castle/keep_archer.png'))
    expect(archerPng.width).toBe(24)
    expect(archerPng.height).toBe(24)
  })
})
