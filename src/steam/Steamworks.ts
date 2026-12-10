/**
 * Steamworks boundary. Uses Electron preload bridge when running under Steam/Electron,
 * and falls back safely to a no-op client in browser / Vitest / non-Steam desktop builds.
 *
 * See docs/STEAM_READINESS.md for Partner Portal + steamworks.js wiring.
 */
export interface SteamClient {
  readonly available: boolean
  unlockAchievement(id: string): void
  /** Replay already-earned local feats so offline unlocks sync when Steam reconnects. */
  syncAchievements(ids: readonly string[]): void
  isOverlayEnabled(): boolean
  getSteamId(): string | null
  getLanguage(): string | null
  readCloud(name: string): Promise<string | null>
  writeCloud(name: string, data: string): Promise<boolean>
}

interface TapkeepSteamBridge {
  available?: boolean
  unlockAchievement?: (id: string) => void | Promise<boolean>
  isOverlayEnabled?: () => boolean
  getSteamId?: () => string | null
  getLanguage?: () => string | null
  readCloud?: (name: string) => Promise<string | null>
  writeCloud?: (name: string, data: string) => Promise<boolean>
}

function getBridge(): TapkeepSteamBridge | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { tapkeepShell?: { steam?: TapkeepSteamBridge } }).tapkeepShell?.steam
}

export function createSteamClient(): SteamClient {
  const bridge = getBridge()
  if (bridge?.available) {
    return {
      available: true,
      unlockAchievement: (id) => {
        void bridge.unlockAchievement?.(id)
      },
      syncAchievements: (ids) => {
        for (const id of ids) void bridge.unlockAchievement?.(id)
      },
      isOverlayEnabled: () => Boolean(bridge.isOverlayEnabled?.()),
      getSteamId: () => bridge.getSteamId?.() ?? null,
      getLanguage: () => bridge.getLanguage?.() ?? null,
      readCloud: (name) => bridge.readCloud?.(name) ?? Promise.resolve(null),
      writeCloud: (name, data) => bridge.writeCloud?.(name, data) ?? Promise.resolve(false),
    }
  }

  return {
    available: false,
    unlockAchievement() {},
    syncAchievements() {},
    isOverlayEnabled() {
      return false
    },
    getSteamId() {
      return null
    },
    getLanguage() {
      return null
    },
    async readCloud() {
      return null
    },
    async writeCloud() {
      return false
    },
  }
}
