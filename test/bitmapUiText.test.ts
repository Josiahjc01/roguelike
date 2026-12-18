import { describe, expect, it } from 'vitest'
import {
  BITMAP_UI_DISPLAY_SIZE,
  FONT_DAMAGE_SIZE,
  FONT_UI_SIZE,
  FONT_UI_TITLE_BANNER,
  FONT_UI_TITLE_DISPLAY,
  FONT_UI_TITLE_SIZE,
  sanitizeBitmapUiText,
} from '../src/game/view/bitmapUiText'

describe('bitmap UI font contracts', () => {
  it('uses native BMFont sizes (no fractional downscale)', () => {
    expect(BITMAP_UI_DISPLAY_SIZE.body).toBe(FONT_UI_SIZE)
    expect(BITMAP_UI_DISPLAY_SIZE.bold).toBe(FONT_UI_SIZE)
    expect(BITMAP_UI_DISPLAY_SIZE.light).toBe(FONT_UI_SIZE)
    expect(BITMAP_UI_DISPLAY_SIZE.title).toBe(FONT_UI_TITLE_SIZE)
    expect(FONT_UI_TITLE_DISPLAY).toBe(FONT_UI_TITLE_SIZE)
    expect(FONT_UI_TITLE_BANNER).toBe(FONT_UI_TITLE_SIZE * 2)
    expect(FONT_DAMAGE_SIZE).toBe(8)
  })

  it('sanitizes fancy punctuation to font-safe glyphs', () => {
    expect(sanitizeBitmapUiText('Esc · Settings → Controls')).toBe('Esc · Settings → Controls')
    expect(sanitizeBitmapUiText('Tap × Crit — done…')).toBe('Tap × Crit — done…')
    expect(sanitizeBitmapUiText('★ pin')).toBe('★ pin')
    expect(sanitizeBitmapUiText('soft−land')).toBe('soft-land')
    expect(sanitizeBitmapUiText('a{b}|c')).toBe('a(b)·c')
  })
})
