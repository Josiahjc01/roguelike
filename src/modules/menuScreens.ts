/** Every full-screen parchment page. Laid out for the 640×360 buffer, not 1280×720. */
export type MenuScreenId =
  | 'keep'
  | 'settings'
  | 'stats'
  | 'achievements'
  | 'castle'
  | 'tavern'
  | 'researchLab'
  | 'waveResults'
  | 'shop'

export const MENU_FRAME = { x: 16, y: 20, w: 608, h: 320 }
export const MENU_TITLE = { x: 32, y: 32 }
export const MENU_BODY = { x: 32, y: 56, w: 400, h: 220 }
export const MENU_BACK = { x: 32, y: 292, w: 88, h: 24 }

export const MENU_LABEL: Record<MenuScreenId, string> = {
  keep: 'Keep',
  settings: 'Settings',
  stats: 'Stats',
  achievements: 'Feats',
  castle: 'Walls',
  tavern: 'Tavern',
  researchLab: 'Lab',
  waveResults: 'Wave results',
  shop: 'Shop',
}
