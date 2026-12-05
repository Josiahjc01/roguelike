import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'

const ENEMY_KEYS = [
  'bat_swarm',
  'bomb_goblin',
  'goblin_grunt',
  'goblin_king',
  'goblin_shieldbearer',
  'goblin_sprinter',
  'iron_warden',
  'mole_burrower',
  'mossy_siege_troll',
  'mushroom_shaman',
  'ogre_brute',
  'wraith_queen',
]

describe('atlases', () => {
  it('ships finished JSON Hash enemy atlases with idle/walk/hit/death frames', () => {
    for (const key of ENEMY_KEYS) {
      const json = JSON.parse(readFileSync(`public/assets/enemies/${key}.json`, 'utf8')) as {
        frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }>
      }
      const png = PNG.sync.read(readFileSync(`public/assets/enemies/${key}.png`))
      const names = Object.keys(json.frames)
      expect(names.some((n) => n.startsWith(`${key}_idle_`)), key).toBe(true)
      expect(names.some((n) => n.startsWith(`${key}_walk_`)), key).toBe(true)
      expect(names.some((n) => n.startsWith(`${key}_hit_`)), key).toBe(true)
      expect(names.some((n) => n.startsWith(`${key}_death_`)), key).toBe(true)
      expect(png.width).toBeGreaterThan(0)
      expect(png.height).toBeGreaterThan(0)
    }
  })

  it('ships castle_tiers and relic atlases', () => {
    for (const rel of ['castle/castle_tiers', 'relics/relics', 'relics/relic_frames', 'relics/chest_chamber']) {
      const json = JSON.parse(readFileSync(`public/assets/${rel}.json`, 'utf8')) as {
        frames: Record<string, unknown>
      }
      const png = PNG.sync.read(readFileSync(`public/assets/${rel}.png`))
      expect(Object.keys(json.frames).length, rel).toBeGreaterThan(0)
      expect(png.width).toBeGreaterThan(0)
    }
  })
})
