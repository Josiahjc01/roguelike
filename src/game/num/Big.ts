import Decimal from 'break_eternity.js'

/**
 * Every endlessly scaling quantity (HP, damage, gold, crowns, costs) is a Big.
 * break_eternity sits behind this class so a later swap does not touch gameplay.
 */
const SUFFIXES = ['', 'K', 'M', 'B', 'T'] as const

export class Big {
  private constructor(private readonly value: Decimal) {}

  static readonly zero = new Big(new Decimal(0))
  static readonly one = new Big(new Decimal(1))

  static from(source: number | string | Big): Big {
    if (source instanceof Big) return source
    if (typeof source === 'number' && !Number.isFinite(source)) {
      throw new Error(`Big.from rejected ${source}`)
    }
    return new Big(new Decimal(source))
  }

  static fromJSON(source: unknown): Big {
    if (typeof source === 'number' && Number.isFinite(source)) return Big.from(source)
    if (typeof source === 'string' && source.trim() !== '') {
      try {
        const parsed = new Decimal(source)
        if (!parsed.isFinite()) return Big.zero
        return new Big(parsed)
      } catch {
        return Big.zero
      }
    }
    return Big.zero
  }

  plus(other: number | string | Big): Big {
    return new Big(this.value.plus(unwrap(other)))
  }

  minus(other: number | string | Big): Big {
    return new Big(this.value.minus(unwrap(other)))
  }

  times(other: number | string | Big): Big {
    return new Big(this.value.times(unwrap(other)))
  }

  div(other: number | string | Big): Big {
    return new Big(this.value.div(unwrap(other)))
  }

  pow(other: number | string | Big): Big {
    return new Big(this.value.pow(unwrap(other)))
  }

  max(other: number | string | Big): Big {
    return new Big(this.value.max(unwrap(other)))
  }

  min(other: number | string | Big): Big {
    return new Big(this.value.min(unwrap(other)))
  }

  round(): Big {
    return new Big(this.value.round())
  }

  floor(): Big {
    return new Big(this.value.floor())
  }

  ceil(): Big {
    return new Big(this.value.ceil())
  }

  abs(): Big {
    return new Big(this.value.abs())
  }

  lt(other: number | string | Big): boolean {
    return this.value.lt(unwrap(other))
  }

  lte(other: number | string | Big): boolean {
    return this.value.lte(unwrap(other))
  }

  gt(other: number | string | Big): boolean {
    return this.value.gt(unwrap(other))
  }

  gte(other: number | string | Big): boolean {
    return this.value.gte(unwrap(other))
  }

  eq(other: number | string | Big): boolean {
    return this.value.eq(unwrap(other))
  }

  /** Finite Phase 1 values only. Do not use this for values that may exceed 1e308. */
  toNumber(): number {
    return this.value.toNumber()
  }

  /** Save and CSV form. Preserves magnitude past Number.MAX_SAFE_INTEGER. */
  toJSON(): string {
    return this.value.toString()
  }

  /**
   * 999, 1.2K, 3.4M, 5B, 6T, then scientific (1.23e15).
   * Tetrational values fall through to the library's own notation.
   */
  format(): string {
    const value = this.value
    if (!value.isFinite() || value.layer >= 2) return value.toString()
    const sign = value.sign < 0 ? '-' : ''
    const abs = value.abs()
    if (abs.lt(1000)) {
      const n = abs.toNumber()
      if (Math.abs(n - Math.round(n)) < 1e-6) return sign + String(Math.round(n))
      return sign + trim(n, 1)
    }
    let exp = abs.e
    if (exp < 15) {
      let tier = Math.floor(exp / 3)
      let scaled = abs.div(Decimal.pow(10, tier * 3)).toNumber()
      if (scaled >= 999.95 && tier < SUFFIXES.length - 1) {
        scaled /= 1000
        tier += 1
      }
      return sign + trim(scaled, 1) + SUFFIXES[tier]
    }
    let mantissa = abs.div(Decimal.pow(10, exp)).toNumber()
    if (mantissa >= 9.995) {
      mantissa /= 10
      exp += 1
    }
    return `${sign}${trim(mantissa, 2)}e${exp}`
  }
}

function unwrap(source: number | string | Big): Decimal {
  if (source instanceof Big) return new Decimal(source.toJSON())
  return new Decimal(source)
}

function trim(n: number, places: number): string {
  return n.toFixed(places).replace(/\.?0+$/, '')
}
