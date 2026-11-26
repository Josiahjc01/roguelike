import { BASE_CRIT, BASE_CRIT_MULT, BASE_HP, BASE_TAP, CRIT_CAP, GLOBAL_SLOW_CAP, LIGHTNING_INTERVAL, SLOW_RADIUS, ZONE_SLOW_CAP, clamp } from '../balance'
import { Big } from '../num/Big'
import type { Effect } from '../data/effects'
import { META_NODES } from '../data/meta'
import { relicById, type HeldRelic } from '../data/relics'
import { CASTLE_HP_PER_LEVEL } from '../../modules/castleUpgrades'
import { researchTapPct } from '../../modules/researchLab'
import { UPGRADES } from '../data/upgrades'

export type Ranks = Record<string, number>

export type Derived = {
  tapDamage: Big
  critChance: number
  critMult: number
  goldMult: number
  maxHp: Big
  armor: number
  regen: number
  globalSlow: number
  zoneSlow: number
  slowRadius: number
  lightningInterval: number
  lightningDamage: Big
}

export type StatOverrides = {
  tap?: number | null
  crit?: number | null
}

export function derive(
  meta: Ranks,
  levels: Ranks,
  overrides?: StatOverrides,
  relics: HeldRelic[] = [],
  run?: { castleLevel?: number; researchRanks?: Record<string, number> },
): Derived {
  let tapFlat = Big.zero
  let tapPct = 0
  let critChance = BASE_CRIT
  let critMult = BASE_CRIT_MULT
  let goldPct = 0
  let maxHp = Big.from(BASE_HP)
  let armor = 0
  let regen = 0
  let globalSlow = 0
  let zoneSlow = 0
  let lightningFraction = 0

  const apply = (effects: Effect[], n: number) => {
    if (n <= 0) return
    for (const effect of effects) {
      const value = effect.amount * n
      switch (effect.kind) {
        case 'tapFlat':
          tapFlat = tapFlat.plus(value)
          break
        case 'tapPct':
          tapPct += value
          break
        case 'critChance':
          critChance += value
          break
        case 'critMult':
          critMult += value
          break
        case 'goldPct':
          goldPct += value
          break
        case 'maxHp':
          maxHp = maxHp.plus(value)
          break
        case 'armor':
          armor += value
          break
        case 'regen':
          regen += value
          break
        case 'globalSlow':
          globalSlow += value
          break
        case 'zoneSlow':
          zoneSlow += value
          break
        case 'lightning':
          lightningFraction += value
          break
        default: {
          const neverKind: never = effect.kind
          throw new Error(`Unknown effect ${neverKind}`)
        }
      }
    }
  }

  for (const node of META_NODES) apply(node.effects, meta[node.id] ?? 0)
  for (const upgrade of UPGRADES) apply(upgrade.effects, levels[upgrade.id] ?? 0)
  for (const held of relics) {
    const relic = relicById(held.id)
    if (relic) apply(relic.effects, held.stacks)
  }
  maxHp = maxHp.plus((run?.castleLevel ?? 0) * CASTLE_HP_PER_LEVEL)
  tapPct += researchTapPct(run?.researchRanks ?? {})

  critChance = clamp(critChance, 0, CRIT_CAP)
  zoneSlow = clamp(zoneSlow, 0, ZONE_SLOW_CAP)
  globalSlow = clamp(globalSlow, 0, GLOBAL_SLOW_CAP)
  const tapDamage =
    overrides?.tap != null ? Big.from(overrides.tap) : Big.from(BASE_TAP).plus(tapFlat).times(1 + tapPct)
  const finalCrit = overrides?.crit != null ? clamp(overrides.crit, 0, 1) : critChance
  const slowed = zoneSlow > 0 || globalSlow > 0

  return {
    tapDamage,
    critChance: finalCrit,
    critMult,
    goldMult: 1 + goldPct,
    maxHp,
    armor,
    regen,
    globalSlow,
    zoneSlow,
    slowRadius: slowed ? SLOW_RADIUS : 0,
    lightningInterval: lightningFraction > 0 ? LIGHTNING_INTERVAL : 0,
    lightningDamage: lightningFraction > 0 ? tapDamage.times(lightningFraction) : Big.zero,
  }
}
