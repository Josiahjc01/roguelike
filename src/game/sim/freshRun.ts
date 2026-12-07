import { FRESH_TAP_MS, SHOP_DWELL_S } from '../balance'
import { Big } from '../num/Big'
import juice from '../data/juice.json'
import { UPGRADES } from '../data/upgrades'
import { EventBus } from '../events/bus'
import type { GameEventMap } from '../events/types'
import { LEGACY_MAX_STAGE, LEGACY_NODES } from '../../modules/legacyPrestige'
import { doctrineAvailableAtWave, type BuildDoctrineId } from '../../modules/buildIdentity'
import { SaveGame } from '../save/save'
import { MemoryBackend } from '../save/storage'
import { session } from '../session'
import { RunSim } from './sim'
import { mulberry32 } from './rng'

export type FreshWave = {
  wave: number
  durationS: number
  killTimeS: number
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
  doctrine: BuildDoctrineId | null
  damageBreakdown: { tap: number; crit: number; tower: number }
  levels: Record<string, number>
  waves: FreshWave[]
}

/** Skip War Horn Drill in the pacing harness (active ability; not part of the tap spine). */
const HANDS = UPGRADES.filter((upgrade) => upgrade.branch === 'hands' && upgrade.id !== 'tap_war_horn')
const BRIAR_YARD = UPGRADES.filter(
  (u) => u.id === 'cas_briar_moat' || u.id === 'cas_spiked_moat' || u.id === 'tap_shield_cracker' || u.id === 'tap_damage',
)
const TOWER_BULWARK = UPGRADES.filter(
  (u) => u.id === 'cas_archer_tower' || u.id === 'cas_tower_boost' || u.id === 'cas_stone_walls' || u.id === 'tap_damage',
)

function buyFromPool(sim: RunSim, pool: typeof UPGRADES): boolean {
  const affordable = pool.filter((upgrade) => {
    const cost = sim.cost(upgrade.id)
    return cost != null && sim.gold.gte(cost)
  })
  if (affordable.length === 0) return false
  affordable.sort((a, b) => {
    const costA = sim.cost(a.id) ?? Big.zero
    const costB = sim.cost(b.id) ?? Big.zero
    if (!costA.eq(costB)) return costA.lt(costB) ? -1 : 1
    return pool.indexOf(a) - pool.indexOf(b)
  })
  return sim.buy(affordable[0].id)
}

export type LegacyPillarPreset = 'might_only' | 'tower_only' | 'balanced_max'

/** Build a full-max Legacy stage map for balance harnesses. */
export function maxedLegacyStages(): Record<string, number> {
  const stages: Record<string, number> = { legacy_heart: 1 }
  for (const node of LEGACY_NODES) {
    if (node.free) continue
    stages[node.id] = LEGACY_MAX_STAGE
  }
  return stages
}

/** Build partial or full Legacy pillar presets for soft-wall harness testing. */
export function pillarLegacyStages(preset: LegacyPillarPreset): Record<string, number> {
  if (preset === 'balanced_max') return maxedLegacyStages()
  const stages: Record<string, number> = { legacy_heart: 1 }
  for (const node of LEGACY_NODES) {
    if (node.free) continue
    if (preset === 'might_only' && (node.branch === 'might' || node.id.includes('might') || node.id.includes('crit') || node.id.includes('fury'))) {
      stages[node.id] = LEGACY_MAX_STAGE
    } else if (
      preset === 'tower_only' &&
      (node.branch === 'tower' || node.id.includes('tower') || node.id.includes('bastion') || node.id.includes('wall') || node.id.includes('aegis'))
    ) {
      stages[node.id] = LEGACY_MAX_STAGE
    }
  }
  return stages
}

export type FreshRunOptions = {
  tapIntervalMs?: number
  /** Legacy stages to apply for post-Legacy pacing harnesses. */
  legacyStages?: Record<string, number>
  /** Optional build doctrine to commit to once Wave 15 is reached. */
  doctrine?: BuildDoctrineId | null
  /** Optional Ascension modifiers for the simulated run. */
  ascensionMods?: string[]
  /** Optional shop buying focus ('hands' | 'briar' | 'tower'). */
  buyStrategy?: 'hands' | 'briar' | 'tower'
  /** Optional wave ceiling to stop simulation early (for telemetry/harnesses). */
  maxWaves?: number
}

export function simulateFreshRun(
  seed = 1,
  metaRanks: Record<string, number> = {},
  tapIntervalMsOrOpts: number | FreshRunOptions = FRESH_TAP_MS,
): FreshReport {
  const opts: FreshRunOptions =
    typeof tapIntervalMsOrOpts === 'number' ? { tapIntervalMs: tapIntervalMsOrOpts } : tapIntervalMsOrOpts
  const tapIntervalMs = opts.tapIntervalMs ?? FRESH_TAP_MS
  const bus = new EventBus<GameEventMap>()
  const prevSave = session.save
  let harnessSave: SaveGame | null = null
  if (opts.legacyStages) {
    harnessSave = new SaveGame(new MemoryBackend())
    void harnessSave.load()
    harnessSave.data.legacyStages = { ...opts.legacyStages }
    session.save = harnessSave
  }
  try {
    const sim = new RunSim({
      bus,
      metaRanks,
      rng: mulberry32(seed),
      seed,
      ascensionMods: opts.ascensionMods,
    })
    bus.on('onCrit', () => sim.requestHitstop(juice.hitstop.critMs))
    bus.on('onKill', (event) => {
      if (event.isBoss) sim.requestHitstop(juice.hitstop.bossDeathMs)
    })

    const buyPool =
      opts.buyStrategy === 'briar' ? BRIAR_YARD : opts.buyStrategy === 'tower' ? TOWER_BULWARK : HANDS

    let wall = 0
    let shops = 0
    let tapAcc = 0
    let guard = 0
    while (sim.phase !== 'ended' && guard < 160000) {
      guard++
      if (opts.maxWaves && sim.highestCleared >= opts.maxWaves) break
      if (opts.doctrine && sim.doctrine === null && doctrineAvailableAtWave(sim.wave)) {
        sim.chooseDoctrine(opts.doctrine)
      }
      if (sim.phase === 'recap') {
        sim.openShop()
        continue
      }
      if (sim.phase === 'intermission') {
        let bought = true
        while (bought) bought = buyFromPool(sim, buyPool)
        shops += 1
        wall += SHOP_DWELL_S
        sim.beginNextWave()
        continue
      }
      wall += 0.05
      tapAcc += 50
      while (tapAcc >= tapIntervalMs) {
        tapAcc -= tapIntervalMs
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
      doctrine: sim.doctrine,
      damageBreakdown: { ...sim.damageBySource },
      levels: Object.fromEntries(HANDS.map((upgrade) => [upgrade.id, sim.level(upgrade.id)])),
      waves: sim.waveStats.map((stat) => ({
        wave: stat.wave,
        durationS: stat.durationS,
        killTimeS: stat.killTimeS ?? stat.durationS,
        damage: stat.castleDamageTaken.toNumber(),
        gold: stat.goldEarned.toNumber(),
        kills: stat.kills,
        outcome: stat.outcome,
      })),
    }
  } finally {
    if (harnessSave) session.save = prevSave
  }
}
