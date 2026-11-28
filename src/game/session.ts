import { EventBus } from './events/bus'
import type { GameEventMap } from './events/types'
import type { SaveGame } from './save/save'
import type { RunSim } from './sim/sim'

export const session = {
  bus: new EventBus<GameEventMap>(),
  save: null as SaveGame | null,
  sim: null as RunSim | null,
  devOpen: false,
  showFps: false,
  showHitboxes: false,
  autoTapRate: 0,
  jumpWave: 5,
  runToken: 0,
  /** Mouse wheel (dy > 0 = down), routed by DevScene to the active screen's list. */
  wheel: null as null | ((dy: number) => void),
  /** Active scene's screen router for dev commands (returns a note on failure). */
  openScreen: null as null | ((id: string) => string | null),
  pointer: null as null | ((pointer: { id: number; x: number; y: number }, phase: 'down' | 'up' | 'move') => void),
}

const listeners = new Set<() => void>()

export function onSession(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function pokeSession(): void {
  for (const fn of listeners) fn()
}
