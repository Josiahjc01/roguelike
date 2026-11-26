export interface SaveBackend {
  load(key: string): Promise<string | null>
  save(key: string, value: string): Promise<void>
  clear(key: string): Promise<void>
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

export function createSaveBackend(): SaveBackend {
  if (typeof localStorage === 'undefined') return new MemoryBackend()
  return new LocalStorageBackend()
}
