import { createSteamClient } from '../../steam/Steamworks'

export interface SaveBackend {
  load(key: string): Promise<string | null>
  save(key: string, value: string): Promise<void>
  clear(key: string): Promise<void>
}

interface ElectronSaveBridge {
  loadSave?: (key: string) => Promise<string | null>
  writeSave?: (key: string, value: string) => Promise<void>
  clearSave?: (key: string) => Promise<void>
}

export class MemoryBackend implements SaveBackend {
  private data = new Map<string, string>()
  async load(key: string): Promise<string | null> {
    return this.data.get(key) ?? null
  }
  async save(key: string, value: string): Promise<void> {
    this.data.set(key, value)
  }
  async clear(key: string): Promise<void> {
    this.data.delete(key)
  }
}

export class LocalStorageBackend implements SaveBackend {
  async load(key: string): Promise<string | null> {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  async save(key: string, value: string): Promise<void> {
    try {
      localStorage.setItem(key, value)
    } catch {
      /* private mode */
    }
  }
  async clear(key: string): Promise<void> {
    try {
      localStorage.removeItem(key)
    } catch {
      /* private mode */
    }
  }
}

export class DesktopCloudBackend implements SaveBackend {
  constructor(
    private readonly fileBridge: ElectronSaveBridge | undefined,
    private readonly fallback: SaveBackend,
  ) {}

  async load(key: string): Promise<string | null> {
    const steam = createSteamClient()
    if (steam.available) {
      const cloud = await steam.readCloud(`${key}.json`)
      if (cloud !== null) return cloud
    }
    if (this.fileBridge?.loadSave) {
      const disk = await this.fileBridge.loadSave(key)
      if (disk !== null) return disk
    }
    return this.fallback.load(key)
  }

  async save(key: string, value: string): Promise<void> {
    const steam = createSteamClient()
    if (steam.available) {
      await steam.writeCloud(`${key}.json`, value)
    }
    if (this.fileBridge?.writeSave) {
      await this.fileBridge.writeSave(key, value)
      return
    }
    await this.fallback.save(key, value)
  }

  async clear(key: string): Promise<void> {
    if (this.fileBridge?.clearSave) {
      await this.fileBridge.clearSave(key)
      return
    }
    await this.fallback.clear(key)
  }
}

export function createSaveBackend(): SaveBackend {
  const fileBridge =
    typeof window !== 'undefined'
      ? (window as unknown as { tapkeepShell?: ElectronSaveBridge }).tapkeepShell
      : undefined
  const webFallback = typeof localStorage === 'undefined' ? new MemoryBackend() : new LocalStorageBackend()
  if (fileBridge?.loadSave || createSteamClient().available) {
    return new DesktopCloudBackend(fileBridge, webFallback)
  }
  return webFallback
}
