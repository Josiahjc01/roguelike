import { describe, expect, it } from 'vitest'
import { adaptBitmapAsHighResText } from '../src/game/view/highResTextAdapt'

/** Minimal BitmapText stand-in — no Phaser scene required. */
function mockBitmapText(initialTint = 0xf4cf52) {
  let maxWidth = 0
  let centerAlignCalls = 0
  let tint = initialTint
  let setMaxWidthDepth = 0
  let setMaxWidthPeak = 0

  const bt = {
    setMaxWidth(value: number) {
      setMaxWidthDepth += 1
      setMaxWidthPeak = Math.max(setMaxWidthPeak, setMaxWidthDepth)
      maxWidth = value
      setMaxWidthDepth -= 1
      return this
    },
    setCenterAlign() {
      centerAlignCalls += 1
      return this
    },
    setTint(n: number) {
      tint = n
      return this
    },
    getMaxWidth: () => maxWidth,
    getCenterAlignCalls: () => centerAlignCalls,
    getTint: () => tint,
    getSetMaxWidthPeak: () => setMaxWidthPeak,
  }
  return bt
}

describe('adaptBitmapAsHighResText', () => {
  it('setMaxWidth calls native once (no stack overflow / recursion)', () => {
    const raw = mockBitmapText()
    const text = adaptBitmapAsHighResText(raw, 0xf4cf52)
    // Deep call would blow the stack if the wrapper invoked itself.
    for (let i = 0; i < 40; i++) text.setMaxWidth(200 + i)
    expect(raw.getMaxWidth()).toBe(239)
    expect(raw.getSetMaxWidthPeak()).toBe(1)
    expect(text.setMaxWidth(260)).toBe(text)
  })

  it('setCenterAlign does not recurse into the wrapper', () => {
    const raw = mockBitmapText()
    const text = adaptBitmapAsHighResText(raw, 0xf4cf52)
    text.setCenterAlign().setCenterAlign()
    expect(raw.getCenterAlignCalls()).toBe(2)
  })

  it('exposes Text-like style.color + setColor for combo HUD tint changes', () => {
    const raw = mockBitmapText(0xf4cf52)
    const text = adaptBitmapAsHighResText(raw, 0xf4cf52)
    expect(text.style.color).toBe('#f4cf52')
    // Mirrors GameScene refreshHud combo ≥5 path.
    const col = '#ff6a3d'
    if (text.style.color !== col) text.setColor(col)
    expect(text.style.color).toBe('#ff6a3d')
    expect(raw.getTint()).toBe(0xff6a3d)
  })
})
