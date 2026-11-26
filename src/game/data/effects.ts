export type EffectKind =
  | 'tapFlat'
  | 'tapPct'
  | 'critChance'
  | 'critMult'
  | 'goldPct'
  | 'maxHp'
  | 'armor'
  | 'regen'
  | 'globalSlow'
  | 'zoneSlow'
  | 'lightning'

export type Effect = { kind: EffectKind; amount: number }

const TAP_KINDS = new Set<EffectKind>(['tapFlat', 'tapPct', 'critChance', 'critMult'])
const SUPPORT_KINDS = new Set<EffectKind>(['goldPct', 'maxHp', 'armor', 'regen', 'globalSlow', 'zoneSlow', 'lightning'])

export function isTapEffect(kind: EffectKind): boolean {
  return TAP_KINDS.has(kind)
}

export function isAllowedEffect(kind: EffectKind): boolean {
  return TAP_KINDS.has(kind) || SUPPORT_KINDS.has(kind)
}

export function effectLine(kind: EffectKind, amount: number): string {
  const n = Math.round(amount * 100) / 100
  const pct = `${Math.round(amount * 100)}%`
  switch (kind) {
    case 'tapFlat':
      return `+${n} tap damage`
    case 'tapPct':
      return `+${pct} tap damage`
    case 'critChance':
      return `+${pct} crit chance`
    case 'critMult':
      return `+${n} crit power`
    case 'goldPct':
      return `+${pct} gold`
    case 'maxHp':
      return `+${n} gate HP`
    case 'armor':
      return `+${n} armor`
    case 'regen':
      return `+${n} HP/s`
    case 'globalSlow':
      return `+${pct} slow`
    case 'zoneSlow':
      return `+${pct} briar slow`
    case 'lightning':
      return `bolt ${pct} of a tap`
    default: {
      const neverKind: never = kind
      return neverKind
    }
  }
}
