import { describe, expect, it } from 'vitest'
import juice from '../src/game/data/juice.json'
import { SFX, type SfxId } from '../src/game/audio/sfx'
import { EventBus } from '../src/game/events/bus'
import type { GameEventMap } from '../src/game/events/types'
import { RunSim } from '../src/game/sim/sim'
import { mulberry32 } from '../src/game/sim/rng'
import { Big } from '../src/game/num/Big'

function sim(meta: Record<string, number> = {}, seed = 7): RunSim {
  return new RunSim({ bus: new EventBus<GameEventMap>(), metaRanks: meta, rng: mulberry32(seed), seed })
}

describe('feel / juice backlog', () => {
  it('enables tap/crit hitstop and shake values', () => {
    expect(juice.hitstop.hitMs).toBeGreaterThan(0)
    expect(juice.hitstop.critMs).toBeGreaterThanOrEqual(40)
    expect((juice.hitstop as { killMs?: number }).killMs).toBeGreaterThan(0)
    expect(juice.shake.hitPx).toBeGreaterThan(0)
    expect(juice.shake.critPx).toBeGreaterThan(0)
    expect(juice.comboFx.onFireAt).toBe(15)
    expect(juice.comboFx.unstoppableAt).toBe(30)
  })

  it('ships war horn and revive SFX presets', () => {
    const ids: SfxId[] = ['warHorn', 'revive', 'towerShot']
    for (const id of ids) {
      expect(SFX[id].duration).toBeGreaterThan(0)
      expect(SFX[id].volume).toBeGreaterThan(0)
    }
    expect(SFX.warHorn.freq).toBeGreaterThan(SFX.warHorn.freqEnd)
  })

  it('ships short procedural gambling SFX (not music loops)', () => {
    const ids: SfxId[] = ['diceRoll', 'diceClack', 'diceSettle', 'diceBet', 'tavernWin', 'tavernLose']
    for (const id of ids) {
      expect(SFX[id].duration).toBeGreaterThan(0)
      expect(SFX[id].duration).toBeLessThan(0.35)
      expect(SFX[id].volume).toBeGreaterThan(0)
    }
    expect(juice.dice.shakeMs).toBeGreaterThan(0)
    expect(juice.dice.pourMs).toBeGreaterThan(0)
    expect(juice.dice.hopCount).toBeGreaterThan(0)
  })

  it('emits onRevive with Second Wind refill and knocks enemies back', () => {
    const run = sim({ cr_kp_second_wind: 1 })
    run.godMode = false
    run.jumpToWave(1)
    run.enemies = []
    run.spawn('goblin_grunt')
    const grunt = run.enemies[0]!
    grunt.x = 146
    grunt.state = 'attack'
    const xBefore = grunt.x
    run.revivesLeft = 1
    run.castleHp = Big.from(1)

    let revive: GameEventMap['onRevive'] | null = null
    run.bus.on('onRevive', (e) => {
      revive = e
    })

    // Force a fatal bite.
    grunt.damage = Big.from(9999)
    run.update(500)
    // If still in combat, attack tick may need another update.
    if (!revive) {
      grunt.attackT = 0
      run.update(50)
    }

    expect(revive).not.toBeNull()
    expect(revive!.revivesLeft).toBe(0)
    expect(run.castleHp.gt(0)).toBe(true)
    expect(grunt.x).toBeGreaterThan(xBefore)
  })

  it('activates war horn and emits onWarHorn', () => {
    const run = sim()
    run.jumpToWave(1)
    run.bossKills = 1
    let heard = 0
    run.bus.on('onWarHorn', () => {
      heard += 1
    })
    expect(run.activateWarHorn()).toBe(true)
    expect(heard).toBe(1)
    expect(run.warHornActive).toBeGreaterThan(0)
  })
})
