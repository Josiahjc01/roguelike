import { requestEnterGamble, scaledLoanPrincipal, TAVERN_COPY, TAVERN_DATA, tavernSpyCostForWave } from '../../../modules/tavern'
import { session } from '../../session'
import { Btn, C, I, nine, txt, type IconRef } from '../kit3'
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
  { id: 'gamble', label: TAVERN_COPY.gamble, icon: I.crit },
  { id: 'back', label: TAVERN_COPY.backToShop, icon: I.back },
]

/** Tavern / Bar hub shell (Gemini still 05): interior + bottom tabs. Gamble → onEnterGamble. */
export function drawTavern(
  ctx: ScreenCtx,
  o: { tab: TavernTab; setTab: (t: TavernTab) => void },
): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const top = 24
  const bottom = 330
  const midH = bottom - top

  root.add(scene.add.rectangle(0, top, 640, midH, C.hud, 0.96).setOrigin(0, 0))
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
}

function drawInterior(ctx: ScreenCtx, top: number, midH: number): void {
  const { scene, root, sim } = ctx
  if (!sim) return
  root.add(scene.add.rectangle(24, top + 12, 592, midH - 48, C.woodDark).setOrigin(0, 0))
  root.add(scene.add.image(24, top + 12, nine(scene, 'wood_frame', 592, midH - 48)).setOrigin(0, 0))
  root.add(scene.add.rectangle(40, top + midH - 70, 560, 28, C.woodMid).setOrigin(0, 0))

  root.add(scene.add.rectangle(200, top + 36, 240, 90, C.outline).setOrigin(0, 0))
  for (let i = 0; i < 5; i++) {
    root.add(scene.add.image(214 + i * 42, top + 48, 'ui_kit3', i % 2 === 0 ? 'prop_potion' : 'prop_potion_green').setOrigin(0, 0))
  }
  root.add(scene.add.image(230, top + 78, 'ui_kit3', 'prop_candle').setOrigin(0, 0))
  root.add(scene.add.image(360, top + 78, 'ui_kit3', 'prop_books').setOrigin(0, 0))
  root.add(scene.add.image(300, top + 78, 'ui_kit3', 'icon_mug').setOrigin(0, 0))

  root.add(scene.add.rectangle(520, top + 50, 64, 80, C.rust, 0.55).setOrigin(0, 0))
  root.add(scene.add.rectangle(532, top + 70, 40, 48, C.gold, 0.45).setOrigin(0, 0))

  ensureBarkeepAnim(scene)
  const spy = sim.tavernSpyState
  const grim = Boolean(sim.tavernLoanDefaulted || (spy && !spy.succeeded))
  const keep = scene.add.sprite(320, top + midH - 78, 'tavern_barkeep', 'tavern_barkeep_idle_0').setOrigin(0.5, 1).setScale(3)
  if (grim) keep.play('tavern_barkeep:shrug')
  root.add(keep)

  root.add(scene.add.image(180, top + midH - 78, nine(scene, 'wood_bar', 280, 22)).setOrigin(0, 0))
  for (let i = 0; i < 3; i++) {
    root.add(scene.add.rectangle(220 + i * 70, top + midH - 56, 18, 14, C.woodDark).setOrigin(0, 0))
  }

  root.add(scene.add.rectangle(70, top + midH - 100, 70, 50, C.outline, 0.65).setOrigin(0, 0))
  root.add(scene.add.image(88, top + midH - 92, 'ui_kit3', 'icon_chest').setOrigin(0, 0))
  root.add(txt(scene, 78, top + midH - 48, 'Lender', 'body', C.leather))
  root.add(scene.add.rectangle(500, top + midH - 100, 70, 50, C.outline, 0.65).setOrigin(0, 0))
  root.add(scene.add.image(520, top + midH - 92, 'ui_kit3', 'icon_scroll').setOrigin(0, 0))
  root.add(txt(scene, 512, top + midH - 48, 'Spy', 'body', C.leather))

  const quip = sim.tavernLoanDefaulted
    ? QUIPS.defaulted
    : spy
      ? spy.succeeded
        ? QUIPS.spyWin
        : QUIPS.spyLose
      : sim.tavernDebt.gt(0)
        ? QUIPS.debt
        : QUIPS.idle
  root.add(txt(scene, 320, top + 28, `"${quip}"`, 'bold', C.cream).setOrigin(0.5, 0).setMaxWidth(400))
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

function ensureBarkeepAnim(scene: Phaser.Scene): void {
  if (scene.anims.exists('tavern_barkeep:shrug')) return
  scene.anims.create({
    key: 'tavern_barkeep:shrug',
    frames: [
      { key: 'tavern_barkeep', frame: 'tavern_barkeep_shrug_0' },
      { key: 'tavern_barkeep', frame: 'tavern_barkeep_shrug_1' },
    ],
    frameRate: 3,
    repeat: -1,
  })
}
