import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '..')

describe('actor animation backlog wiring', () => {
  it('GameScene owns boss special wind-up, mole burrow, and gate bite helpers', () => {
    const src = readFileSync(resolve(root, 'src/game/view/GameScene.ts'), 'utf8')
    expect(src).toContain('playBossSpecialAnim')
    expect(src).toContain('tickMoleBurrow')
    expect(src).toContain('gateBiteOffset')
    expect(src).toContain('spawnMoleDirtPuff')
    expect(src).toContain("burrow?: 'surface' | 'diving' | 'under' | 'rising'")
  })

  it('juice ships a persistent Phantom Hand companion for auto-tap', () => {
    const src = readFileSync(resolve(root, 'src/game/view/juice.ts'), 'utf8')
    expect(src).toContain('ensurePhantomHand')
    expect(src).toContain('leg_mgt_4')
    expect(src).toContain('phantomHand')
  })
})
