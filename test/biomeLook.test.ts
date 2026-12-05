import { describe, expect, it } from 'vitest'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { mulberry32 } from '../src/game/sim/rng'
import { RunSim } from '../src/game/sim/sim'
import { resolveEnvLook } from '../src/game/view/biome'
import { DEFAULT_QUICK_BUY, parseSave, serializeSave } from '../src/game/save/save'

describe('env battlefield look', () => {
  it('uses twilight plate when env_twilight is owned', () => {
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(7), seed: 7 })
    sim.envRanks.env_twilight = 1
    const look = resolveEnvLook(sim, () => true)
    expect(look.biome).toBe('field_twilight')
  })

  it('uses night keep plate from wave 21', () => {
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(3), seed: 3 })
    sim.wave = 21
    const look = resolveEnvLook(sim, () => true)
    expect(look.biome).toBe('field_night')
  })

  it('uses swamp plate between twilight and night', () => {
    const sim = new RunSim({ bus: new EventBus<GameEventMap>(), rng: mulberry32(5), seed: 5 })
    sim.wave = 16
    const look = resolveEnvLook(sim, () => true)
    expect(look.biome).toBe('field_swamp')
  })
})

describe('quick-buy favorites', () => {
  it('round-trips quickBuySlots in save JSON', () => {
    const raw = serializeSave({
      ...parseSave(null),
      quickBuySlots: ['tap_squire', 'cas_moat', 'tap_pointy_finger', 'cas_archer_tower'],
    })
    const again = parseSave(raw)
    expect(again.quickBuySlots).toEqual(['tap_squire', 'cas_moat', 'tap_pointy_finger', 'cas_archer_tower'])
    expect(DEFAULT_QUICK_BUY).toHaveLength(4)
  })
})
