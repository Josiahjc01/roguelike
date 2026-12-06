import { describe, expect, it } from 'vitest'
import { isMenuScreenId } from '../src/modules/menuScreens'

/**
 * Phaser SceneSystems.start only writes settings.data when a payload is truthy.
 * Omitting data after start('meta', { screen: 'crown' }) leaves the stale screen.
 * Callers must always pass { screen: 'main' } when returning home.
 */
describe('player-feel navigation contract', () => {
  it('treats only explicit menu ids as valid screens', () => {
    expect(isMenuScreenId('main')).toBe(true)
    expect(isMenuScreenId('crown')).toBe(true)
    expect(isMenuScreenId('legacy')).toBe(true)
    expect(isMenuScreenId('')).toBe(false)
    expect(isMenuScreenId('menu')).toBe(false)
  })

  it('resolves home when start payload has no screen', () => {
    const resolve = (data?: { screen?: string }) =>
      data?.screen && isMenuScreenId(data.screen) ? data.screen : 'main'

    expect(resolve(undefined)).toBe('main')
    expect(resolve({})).toBe('main')
    expect(resolve({ screen: 'main' })).toBe('main')
    expect(resolve({ screen: 'crown' })).toBe('crown')
  })
})
