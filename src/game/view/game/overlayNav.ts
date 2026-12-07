export type GameOverlayId =
  | 'none'
  | 'pause'
  | 'settings'
  | 'controls'
  | 'stats'
  | 'retreat'
  | 'quit'
  | 'tavern'
  | 'dice'
  | 'lab'
  | 'chamber'

/** Intermission-only overlays that must close automatically when leaving intermission. */
export const INTERMISSION_ONLY_OVERLAYS: ReadonlySet<GameOverlayId> = new Set([
  'tavern',
  'dice',
  'lab',
  'chamber',
])

/** Sub-overlays that return to Pause when closed during combat (or 'none' during intermission). */
export const PAUSE_SUB_OVERLAYS: ReadonlySet<GameOverlayId> = new Set([
  'settings',
  'controls',
  'stats',
  'retreat',
  'quit',
])

/** Pure Escape-key overlay transition resolver for GameScene (#16). */
export function resolveOverlayOnEscape(
  current: GameOverlayId,
  phase: 'combat' | 'recap' | 'intermission' | 'ended',
): { next: GameOverlayId; leaveGamble?: boolean } {
  if (current === 'none') return { next: 'pause' }
  if (current === 'dice') return { next: 'tavern', leaveGamble: true }
  if (PAUSE_SUB_OVERLAYS.has(current)) {
    return { next: phase === 'combat' || current === 'controls' ? 'pause' : 'none' }
  }
  return { next: 'none' }
}

/** Enforce phase/overlay invariants so stale intermission overlays never leak into combat or ended runs. */
export function sanitizeOverlayForPhase(
  current: GameOverlayId,
  phase: 'combat' | 'recap' | 'intermission' | 'ended',
): GameOverlayId {
  if (phase === 'ended') return 'none'
  if (phase !== 'intermission' && INTERMISSION_ONLY_OVERLAYS.has(current)) return 'none'
  return current
}
