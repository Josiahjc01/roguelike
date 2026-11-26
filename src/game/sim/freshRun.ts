import { FRESH_TAP_MS, SHOP_DWELL_S } from '../balance'
import { Big } from '../num/Big'
import juice from '../data/juice.json'
import { UPGRADES } from '../data/upgrades'
import { EventBus } from '../events/bus'
import type { GameEventMap } from '../events/types'
import { RunSim } from './sim'
import { mulberry32 } from './rng'

export type FreshWave = {
  wave: number
  durationS: number
  damage: number
  gold: number
  kills: number
  outcome: string
}

export type FreshReport = {
  seed: number
  reason: 'death' | 'forfeit' | 'timeout'
  wave: number
  cleared: number
  totalSeconds: number
  combatWallSeconds: number
  shopSeconds: number
  shops: number
  kills: number
  tap: number
  goldLeft: number
  crowns: number
  castleHp: number
  levels: Record<string, number>
  waves: FreshWave[]
}

const HANDS = UPGRADES.filter((upgrade) => upgrade.section === 'hands')

function buyNextHand(sim: RunSim): boolean {
  const affordable = HANDS.filter((upgrade) => {
    const cost = sim.cost(upgrade.id)
    return cost != null && sim.gold.gte(cost)
  })
  if (affordable.length === 0) return false
  affordable.sort((a, b) => {
    const costA = sim.cost(a.id) ?? Big.zero
    const costB = sim.cost(b.id) ?? Big.zero
    if (!costA.eq(costB)) return costA.lt(costB) ? -1 : 1
    return HANDS.indexOf(a) - HANDS.indexOf(b)
  })
  return sim.buy(affordable[0].id)
}

/**
 * A first-time tapper: no meta, buys only hand upgrades, taps the front enemy
 * four times a second, and spends a few seconds reading the shop.
 * Not a player feature.
 */
export function simulateFreshRun(seed = 1, metaRanks: Record<string, number> = {}): FreshReport {
  const bus = new EventBus<GameEventMap>()
  const sim = new RunSim({ bus, metaRanks, rng: mulberry32(seed) })
  bus.on('onCrit', () => sim.requestHitstop(juice.hitstop.critMs))
  bus.on('onKill', (event) => {
    if (event.isBoss) sim.requestHitstop(juice.hitstop.bossDeathMs)
  })

  let wall = 0
  let shops = 0
  let tapAcc = 0
  let guard = 0
  while (sim.phase !== 'ended' && guard < 50000) {
    guard++
    if (sim.phase === 'recap') {
      sim.openShop()
      continue
    }
    if (sim.phase === 'intermission') {
      let bought = true
      while (bought) bought = buyNextHand(sim)
      shops += 1
      wall += SHOP_DWELL_S
      sim.beginNextWave()
      continue
    }
    wall += 0.05
    tapAcc += 50
    while (tapAcc >= FRESH_TAP_MS) {
      tapAcc -= FRESH_TAP_MS
      sim.tapFront()
    }
    sim.update(50)
  }

  return {
    seed,
    reason: sim.result?.reason ?? 'timeout',
    wave: sim.result?.wave ?? sim.wave,
    cleared: sim.highestCleared,
    totalSeconds: Math.round(wall * 10) / 10,
    combatWallSeconds: Math.round((wall - shops * SHOP_DWELL_S) * 10) / 10,
    shopSeconds: Math.round(shops * SHOP_DWELL_S * 10) / 10,
    shops,
    kills: sim.kills,
    tap: Math.round(sim.stats.tapDamage.toNumber() * 10) / 10,
    goldLeft: sim.gold.toNumber(),
    crowns: sim.result?.crowns.toNumber() ?? 0,
    castleHp: Math.round(sim.castleHp.toNumber()),
    levels: Object.fromEntries(HANDS.map((upgrade) => [upgrade.id, sim.level(upgrade.id)])),
    waves: sim.waveStats.map((stat) => ({
      wave: stat.wave,
      durationS: stat.durationS,
    damage: stat.castleDamageTaken.toNumber(),
    gold: stat.goldEarned.toNumber(),
      kills: stat.kills,
      outcome: stat.outcome,
    })),
  }
}
