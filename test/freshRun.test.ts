import { describe, expect, it } from 'vitest'
import { META_NODES, metaRequirementsMet } from '../src/game/data/meta'
import { simulateFreshRun } from '../src/game/sim/freshRun'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'

// Crown tree v1.4: Keen Tap was replaced by Royal Seal (root) -> Scepter Might (+25% tap per level).
const TAP_NODE = 'cr_sc_might'

function buyAll(id: string, bank: number, ranks: Record<string, number>, maxBuys = Infinity): number {
  const node = META_NODES.find((entry) => entry.id === id)
  if (!node) throw new Error(`${id} is missing`)
  let left = bank
  let bought = 0
  while ((ranks[id] ?? 0) < node.maxRank && bought < maxBuys) {
    const rank = ranks[id] ?? 0
    const cost = node.costs[rank] ?? node.costs[node.costs.length - 1]
    if (!metaRequirementsMet(node, ranks) || cost > left) break
    left -= cost
    ranks[id] = rank + 1
    bought += 1
  }
  return left
}

function spendKeenTap(bank: number, ranks: Record<string, number>): number {
  const left = buyAll('cr_royal_seal', bank, ranks)
  return buyAll(TAP_NODE, left, ranks, 1)
}

function format(report: ReturnType<typeof simulateFreshRun>): string {
  const waves = report.waves
    .map((wave) => `  w${wave.wave} ${wave.outcome} ${wave.durationS}s dmg ${wave.damage} gold ${wave.gold}`)
    .join('\n')
  return [
    `seed ${report.seed} ${report.reason} on wave ${report.wave} (cleared ${report.cleared})`,
    `total ${report.totalSeconds}s combat ${report.combatWallSeconds}s shops ${report.shopSeconds}s`,
    `tap ${report.tap} gold ${report.goldLeft} hp ${report.castleHp} kills ${report.kills}`,
    `levels ${JSON.stringify(report.levels)}`,
    waves,
  ].join('\n')
}

describe('fresh first run pacing', () => {
  it('an idle gate falls on wave 1 or 2', () => {
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(1) })
    let elapsed = 0
    while (sim.phase !== 'ended' && elapsed < 120) {
      sim.update(50)
      elapsed += 0.05
    }
    expect(sim.phase).toBe('ended')
    expect(sim.result?.reason).toBe('death')
    expect(sim.wave).toBeLessThanOrEqual(2)
  })

  it('a tap-focused first run lasts 5 to 7 minutes', () => {
    const reports = [1, 2, 3].map((seed) => simulateFreshRun(seed))
    const detail = reports.map(format).join('\n\n')
    for (const report of reports) {
      expect(report.reason, detail).toBe('death')
      expect(report.totalSeconds, detail).toBeGreaterThanOrEqual(5 * 60)
      expect(report.totalSeconds, detail).toBeLessThanOrEqual(7 * 60)
    }
  })

  it('each later run that buys a Scepter Might rank lasts 3 to 4.5 minutes longer', () => {
    const lines: string[] = []
    for (const seed of [1, 2, 3]) {
      const ranks: Record<string, number> = {}
      let bank = 0
      const times: number[] = []
      for (let run = 0; run < 3; run++) {
        const report = simulateFreshRun(seed, { ...ranks })
        times.push(report.totalSeconds)
        bank += report.crowns
        const before = ranks[TAP_NODE] ?? 0
        bank = spendKeenTap(bank, ranks)
        if (run < 2) expect(ranks[TAP_NODE], format(report)).toBe(before + 1)
        lines.push(`seed ${seed} run ${run + 1} ${format(report)} might ${ranks[TAP_NODE]}`)
      }
      const detail = lines.join('\n\n')
      expect(times[1] - times[0], detail).toBeGreaterThanOrEqual(3 * 60)
      expect(times[1] - times[0], detail).toBeLessThanOrEqual(4.5 * 60)
      expect(times[2] - times[1], detail).toBeGreaterThanOrEqual(3 * 60)
      expect(times[2] - times[1], detail).toBeLessThanOrEqual(4.5 * 60)
    }
  })
})
