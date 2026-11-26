import { readFileSync } from 'node:fs'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'

const sizes: Record<string, [number, number, number]> = {
  goblin: [24, 24, 18],
  imp: [24, 24, 18],
  moonbat: [24, 24, 18],
  squire: [24, 24, 18],
  sulkcap: [32, 32, 18],
  bogtyrant: [48, 48, 18],
  castle: [64, 80, 22],
}

describe('atlases', () => {
  it('ships bottom-center strips with the planned frames', () => {
    for (const [key, [width, height, count]] of Object.entries(sizes)) {
      const json = JSON.parse(readFileSync(`public/assets/sprites/${key}.json`, 'utf8')) as {
        pivot: { x: number; y: number }
        fps: number
        frameWidth: number
        frameHeight: number
        animations: Record<string, { start: number; length: number }>
      }
      const png = PNG.sync.read(readFileSync(`public/assets/sprites/${key}.png`))
      expect(json.pivot).toEqual({ x: 0.5, y: 1 })
      expect(json.fps).toBe(10)
      expect(json.frameWidth).toBe(width)
      expect(json.frameHeight).toBe(height)
      expect(json.animations.idle.length).toBe(4)
      expect(json.animations.walk.length).toBe(6)
      expect(json.animations.hit.length).toBe(2)
      expect(json.animations.flash.length).toBe(1)
      expect(json.animations.death.length).toBe(5)
      expect(png.width).toBe(width * count)
      expect(png.height).toBe(height)
      let feet = 0
      for (let x = 0; x < width; x++) {
        const alpha = png.data[((height - 1) * png.width + x) * 4 + 3]
        if (alpha > 0) feet += 1
      }
      expect(feet, key).toBeGreaterThan(0)
    }
  })
})
