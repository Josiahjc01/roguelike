import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(path, 'utf8')

describe('cursor audit Must wiring', () => {
  it('draws the Crown Tree without a blanking WebGL mask', () => {
    const src = read('src/game/view/screens/crownTree.ts')
    expect(src).not.toMatch(/createGeometryMask/)
    expect(src).not.toMatch(/createBitmapMask/)
    expect(src).toMatch(/treeLayer/)
    expect(src).toMatch(/Number\.isFinite\(n\.tier\)/)
    expect(src).toMatch(/Cover pan overflow/)
    expect(src).toMatch(/screenY < treeTop/)
  })

  it('keeps the relic set-chase list unmasked so all seven sets can draw', () => {
    const src = read('src/game/view/relicChamber.ts')
    expect(src).not.toMatch(/createGeometryMask/)
    expect(src).toMatch(/rowH = 28/)
  })

  it('spawns existing tavern NPC sprites on the painted interior', () => {
    const src = read('src/game/view/screens/tavern.ts')
    expect(src).toMatch(/spawnTavernCast/)
    expect(src).toMatch(/tavern_npcs_anim/)
    expect(src).not.toMatch(/barBob/)
    expect(src).not.toMatch(/spyEyeL/)
  })

  it('replaces window.prompt wager with an in-canvas field', () => {
    const src = read('src/game/view/screens/dice.ts')
    expect(src).not.toMatch(/window\.prompt/)
    expect(src).toMatch(/handleDiceWagerKey/)
    expect(src).toMatch(/Custom wager/)
  })

  it('tucks dice under the cup lip during shake', () => {
    const motion = read('src/game/view/motion.ts')
    const cup = read('src/game/view/diceCup.ts')
    expect(motion).toMatch(/tuckDieInCup/)
    expect(motion).toMatch(/syncCupLip/)
    expect(cup).toMatch(/keepFrontLip/)
  })

  it('launches DevScene only in DEV or ?qa', () => {
    const src = read('src/game/view/BootScene.ts')
    expect(src).toMatch(/import\.meta\.env\.DEV \|\| qa/)
    expect(src).toMatch(/scene\.launch\('dev'\)/)
  })

  it('hides combat HUD helpers on modal screens', () => {
    const src = read('src/game/view/GameScene.ts')
    expect(src).toMatch(/applyHudVisibility/)
    expect(src).toMatch(/sim\.phase === 'combat' && this\.overlay === 'none'/)
  })

  it('keeps the combat tip row clear of the War Horn chip', () => {
    const src = read('src/game/view/GameScene.ts')
    expect(src).toMatch(/setMaxWidth\(hornUnlocked\(sim\.bossKills\) \? 180 : 280\)/)
    expect(src).toMatch(/`\$\{left\}% remaining · \$\{alive\} alive`/)
  })
})
