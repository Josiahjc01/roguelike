import { describe, expect, it } from 'vitest'
import { BASE_TAP } from '../src/game/balance'
import { Big } from '../src/game/num/Big'
import { MemoryBackend } from '../src/game/save/storage'
import { SaveGame, parseSave, serializeSave } from '../src/game/save/save'
import { RunSim } from '../src/game/sim/sim'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { mulberry32 } from '../src/game/sim/rng'

describe('save', () => {
  it('serializes crowns as Big text and restores them', async () => {
    const backend = new MemoryBackend()
    const save = new SaveGame(backend)
    await save.load()
    save.addCrowns(Big.from('2500'))
    await save.persist()
    const again = new SaveGame(backend)
    await again.load()
    expect(again.data.crowns.format()).toBe('2.5K')
    expect(again.data.crowns.eq(2500)).toBe(true)
  })

  it('keeps a bought meta rank across a reload and applies it to a new run', async () => {
    const backend = new MemoryBackend()
    const save = new SaveGame(backend)
    await save.load()
    save.addCrowns(Big.from(20))
    expect(save.buyMeta('cr_royal_seal')).toBe(true)
    expect(save.buyMeta('cr_sc_might')).toBe(true)
    await save.persist()
    const loaded = parseSave(serializeSave(save.data))
    const sim = new RunSim({
      bus: new EventBus<GameEventMap>(),
      metaRanks: loaded.ranks,
      rng: mulberry32(1),
    })
    expect(sim.stats.tapDamage.gt(BASE_TAP)).toBe(true)
    expect(loaded.crowns.toNumber()).toBe(18)
  })
})
