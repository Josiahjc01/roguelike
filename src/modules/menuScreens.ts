/** Main-menu screens (MetaScene). Each is reachable from the menu panel and via the dev "screens" page. */
export type MenuScreenId =
  | 'main'
  | 'crown'
  | 'legacy'
  | 'ascension'
  | 'relics'
  | 'bestiary'
  | 'feats'
  | 'stats'
  | 'settings'
  | 'controls'

export const MENU_LABEL: Record<MenuScreenId, string> = {
  main: 'Main menu',
  crown: 'Crown Tree',
  legacy: 'Legacy Sanctum',
  ascension: 'Ascension',
  relics: 'Relics',
  bestiary: 'Bestiary',
  feats: 'Feats',
  stats: 'Stats',
  settings: 'Settings',
  controls: 'Controls',
}

export function isMenuScreenId(value: string): value is MenuScreenId {
  return Object.prototype.hasOwnProperty.call(MENU_LABEL, value)
}
