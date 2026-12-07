/**
 * Locked TapKeep UI palette — keep Art / Code / Animations on these tokens.
 * Cohesion guide: project docs/ui-cohesion.md (Gemini stills 01–06).
 */

/** Wood / parchment / accent colours (Phaser 0xRRGGBB). */
export const C = {
  outline: 0x2a1a14,
  /** In-run top/bottom HUD strips (stills 03, 05, 06). */
  hud: 0x342019,
  woodDark: 0x4a2e22,
  woodMid: 0x6e4630,
  woodLight: 0x9a6a44,
  leather: 0xc8925c,
  parchShadow: 0xb5a07a,
  parch: 0xd8cca2,
  parchLight: 0xece2c2,
  cream: 0xf8f0da,
  /** Single sky blue for meadow / HUD accents (do not invent a second blue). */
  sky: 0xaaccdf,
  /** Alias kept for call sites — same shade as `sky` (playtest: one sky blue). */
  skyDeep: 0xaaccdf,
  grass: 0x7c9a5a,
  red: 0xcc3a2e,
  rust: 0x844030,
  /** Requirement / blocked copy on parchment. */
  warn: 0x844030,
  gold: 0xeab544,
  goldDark: 0xb07a24,
  /** Settings toggle On track (still 04). */
  toggleOn: 0x8ec32e,
  steel: 0xbab4aa,
  steelDark: 0x6f6a6a,
  iron: 0x48403e,
  night: 0x140e14,
} as const

/** Text colours: warm browns on parchment (never near-black), cream on wood. */
export const INK = {
  body: 0x5a3a28,
  bold: 0x4a2e22,
  title: 0xa8743e,
  light: 0xf8f0da,
  muted: 0x7a5a40,
} as const

export type ThemeColor = (typeof C)[keyof typeof C]
export type InkColor = (typeof INK)[keyof typeof INK]

/** Phaser / CSS hex string, e.g. `#140e14`. */
export function hex(n: number): string {
  return `#${(n >>> 0).toString(16).padStart(6, '0')}`
}

/**
 * Buffer-space layout targets from Gemini stills (640×360).
 * Code should migrate magic numbers toward these; Art kits should fit these boxes.
 */
export const LAYOUT = {
  bufferW: 640,
  bufferH: 360,
  /** Top in-run HUD strip height (stills 03/05/06). */
  hudTopH: 28,
  /** Bottom wood bar height (menu footer / tavern tabs / dice controls). */
  hudBottomH: 30,
  /** Menu parchment panel (still 01). */
  menu: {
    panelW: 280,
    panelPad: 12,
    playH: 32,
    secondaryH: 26,
    gutter: 4,
    rowStep: 30,
  },
  /** Glyph inside framed tiles / buttons. */
  iconGlyph: 16,
  /** Framed icon tile (settings rows, crown nodes, recap stats). */
  iconTile: 24,
  /** Crown Tree node chip (still 02 — prefer 24 over 22). */
  crownChip: 24,
  modal: {
    /** Outer riveted frame thickness target (kit slices are often 6; stills read ~8). */
    border: 8,
    titleY: 8,
    dividerY: 32,
    inset: 12,
    shadow: 3,
  },
  btn: {
    /** Gold CTAs: Play, To the shop, ROLL DICE when armed. */
    primaryH: 28,
    /** Tavern bottom tabs / secondary wide. */
    secondaryH: 24,
    /** Window-scale chips. */
    chipH: 18,
    /** Main-menu 2×3 cells. */
    metaH: 26,
  },
  rowH: 34,
  tavernTabGap: 4,
  relicSlots: 5,
  /** Dice control panel: Bet chips + ROLL + Back. */
  dice: {
    betW: 88,
    betH: 24,
    rollW: 160,
    rollH: 28,
    backW: 140,
  },
} as const

/** Chrome rules that Art kits and Code nine-slices must honor. */
export const CHROME = {
  /** 1×1 or 2×2 darker pixels at panel corners / bar junctions. */
  rivet: true,
  rivetColor: C.outline,
  /** Selected tavern tab / scale chip uses gold, not a floating outline chip. */
  selectedUsesGoldVariant: true,
  /** Icons always left of labels with this gap. */
  iconLabelGap: 2,
} as const

/** CSS custom-property map mirroring `C` + `INK` (see `src/style.css`). */
export const CSS_VARS: Record<string, string> = {
  '--tk-night': hex(C.night),
  '--tk-outline': hex(C.outline),
  '--tk-hud': hex(C.hud),
  '--tk-wood-dark': hex(C.woodDark),
  '--tk-wood-mid': hex(C.woodMid),
  '--tk-wood-light': hex(C.woodLight),
  '--tk-leather': hex(C.leather),
  '--tk-parch-shadow': hex(C.parchShadow),
  '--tk-parch': hex(C.parch),
  '--tk-parch-light': hex(C.parchLight),
  '--tk-cream': hex(C.cream),
  '--tk-gold': hex(C.gold),
  '--tk-gold-dark': hex(C.goldDark),
  '--tk-red': hex(C.red),
  '--tk-rust': hex(C.rust),
  '--tk-warn': hex(C.warn),
  '--tk-toggle-on': hex(C.toggleOn),
  '--tk-steel': hex(C.steel),
  '--tk-steel-dark': hex(C.steelDark),
  '--tk-iron': hex(C.iron),
  '--tk-ink-body': hex(INK.body),
  '--tk-ink-bold': hex(INK.bold),
  '--tk-ink-title': hex(INK.title),
  '--tk-ink-light': hex(INK.light),
  '--tk-ink-muted': hex(INK.muted),
  '--tk-hud-top-h': `${LAYOUT.hudTopH}px`,
  '--tk-hud-bottom-h': `${LAYOUT.hudBottomH}px`,
  '--tk-icon-tile': `${LAYOUT.iconTile}px`,
  '--tk-btn-primary-h': `${LAYOUT.btn.primaryH}px`,
  '--tk-modal-border': `${LAYOUT.modal.border}px`,
}
