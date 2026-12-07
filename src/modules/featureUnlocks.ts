/**
 * Mid-run feature gates from the player UX fidelity playtest.
 * Waves are "after clearing N" (highestCleared), except horn which needs a boss kill.
 */

export const FEATURE_UNLOCK = {
  /** Rich Goblin loans. */
  loansWave: 10,
  /** Hooded Spy. */
  spyWave: 13,
  /** Dice table / gambling. */
  gambleWave: 15,
  /** Royal War Horn after the first boss kill this run. */
  hornBossKills: 1,
} as const

export type UnlockSplashId = 'horn' | 'loans' | 'spy' | 'gamble'

export type UnlockSplash = {
  id: UnlockSplashId
  title: string
  body: string
}

const SPLASH: Record<UnlockSplashId, UnlockSplash> = {
  horn: {
    id: 'horn',
    title: 'Royal War Horn',
    body: 'The War Horn is unlocked! Press Q (or tap HORN) in combat for a burst of power. Cooldown applies after each roar.',
  },
  loans: {
    id: 'loans',
    title: 'Tavern Loans',
    body: 'The Rich Goblin opens his ledger at Wave 10. Borrow gold between waves — repay before interest hits the 250% cap.',
  },
  spy: {
    id: 'spy',
    title: 'Send a Spy',
    body: 'After Wave 13 the Hooded Spy will scout for you. Success buffs the next wave; failure hurts it. Choose carefully.',
  },
  gamble: {
    id: 'gamble',
    title: 'Dice Table',
    body: 'Gambling opens at Wave 15. Type a wager or use chips, then ROLL. Check Rules anytime for house odds and visit limits.',
  },
}

export function loansUnlocked(highestCleared: number): boolean {
  return highestCleared >= FEATURE_UNLOCK.loansWave
}

export function spyUnlocked(highestCleared: number): boolean {
  return highestCleared >= FEATURE_UNLOCK.spyWave
}

export function gambleUnlocked(highestCleared: number): boolean {
  return highestCleared >= FEATURE_UNLOCK.gambleWave
}

export function hornUnlocked(bossKills: number): boolean {
  return bossKills >= FEATURE_UNLOCK.hornBossKills
}

/** Splashes to show once when a gate first opens this run. */
export function unlockSplashesFor(
  highestCleared: number,
  bossKills: number,
  alreadyShown: ReadonlySet<string>,
): UnlockSplash[] {
  const out: UnlockSplash[] = []
  if (hornUnlocked(bossKills) && !alreadyShown.has('horn')) out.push(SPLASH.horn)
  if (loansUnlocked(highestCleared) && !alreadyShown.has('loans')) out.push(SPLASH.loans)
  if (spyUnlocked(highestCleared) && !alreadyShown.has('spy')) out.push(SPLASH.spy)
  if (gambleUnlocked(highestCleared) && !alreadyShown.has('gamble')) out.push(SPLASH.gamble)
  return out
}
