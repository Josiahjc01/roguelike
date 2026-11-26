import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GAME_TITLE, INTERNAL_HEIGHT, INTERNAL_WIDTH } from '../src/game/config'
import { derive } from '../src/game/sim/derive'
import { isAllowedEffect } from '../src/game/data/effects'
import { META_NODES } from '../src/game/data/meta'
import { UPGRADES } from '../src/game/data/upgrades'
import { crownsFor } from '../src/game/balance'
import { planWave } from '../src/game/data/waves'
import { waveStatsToCsv, type WaveStat } from '../src/game/sim/csv'
import { Big } from '../src/game/num/Big'
import { computeDisplayScale } from '../src/game/view/scale'
import juice from '../src/game/data/juice.json'
import { MENU_LABEL } from '../src/modules/menuScreens'

describe('phase 1 rules', () => {
  it('locks the title and the 640x360 buffer', () => {
    expect(GAME_TITLE).toBe('Tapkeep')
    expect(INTERNAL_WIDTH).toBe(640)
    expect(INTERNAL_HEIGHT).toBe(360)
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { name: string; build: { productName: string } }
    expect(pkg.name).toBe('tapkeep')
    expect(pkg.build.productName).toBe(GAME_TITLE)
    expect(readFileSync('index.html', 'utf8')).toContain(`<title>${GAME_TITLE}</title>`)
    expect(readFileSync('README.md', 'utf8')).toContain(GAME_TITLE)
  })

  it('integer-scales when the viewport can hold the buffer', () => {
    expect(computeDisplayScale(1920, 1080)).toEqual({ scale: 3, integer: true })
    expect(computeDisplayScale(1280, 720)).toEqual({ scale: 2, integer: true })
    expect(computeDisplayScale(800, 600).integer).toBe(true)
    expect(computeDisplayScale(390, 844).integer).toBe(false)
    expect(computeDisplayScale(844, 390)).toEqual({ scale: 1, integer: true })
    expect(computeDisplayScale(1920, 1080, 1)).toEqual({ scale: 1, integer: true })
    expect(computeDisplayScale(1920, 1080, 4)).toEqual({ scale: 3, integer: true })
    expect(INTERNAL_WIDTH).toBe(640)
    expect(INTERNAL_HEIGHT).toBe(360)
    expect(MENU_LABEL.tavern).toBe('Tavern')
    expect(MENU_LABEL.researchLab).toBe('Lab')
    expect(MENU_LABEL.waveResults).not.toBe(MENU_LABEL.stats)
  })

  it('keeps screenshake off for hits and tiny for the gate and bosses', () => {
    expect(juice.shake.hitPx).toBe(0)
    expect(juice.shake.critPx).toBe(0)
    expect(juice.shake.castleDamagePx).toBeGreaterThanOrEqual(1)
    expect(juice.shake.castleDamagePx).toBeLessThanOrEqual(2)
    expect(juice.shake.bossDeathPx).toBeGreaterThanOrEqual(1)
    expect(juice.shake.bossDeathPx).toBeLessThanOrEqual(2)
    expect(juice.hitstop.hitMs).toBe(0)
  })

  it('has no idle damage path and keeps lightning a small tap echo', () => {
    const levels: Record<string, number> = {}
    for (const upgrade of UPGRADES) {
      for (const effect of upgrade.effects) expect(isAllowedEffect(effect.kind)).toBe(true)
      if (upgrade.id === 'pennyStorm' || upgrade.id === 'whetstone' || upgrade.id === 'bigSwings') levels[upgrade.id] = upgrade.maxLevel
    }
    for (const node of META_NODES) {
      for (const effect of node.effects) expect(isAllowedEffect(effect.kind)).toBe(true)
      expect(node.effects.some((effect) => effect.kind === 'lightning')).toBe(false)
    }
    const stats = derive({}, levels)
    const bolt = stats.lightningDamage.div(stats.lightningInterval)
    const tapping = stats.tapDamage.times(4)
    expect(bolt.lt(tapping.times(0.15))).toBe(true)
    const gateOnly = derive({}, { extraStone: 6, ironBands: 5, dampMoss: 5 })
    expect(gateOnly.tapDamage.eq(derive({}, {}).tapDamage)).toBe(true)
  })

  it('pays a cleared wave 1 enough crowns for the cheapest meta node', () => {
    const kills = planWave(1).reduce((sum, group) => sum + group.count, 0)
    const crowns = crownsFor({ clearedWaves: 1, kills, bosses: 0 })
    const cheapest = Math.min(...META_NODES.filter((node) => node.requires.length === 0).map((node) => node.costs[0]))
    expect(crowns.gte(cheapest)).toBe(true)
  })

  it('writes the wave csv with kill time, gold, and castle damage', () => {
    const rows: WaveStat[] = [
      {
        wave: 1,
        killTimeS: 12.5,
        goldEarned: Big.from(24),
        castleDamageTaken: Big.from(0),
        kills: 6,
        taps: 8,
        hits: 6,
        killsByType: { goblin: 6 },
        outcome: 'cleared',
        durationS: 12.5,
      },
    ]
    const csv = waveStatsToCsv(rows)
    expect(csv.startsWith('wave,kill_time_s,gold_earned,castle_damage_taken,kills,outcome\n')).toBe(true)
    expect(csv).toContain('1,12.50,24,0,6,cleared')
  })
})
