/**
 * Shared bitmap UI font contracts — keep kit3 / juice / motion on native sizes.
 * Downscaling BMFont glyphs (e.g. 9→7) drops ~30–60% of fill pixels and reads as
 * "half-rendered" under nearest-neighbor zoom.
 */

/** BMFont <info size> for font_ui / font_ui_bold. */
export const FONT_UI_SIZE = 9
/** BMFont <info size> for font_ui_title (includes baked outline). */
export const FONT_UI_TITLE_SIZE = 11
/** Banner / splash title size (exact 2× of title face). */
export const FONT_UI_TITLE_BANNER = FONT_UI_TITLE_SIZE * 2
/**
 * Modal / kit title size — native title face (11). Exact 2× (22) clips riveted headers;
 * banners/juice still use FONT_UI_TITLE_BANNER.
 */
export const FONT_UI_TITLE_DISPLAY = FONT_UI_TITLE_SIZE
/** BMFont <info size> for font_normal / font_crit damage digits. */
export const FONT_DAMAGE_SIZE = 8

export type BitmapUiStyle = 'body' | 'bold' | 'light' | 'title'

/** Phaser BitmapText size for each kit3 style — always an integer multiple of native. */
export const BITMAP_UI_DISPLAY_SIZE: Record<BitmapUiStyle, number> = {
  body: FONT_UI_SIZE,
  bold: FONT_UI_SIZE,
  light: FONT_UI_SIZE,
  title: FONT_UI_TITLE_DISPLAY,
}

/** Approximate cap height used for vertical layout math. */
export const BITMAP_UI_CAP_H: Record<BitmapUiStyle, number> = {
  body: 7,
  bold: 7,
  light: 7,
  title: 11,
}

/**
 * Map fancy punctuation / symbols to glyphs that exist (or will exist) in font_ui.
 * Prefer real Unicode when the atlas ships the codepoint; otherwise ASCII fallbacks.
 */
const UI_CHAR_MAP: Record<string, string> = {
  '\u00B7': '\u00B7', // · middle dot (in font_ui)
  '\u2022': '\u00B7', // • → ·
  '\u00D7': '\u00D7', // ×
  '\u2013': '\u2013', // –
  '\u2014': '\u2014', // —
  '\u2026': '\u2026', // …
  '\u2192': '\u2192', // →
  '\u2212': '-', // − minus → hyphen-minus
  '\u2605': '\u2605', // ★
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '`': "'",
  '\\': '/',
  '{': '(',
  '}': ')',
  '|': '\u00B7',
  '^': "'",
  '~': '-',
  '@': 'a',
}

/** Strip / remap characters so BitmapText never draws empty missing-glyph slots. */
export function sanitizeBitmapUiText(text: string): string {
  let out = ''
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0
    if (code < 32 && ch !== '\n' && ch !== '\t') continue
    out += UI_CHAR_MAP[ch] ?? ch
  }
  return out
}
