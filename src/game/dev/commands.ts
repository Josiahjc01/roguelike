import { unlock } from '../../modules/achievements'
import { ENEMIES } from '../data/enemies'
import { Big } from '../num/Big'
import { session, pokeSession } from '../session'
import { waveStatsToCsv } from '../sim/csv'
import { openCsvPreview } from './csvExport'
import { registerDevCommand, type DevContext } from './registry'

function requireSim(ctx: DevContext): boolean {
  if (session.sim && session.sim.phase !== 'ended') return true
  ctx.note('Start a run first.')
  return false
}

export function makeDevContext(note: (text: string) => void): DevContext {
  return {
    note,
    addGold: (amount) => {
      if (!requireSim({ note } as DevContext)) return
      session.sim!.addGold(amount)
      pokeSession()
    },
    addCrowns: (amount) => {
      session.save?.addCrowns(Big.from(amount))
      pokeSession()
    },
    unlockUpgrades: () => {
      if (!requireSim({ note } as DevContext)) return
      session.sim!.unlockUpgrades()
      pokeSession()
    },
    resetUpgrades: () => {
      if (!requireSim({ note } as DevContext)) return
      session.sim!.resetUpgrades()
      pokeSession()
    },
    unlockMeta: () => {
      session.save?.unlockMeta()
      pokeSession()
    },
    resetMeta: () => {
      session.save?.resetMeta()
      pokeSession()
    },
    wipe: () => {
      void session.save?.wipe().then(() => pokeSession())
    },
    god: () => {
      if (!session.sim) return note('Start a run first.')
      session.sim.setGodMode(!session.sim.godMode)
      pokeSession()
    },
    godOn: () => session.sim?.godMode ?? false,
    instakill: () => {
      if (!requireSim({ note } as DevContext)) return
      session.sim!.instakill()
    },
    setTap: (value) => {
      if (!session.sim) return note('Start a run first.')
      session.sim.setTapOverride(value)
      pokeSession()
    },
    tapValue: () => session.sim?.tapOverride ?? 0,
    setCrit: (value) => {
      if (!session.sim) return note('Start a run first.')
      session.sim.setCritOverride(value)
      pokeSession()
    },
    critValue: () => session.sim?.critOverride ?? -1,
    spawn: (id) => {
      if (!session.sim || session.sim.phase === 'ended') return note('Start a run first.')
      session.sim.spawn(id)
      pokeSession()
    },
    skipWave: () => {
      if (!requireSim({ note } as DevContext)) return
      session.sim!.skipWave()
      pokeSession()
    },
    jumpTo: (wave) => {
      if (!session.sim || session.sim.phase === 'ended') return note('Start a run first.')
      session.sim.jumpToWave(wave)
      pokeSession()
    },
    setTime: (scale) => {
      if (session.sim) session.sim.setTimeScale(scale)
      pokeSession()
    },
    time: () => session.sim?.timeScale ?? 1,
    setAuto: (rate) => {
      session.autoTapRate = rate
      pokeSession()
    },
    auto: () => session.autoTapRate,
    exportCsv: () => {
      const rows = session.sim?.waveStats ?? []
      if (rows.length === 0) return note('No wave rows yet.')
      openCsvPreview(waveStatsToCsv(rows))
    },
    toggleFps: () => {
      session.showFps = !session.showFps
      pokeSession()
    },
    fpsOn: () => session.showFps,
    toggleHitboxes: () => {
      session.showHitboxes = !session.showHitboxes
      pokeSession()
    },
    hitboxesOn: () => session.showHitboxes,
    jumpWave: () => session.jumpWave,
    setJumpWave: (wave) => {
      session.jumpWave = wave
      pokeSession()
    },
  }
}

export function registerBuiltInCommands(): void {
  registerDevCommand({ id: 'gold-100', page: 'economy', kind: 'button', label: '+100 gold', run: (ctx) => ctx.addGold(100) })
  registerDevCommand({ id: 'gold-1m', page: 'economy', kind: 'button', label: '+1.5M gold', run: (ctx) => ctx.addGold(1_500_000) })
  registerDevCommand({ id: 'crowns-5', page: 'economy', kind: 'button', label: '+5 crowns', run: (ctx) => ctx.addCrowns(5) })
  registerDevCommand({ id: 'crowns-1k', page: 'economy', kind: 'button', label: '+2500 crowns', run: (ctx) => ctx.addCrowns(2500) })
  registerDevCommand({ id: 'unlock-up', page: 'economy', kind: 'button', label: 'Unlock upgrades', run: (ctx) => ctx.unlockUpgrades() })
  registerDevCommand({ id: 'reset-up', page: 'economy', kind: 'button', label: 'Reset upgrades', run: (ctx) => ctx.resetUpgrades() })
  registerDevCommand({ id: 'unlock-meta', page: 'economy', kind: 'button', label: 'Unlock meta', run: (ctx) => ctx.unlockMeta() })
  registerDevCommand({ id: 'reset-meta', page: 'economy', kind: 'button', label: 'Reset meta', run: (ctx) => ctx.resetMeta() })
  registerDevCommand({ id: 'wipe', page: 'economy', kind: 'button', label: 'Wipe save', run: (ctx) => ctx.wipe() })

  registerDevCommand({
    id: 'god',
    page: 'combat',
    kind: 'button',
    label: (ctx) => (ctx.godOn() ? 'God: on' : 'God: off'),
    run: (ctx) => ctx.god(),
  })
  registerDevCommand({ id: 'kill', page: 'combat', kind: 'button', label: 'Instakill', run: (ctx) => ctx.instakill() })
  registerDevCommand({
    id: 'tap',
    page: 'combat',
    kind: 'choice',
    label: 'Tap damage',
    options: [0, 7, 30, 100, 999],
    optionLabel: (value) => (value === 0 ? 'Auto' : String(value)),
    get: (ctx) => ctx.tapValue(),
    set: (ctx, value) => ctx.setTap(value === 0 ? null : value),
  })
  registerDevCommand({
    id: 'crit',
    page: 'combat',
    kind: 'choice',
    label: 'Crit chance',
    options: [-1, 0, 0.25, 0.5, 1],
    optionLabel: (value) => (value < 0 ? 'Auto' : `${Math.round(value * 100)}%`),
    get: (ctx) => ctx.critValue(),
    set: (ctx, value) => ctx.setCrit(value < 0 ? null : value),
  })
  for (const enemy of ENEMIES) {
    registerDevCommand({
      id: `spawn-${enemy.id}`,
      page: 'combat',
      kind: 'button',
      label: `Spawn ${enemy.name}`,
      run: (ctx) => ctx.spawn(enemy.id),
    })
  }

  registerDevCommand({
    id: 'jump-step',
    page: 'wave',
    kind: 'stepper',
    label: 'Jump to',
    min: 1,
    max: 40,
    step: 1,
    get: (ctx) => ctx.jumpWave(),
    set: (ctx, value) => ctx.setJumpWave(value),
  })
  registerDevCommand({
    id: 'jump-go',
    page: 'wave',
    kind: 'button',
    label: 'Start wave',
    run: (ctx) => ctx.jumpTo(ctx.jumpWave()),
  })
  registerDevCommand({ id: 'skip', page: 'wave', kind: 'button', label: 'Skip to shop', run: (ctx) => ctx.skipWave() })
  registerDevCommand({
    id: 'time',
    page: 'wave',
    kind: 'choice',
    label: 'Time scale',
    options: [0.25, 0.5, 1, 2, 4],
    optionLabel: (value) => `${value}x`,
    get: (ctx) => ctx.time(),
    set: (ctx, value) => ctx.setTime(value),
  })
  registerDevCommand({
    id: 'auto',
    page: 'wave',
    kind: 'choice',
    label: 'QA auto-tap /s',
    options: [0, 2, 5, 10, 20],
    optionLabel: (value) => (value === 0 ? 'Off' : `${value}`),
    get: (ctx) => ctx.auto(),
    set: (ctx, value) => ctx.setAuto(value),
  })
  registerDevCommand({ id: 'csv', page: 'wave', kind: 'button', label: 'Export wave CSV', run: (ctx) => ctx.exportCsv() })

  registerDevCommand({
    id: 'fps',
    page: 'view',
    kind: 'button',
    label: (ctx) => (ctx.fpsOn() ? 'FPS: on' : 'FPS: off'),
    run: (ctx) => ctx.toggleFps(),
  })
  registerDevCommand({
    id: 'boxes',
    page: 'view',
    kind: 'button',
    label: (ctx) => (ctx.hitboxesOn() ? 'Hitboxes: on' : 'Hitboxes: off'),
    run: (ctx) => ctx.toggleHitboxes(),
  })

  registerDevCommand({
    id: 'mod-castle',
    page: 'modules',
    kind: 'button',
    label: 'Raise wall',
    run: (ctx) => {
      if (!requireSim(ctx)) return
      session.bus.emit('onRequestCastleUpgrade', {})
      ctx.note(`Walls ${session.sim?.castleLevel ?? 0}`)
    },
  })
  registerDevCommand({
    id: 'mod-loan',
    page: 'modules',
    kind: 'button',
    label: 'Tavern loan',
    run: (ctx) => {
      if (!requireSim(ctx)) return
      session.bus.emit('onRequestTavernLoan', {})
      ctx.note(`Debt ${session.sim?.tavernDebt.format() ?? '0'}`)
    },
  })
  registerDevCommand({
    id: 'mod-repay',
    page: 'modules',
    kind: 'button',
    label: 'Repay tavern',
    run: (ctx) => {
      if (!requireSim(ctx)) return
      session.bus.emit('onRequestTavernRepay', {})
    },
  })
  registerDevCommand({
    id: 'mod-research',
    page: 'modules',
    kind: 'button',
    label: 'Study grip',
    run: (ctx) => {
      if (!requireSim(ctx)) return
      session.bus.emit('onRequestResearch', { id: 'grip' })
      ctx.note(`Grip ${session.sim?.researchRanks.grip ?? 0}`)
    },
  })
  registerDevCommand({
    id: 'mod-feats',
    page: 'modules',
    kind: 'button',
    label: 'Unlock feats',
    run: () => {
      for (const id of ['first-blood', 'wave-5', 'wave-10', 'boss', 'crown']) unlock(id)
      pokeSession()
    },
  })
  registerDevCommand({
    id: 'mod-scale',
    page: 'modules',
    kind: 'choice',
    label: 'Window scale',
    options: [0, 1, 2, 3, 4],
    optionLabel: (value) => (value === 0 ? 'Auto' : `${value}x`),
    get: () => (session.save?.data.displayScale === 'auto' ? 0 : session.save?.data.displayScale ?? 0),
    set: (_ctx, value) => {
      const displayScale = value === 0 ? 'auto' : (value as 1 | 2 | 3 | 4)
      session.bus.emit('onSettingsChanged', {
        screenshakeIntensity: session.save?.data.screenshakeIntensity ?? 1,
        sfxVolume: session.save?.data.sfx ?? 0.8,
        displayScale,
      })
      pokeSession()
    },
  })
}
