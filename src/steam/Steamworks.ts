/**
 * Steamworks boundary. Phase 1 always uses the stub.
 * Achievements and cloud saves can be wired here without touching combat.
 */
export interface SteamClient {
  readonly available: boolean
  unlockAchievement(id: string): void
  readCloud(name: string): Promise<string | null>
  writeCloud(name: string, data: string): Promise<boolean>
}

export function createSteamClient(): SteamClient {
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
