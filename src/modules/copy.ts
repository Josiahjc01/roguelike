/**
 * Player-facing copy aligned with docs/ui-cohesion.md §5.
 * Code should prefer these over ad-hoc strings.
 */

export const COPY = {
  product: 'Tapkeep',
  crownTree: 'Crown Tree',
  crowns: 'Crowns',
  gold: 'Gold',
  relics: 'Relics',
  feats: 'Feats',
  bestiary: 'Bestiary',
  stats: 'Stats',
  settingsTitle: 'Settings',
  gate: 'Gate',
  tavernTitle: 'Tavern',
  play: 'Play',
  locked: 'Locked',
  max: 'Max',
  close: 'Close',
  dev: 'Dev',

  branch: {
    root: 'Royal Seal',
    scepter: 'Scepter',
    bulwark: 'Bulwark',
    treasury: 'Treasury',
    capstone: 'Crown of Ages',
  },

  crown: {
    needs: (req: string) => `Needs ${req}`,
    needsParent: 'Needs parent',
    buyParentFirst: 'Buy the parent node first',
    fullyUpgraded: 'Fully upgraded',
    tapAgain: 'Buy with the button →',
    moreCrowns: (shortfall: string) => `Need ${shortfall} more Crowns`,
  },

  wave: {
    clearedTitle: (n: number) => `Wave ${n} cleared`,
    tapAccuracy: 'Tap accuracy',
    wastedTaps: 'Wasted taps',
    gateDamage: 'Gate damage',
    goldEarned: 'Gold earned',
    defeated: 'DEFEATED',
    toTheShop: 'To the shop',
  },

  tavern: {
    bar: 'Bar',
    borrowGold: 'Borrow gold',
    settleTheTab: 'Settle the tab',
    sendASpy: 'Send a spy',
    gamble: 'Gamble',
    nextWave: 'Next Wave',
    backToShop: 'Back to shop',
  },

  dice: {
    rollDice: 'ROLL DICE',
    bet: (amount: number | string) => `Bet ${amount}`,
    backToTavern: 'Back to Tavern',
    win: (payout: string) => `You win ${payout} gold`,
    lose: (bet: string) => `You lose ${bet} gold`,
    push: 'Push — stake returned',
  },

  settings: {
    masterVolume: 'Master volume',
    soundEffects: 'Sound effects',
    music: 'Music',
    screenshake: 'Screenshake',
    reducedMotion: 'Reduced motion',
    damageNumbers: 'Damage numbers',
    showFps: 'Show FPS',
    windowScale: 'Window scale',
    resolution: 'Resolution',
    fpsLimit: 'FPS limit',
    fullscreen: 'Fullscreen',
    resetSave: 'Reset save',
    resetEllipsis: 'Reset...',
    on: 'On',
    off: 'Off',
    auto: 'Auto',
  },

  featToast: (name: string) => `FEAT: ${name}`,
} as const

export type CopyBranchId = keyof typeof COPY.branch
