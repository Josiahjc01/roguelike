import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { session } from '../src/game/session'
import { createSteamClient } from '../src/steam/Steamworks'

type FakeWindow = { tapkeepShell?: { steam?: Record<string, unknown> } }

function ensureWindow(): FakeWindow {
  const g = globalThis as { window?: FakeWindow }
  if (!g.window) g.window = {}
  return g.window
}

describe('Steamworks client skeleton', () => {
  beforeEach(() => {
    ensureWindow().tapkeepShell = undefined
  })

  it('no-ops safely when Steam is unavailable', async () => {
    const steam = createSteamClient()
    expect(steam.available).toBe(false)
    expect(() => steam.unlockAchievement('first-blood')).not.toThrow()
    expect(() => steam.syncAchievements(['first-blood', 'wave-5'])).not.toThrow()
    expect(steam.isOverlayEnabled()).toBe(false)
    expect(steam.getSteamId()).toBeNull()
    expect(steam.getLanguage()).toBeNull()
    await expect(steam.readCloud('save.json')).resolves.toBeNull()
    await expect(steam.writeCloud('save.json', '{}')).resolves.toBe(false)
  })

  it('forwards achievement unlocks through the Electron bridge', () => {
    const unlock = vi.fn()
    ensureWindow().tapkeepShell = {
      steam: {
        available: true,
        unlockAchievement: unlock,
        isOverlayEnabled: () => false,
        getSteamId: () => '42',
        getLanguage: () => 'english',
        readCloud: async () => null,
        writeCloud: async () => true,
      },
    }
    const steam = createSteamClient()
    expect(steam.available).toBe(true)
    steam.unlockAchievement('boss')
    steam.syncAchievements(['crown', 'spy'])
    expect(unlock).toHaveBeenCalledWith('boss')
    expect(unlock).toHaveBeenCalledWith('crown')
    expect(unlock).toHaveBeenCalledWith('spy')
    expect(steam.getSteamId()).toBe('42')
    expect(steam.getLanguage()).toBe('english')
  })

  it('bindSteam wires onAchievement without requiring Steam', async () => {
    vi.resetModules()
    const { bindSteam } = await import('../src/steam/bindSteam')
    const bus = new EventBus<GameEventMap>()
    session.bus = bus
    session.save = {
      data: { achievements: ['first-blood'] },
    } as never
    expect(() => bindSteam(bus)).not.toThrow()
    expect(() => bus.emit('onAchievement', { id: 'wave-5' })).not.toThrow()
  })
})
