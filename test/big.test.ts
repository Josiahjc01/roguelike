import { describe, expect, it } from 'vitest'
import { Big } from '../src/game/num/Big'

describe('Big', () => {
  it('formats thousands, millions, and scientific notation', () => {
    expect(Big.from(96).format()).toBe('96')
    expect(Big.from(1200).format()).toBe('1.2K')
    expect(Big.from(3_400_000).format()).toBe('3.4M')
    expect(Big.from(5_000_000_000).format()).toBe('5B')
    expect(Big.from(1.23e16).format()).toBe('1.23e16')
  })

  it('round-trips through JSON past the safe integer range', () => {
    const huge = Big.from('1.25e30')
    const restored = Big.fromJSON(huge.toJSON())
    expect(restored.eq(huge)).toBe(true)
    expect(restored.format()).toBe('1.25e30')
  })

  it('adds and multiplies without leaving the wrapper', () => {
    const total = Big.from(1000).times(1000)
    expect(total.format()).toBe('1M')
    expect(total.eq(1_000_000)).toBe(true)
  })
})