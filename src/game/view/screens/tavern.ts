import { requestEnterGamble, scaledLoanPrincipal, TAVERN_COPY, TAVERN_DATA, tavernSpyCostForWave } from '../../../modules/tavern'
import { session } from '../../session'
import { Btn, C, I, nine, txt, type IconRef } from '../kit3'
import { attachFlicker, enterOverlay } from '../motion'
import type { ScreenCtx } from './common'

export type TavernTab = 'bar' | 'borrow' | 'spy'

const QUIPS = {
  idle: 'Coin, ale or secrets. Pick one.',
  debt: 'Your tab is open. I never forget a tab.',
  defaulted: 'Half your gold goes to my cousin now.',
  spyWin: 'My lad came back with their battle plans.',
  spyLose: 'They caught my lad. He talked. Sorry.',
}

const TABS: Array<{ id: TavernTab | 'gamble' | 'back'; label: string; icon: IconRef }> = [
  { id: 'bar', label: 'Bar', icon: I.tower },
  { id: 'borrow', label: TAVERN_COPY.borrowGold, icon: I.gold },
  { id: 'spy', label: TAVERN_COPY.sendASpy, icon: I.scroll },
  { id: 'gamble', label: TAVERN_COPY.gamble, icon: I.dice },
  { id: 'back', label: TAVERN_COPY.backToShop, icon: I.back },
]

/** Tavern hub (still 05): Art `tavern_interior` mid-band; interactive bottom tabs. */
export function drawTavern(
  ctx: ScreenCtx,
  o: { tab: TavernTab; setTab: (t: TavernTab) => void },
): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const top = 24
  const bottom = 330
  const midH = bottom - top

  ui.add({ x: 0, y: top, w: 640, h: midH, silent: true })
  drawInterior(ctx, top, midH)
  if (o.tab === 'borrow') drawBorrowPanel(ctx)
  if (o.tab === 'spy') drawSpyPanel(ctx)

  root.add(scene.add.image(0, bottom, nine(scene, 'wood_bar', 640, 30)).setOrigin(0, 0))
  const gap = 4
  const btnW = Math.floor((640 - 16 - gap * (TABS.length - 1)) / TABS.length)
  TABS.forEach((tab, i) => {
    const x = 8 + i * (btnW + gap)
    new Btn(scene, root, ui, x, bottom + 3, btnW, 24, {
      label: tab.label,
      icon: tab.icon,
      variant: tab.id === o.tab ? 'gold' : 'brown',
      onPress: () => {
        if (tab.id === 'back') ctx.close()
        else if (tab.id === 'gamble') requestEnterGamble()
        else o.setTab(tab.id)
      },
    })
  })
  enterOverlay(scene, root, { fromY: 8, fromScale: 0.97 })
}

function drawInterior(ctx: ScreenCtx, top: number, midH: number): void {
  const { scene, root, sim } = ctx
  if (!sim) return
  // Prefer opaque mid-band (640×306 at y=24) so top/bottom HUDs stay Code-owned.
  const painted = scene.textures.exists('tavern_interior') || scene.textures.exists('tavern_hub')
  if (scene.textures.exists('tavern_interior')) {
    root.add(scene.add.rectangle(0, top, 640, midH, C.hud, 1).setOrigin(0, 0))
    root.add(scene.add.image(0, top, 'tavern_interior').setOrigin(0, 0))
  } else if (scene.textures.exists('tavern_hub')) {
    root.add(scene.add.rectangle(0, top, 640, midH, C.hud, 1).setOrigin(0, 0))
    root.add(scene.add.image(0, 0, 'tavern_hub').setOrigin(0, 0))
  } else {
    root.add(scene.add.rectangle(0, top, 640, midH, C.hud, 0.96).setOrigin(0, 0))
    root.add(scene.add.rectangle(24, top + 12, 592, midH - 48, C.woodDark).setOrigin(0, 0))
    root.add(scene.add.image(24, top + 12, nine(scene, 'wood_frame', 592, midH - 48)).setOrigin(0, 0))
    if (scene.textures.exists('tavern_npcs')) {
      root.add(scene.add.image(88, top + midH - 52, 'tavern_npcs', 'tavern_patron_rich').setOrigin(0.5, 1))
      root.add(scene.add.image(552, top + midH - 52, 'tavern_npcs', 'tavern_spy').setOrigin(0.5, 1))
      root.add(scene.add.image(320, top + midH - 56, 'tavern_npcs', 'tavern_bartender').setOrigin(0.5, 1))
    }
    const candle = scene.add.image(230, top + 78, 'ui_kit3', 'prop_candle').setOrigin(0, 0)
    root.add(candle)
    attachFlicker(scene, candle, { minAlpha: 0.7, maxAlpha: 1, periodMs: 170 })
    root.add(scene.add.rectangle(520, top + 50, 64, 80, C.rust, 0.55).setOrigin(0, 0))
    const hearth = scene.add.rectangle(532, top + 70, 40, 48, C.gold, 0.45).setOrigin(0, 0)
    root.add(hearth)
    attachFlicker(scene, hearth, { minAlpha: 0.25, maxAlpha: 0.55, periodMs: 240 })
  }

  // Fire / candle energy over still 05 light sources (Art plate or fallback).
  attachTavernFire(scene, root, top, painted)

  const spy = sim.tavernSpyState
  const quip = sim.tavernLoanDefaulted
    ? QUIPS.defaulted
    : spy
      ? spy.succeeded
        ? QUIPS.spyWin
        : QUIPS.spyLose
      : sim.tavernDebt.gt(0)
        ? QUIPS.debt
        : QUIPS.idle
  root.add(scene.add.rectangle(120, top + 22, 400, 18, C.outline, 0.45).setOrigin(0, 0))
  root.add(txt(scene, 320, top + 26, `"${quip}"`, 'bold', C.cream).setOrigin(0.5, 0).setMaxWidth(380))
}

/** Soft alpha pulses over hearth + chandelier candles so Art plates still breathe. */
function attachTavernFire(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  top: number,
  painted: boolean,
): void {
  // Hearth stack (right wall) — still 05
  const hearthCore = scene.add.rectangle(painted ? 568 : 548, top + (painted ? 168 : 92), painted ? 36 : 40, painted ? 42 : 48, C.gold, 0.4).setOrigin(0.5, 0.5)
  const hearthHalo = scene.add.rectangle(hearthCore.x, hearthCore.y - 6, painted ? 52 : 56, painted ? 58 : 64, 0xff8a3a, 0.18).setOrigin(0.5, 0.5)
  root.add([hearthHalo, hearthCore])
  attachFlicker(scene, hearthCore, { minAlpha: 0.22, maxAlpha: 0.55, periodMs: 210 })
  attachFlicker(scene, hearthHalo, { minAlpha: 0.08, maxAlpha: 0.28, periodMs: 280 })

  // Ceiling / sconce candle dots
  const candles: Array<[number, number, number]> = painted
    ? [
        [210, top + 58, 10],
        [320, top + 48, 12],
        [430, top + 58, 10],
        [160, top + 110, 8],
        [480, top + 110, 8],
        [555, top + 130, 9],
      ]
    : [
        [238, top + 92, 10],
        [540, top + 80, 10],
      ]
  for (const [x, y, r] of candles) {
    const glow = scene.add.rectangle(x, y, r, r, C.gold, 0.32).setOrigin(0.5, 0.5)
    root.add(glow)
    attachFlicker(scene, glow, { minAlpha: 0.12, maxAlpha: 0.42, periodMs: 150 + ((x * 3 + y) % 100) })
  }
}

function drawBorrowPanel(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  root.add(scene.add.image(40, 56, nine(scene, 'modal', 220, 200)).setOrigin(0, 0))
  ui.add({ x: 40, y: 56, w: 220, h: 200, silent: true })
  root.add(txt(scene, 52, 68, TAVERN_COPY.borrowGold, 'title'))
  const principal = scaledLoanPrincipal(sim.wave)
  const tier = TAVERN_DATA.loan.tiers[0]
  const hasDebt = sim.tavernDebt.gt(0)
  root.add(
    txt(
      scene,
      52,
      100,
      hasDebt
        ? `Owe ${sim.tavernDebt.format()} gold.\n${TAVERN_COPY.settleTheTab} before another pouch.`
        : `Borrow ${principal.format()} gold.\n${Math.round(tier.interestPerWave * 100)}% a wave after ${tier.graceWaves} wave grace.`,
      'body',
    ).setMaxWidth(196),
  )
  new Btn(scene, root, ui, 52, 190, 196, 24, {
    label: hasDebt ? 'Already owed' : `Borrow ${principal.format()}`,
    icon: hasDebt ? I.lock : I.gold,
    variant: hasDebt ? 'grey' : 'gold',
    onPress: () => {
      if (!hasDebt) {
        session.bus.emit('onRequestTavernLoan', {})
        ctx.redraw()
      }
    },
  })
  const pay = sim.gold.min(sim.tavernDebt)
  new Btn(scene, root, ui, 52, 220, 196, 24, {
    label: hasDebt ? `${TAVERN_COPY.settleTheTab} ${pay.format()}` : 'Tab clear',
    icon: hasDebt ? I.gold : null,
    variant: hasDebt && pay.gt(0) ? 'brown' : 'grey',
    onPress: () => {
      if (hasDebt) {
        session.bus.emit('onRequestTavernRepay', {})
        ctx.redraw()
      }
    },
  })
}

function drawSpyPanel(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  root.add(scene.add.image(380, 56, nine(scene, 'modal', 220, 200)).setOrigin(0, 0))
  ui.add({ x: 380, y: 56, w: 220, h: 200, silent: true })
  root.add(txt(scene, 392, 68, TAVERN_COPY.sendASpy, 'title'))
  const spy = sim.tavernSpyState
  const spyCost = tavernSpyCostForWave(sim.wave)
  const spyData = TAVERN_DATA.spy
  root.add(
    txt(
      scene,
      392,
      100,
      spy
        ? spy.succeeded
          ? `Success. Next wave: +${Math.round(spy.tapPct * 100)}% tap, +${Math.round(spy.critChance * 100)}% crit.`
          : `Caught. Next wave: ${Math.round(spy.tapPct * 100)}% tap, ${Math.round(spy.critChance * 100)}% crit.`
        : `${Math.round(spyData.successChance * 100)}% chance of secrets. Costs ${spyCost.format()} gold.`,
      'body',
    ).setMaxWidth(196),
  )
  new Btn(scene, root, ui, 392, 210, 196, 24, {
    label: spy ? 'Already sent' : `Pay ${spyCost.format()}`,
    icon: spy ? I.lock : I.gold,
    variant: spy ? 'grey' : sim.gold.gte(spyCost) ? 'gold' : 'grey',
    onPress: () => {
      if (!spy) {
        session.bus.emit('onRequestTavernSpy', {})
        ctx.redraw()
      }
    },
  })
}
