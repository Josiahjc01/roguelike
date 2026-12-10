import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { FACTION_TRIM_ATLAS_KEYS, resolveFactionAtlasKey } from '../src/game/data/factionTrims'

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

describe('Neon remaining Must pack (#2, #3, #6, #7, #8, #9)', () => {
  it('enforces hard 0/255 alpha across remade castle, menu stack, storm plate, UI chrome, and tavern anims', () => {
    // font_ui.png was listed in INTEGRATION Must #6 but not shipped in the zip; keep existing
    // bitmap font and omit it from this remake hard-alpha sweep.
    const hardAlphaFiles = [
      'public/assets/castle/castle_tiers.png',
      'public/assets/bg/menu_mountains.png',
      'public/assets/bg/menu_hills.png',
      'public/assets/bg/menu_meadow.png',
      'public/assets/bg/menu_path.png',
      'public/assets/bg/field_storm.png',
      'public/assets/ui/ui_kit2.png',
      'public/assets/ui/ui_kit3.png',
      'public/assets/ui/chrome_still.png',
      'public/assets/ui/frame_riveted.png',
      'public/assets/ui/tavern_npcs_anim.png',
      'public/assets/ui/tavern_candles.png',
      'public/assets/enemies/factions/faction_trims.png',
    ]
    for (const rel of hardAlphaFiles) {
      const png = PNG.sync.read(readFileSync(rel))
      let midAlpha = 0
      for (let i = 3; i < png.data.length; i += 4) {
        const a = png.data[i]
        if (a > 0 && a < 255) midAlpha++
      }
      expect(midAlpha, `${rel} mid-alpha pixels`).toBe(0)
    }
  })

  it('ships Must #7 faction trim atlases (9 variants + 7 prop overlays) with valid JSON/PNG sync', () => {
    expect(resolveFactionAtlasKey('goblin_grunt', 'goblin_court')).toBe('goblin_grunt__goblin_court')
    expect(resolveFactionAtlasKey('goblin_king', 'goblin_court')).toBe('goblin_king')

    for (const key of FACTION_TRIM_ATLAS_KEYS) {
      const json = JSON.parse(readFileSync(`public/assets/enemies/factions/${key}.json`, 'utf8')) as {
        frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>
        meta: { size: { w: number; h: number } }
      }
      const png = PNG.sync.read(readFileSync(`public/assets/enemies/factions/${key}.png`))
      expect(png.width, key).toBe(json.meta.size.w)
      expect(png.height, key).toBe(json.meta.size.h)
      expect(Object.keys(json.frames).some((n) => n.startsWith(`${key}_idle_`)), key).toBe(true)
    }

    const propsJson = JSON.parse(readFileSync('public/assets/enemies/factions/faction_trims.json', 'utf8')) as {
      frames: Record<string, unknown>
    }
    expect(Object.keys(propsJson.frames).length).toBe(7)
  })
})
