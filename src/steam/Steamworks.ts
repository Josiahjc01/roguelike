/**
 * Steamworks boundary. Uses Electron preload bridge when running under Steam/Electron,
 * and falls back safely to a no-op client in browser previews.
 */
export interface SteamClient {
  readonly available: boolean
  unlockAchievement(id: string): void
  readCloud(name: string): Promise<string | null>
  writeCloud(name: string, data: string): Promise<boolean>
}

interface TapkeepSteamBridge {
  available?: boolean
  unlockAchievement?: (id: string) => void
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
      unlockAchievement: (id) => bridge.unlockAchievement?.(id),
      readCloud: (name) => bridge.readCloud?.(name) ?? Promise.resolve(null),
      writeCloud: (name, data) => bridge.writeCloud?.(name, data) ?? Promise.resolve(false),
    }
  }

  return {
    available: false,
    unlockAchievement() {},
    async readCloud() {
      return null
    },
    async writeCloud() {
      return false
    },
  }
}
