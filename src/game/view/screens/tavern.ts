import { DICE_BET_OPTIONS } from '../../../modules/dice'
import { requestEnterGamble, scaledLoanPrincipal, TAVERN_COPY, TAVERN_DATA, tavernSpyCostForWave } from '../../../modules/tavern'
import { session } from '../../session'
import { Btn, C, I, modal, nine, row, txt } from '../kit3'
import type { ScreenCtx } from './common'

const QUIPS = {
  idle: 'Coin, ale or secrets. Pick one.',
  debt: 'Your tab is open. I never forget a tab.',
  defaulted: 'Half your gold goes to my cousin now.',
  spyWin: 'My lad came back with their battle plans.',
  spyLose: 'They caught my lad. He talked. Sorry.',
}

/** Tavern: the barkeep behind his counter, plus Borrow / Repay / Spy rows. */
export function drawTavern(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const f = modal(scene, root, ui, { y: 36, w: 480, h: 288, title: 'Tavern', onClose: ctx.close, dim: 0.35 })
  const goldLabel = txt(scene, f.right - 20, f.y + 14, sim.gold.format(), 'bold').setOrigin(1, 0)
  root.add(goldLabel)
  root.add(scene.add.image(goldLabel.x - goldLabel.width - 18, f.y + 11, 'icons', 'icon_gold').setOrigin(0, 0))
  // Barkeep + counter
  if (!scene.anims.exists('tavern_barkeep:shrug')) {
    scene.anims.create({
      key: 'tavern_barkeep:shrug',
      frames: [{ key: 'tavern_barkeep', frame: 'tavern_barkeep_shrug_0' }, { key: 'tavern_barkeep', frame: 'tavern_barkeep_shrug_1' }],
      frameRate: 3,
      repeat: -1,
    })
  }
  const spy = sim.tavernSpyState
  const grim = Boolean(sim.tavernLoanDefaulted || (spy && !spy.succeeded))
  const bx = f.left
  const by = f.top + 4
  root.add(scene.add.rectangle(bx, by, 112, 104, 0x6e4630).setOrigin(0, 0))
  root.add(scene.add.image(bx, by, nine(scene, 'wood_frame', 112, 104)).setOrigin(0, 0))
  for (let i = 0; i < 3; i++) root.add(scene.add.image(bx + 14 + i * 30, by + 12, 'ui_kit3', i === 1 ? 'prop_potion_green' : 'prop_potion').setOrigin(0, 0))
  const keep = scene.add.sprite(bx + 56, by + 86, 'tavern_barkeep', 'tavern_barkeep_idle_0').setOrigin(0.5, 1).setScale(2)
  if (grim) keep.play('tavern_barkeep:shrug')
  root.add(keep)
  root.add(scene.add.image(bx + 4, by + 82, nine(scene, 'wood_bar', 104, 18)).setOrigin(0, 0))
  root.add(scene.add.image(bx + 76, by + 66, 'ui_kit3', 'icon_mug').setOrigin(0, 0))
  const quip = sim.tavernLoanDefaulted ? QUIPS.defaulted : spy ? (spy.succeeded ? QUIPS.spyWin : QUIPS.spyLose) : sim.tavernDebt.gt(0) ? QUIPS.debt : QUIPS.idle
  root.add(txt(scene, bx, by + 110, `"${quip}"`, 'body', C.woodMid).setMaxWidth(118))

  const rx = f.left + 126
  const rw = f.right - rx
  const principal = scaledLoanPrincipal(sim.wave)
  const tier = TAVERN_DATA.loan.tiers[0]
  const hasDebt = sim.tavernDebt.gt(0)
  row(scene, root, ui, rx, f.top, rw, {
    icon: I.gold,
    name: TAVERN_COPY.borrowGold,
    sub: `${Math.round(tier.interestPerWave * 100)}% a wave, ${tier.graceWaves} waves grace`,
    effect: `+${principal.format()}`,
    price: { text: hasDebt ? 'Owed' : 'Borrow', icon: hasDebt ? I.lock : null, variant: hasDebt ? 'grey' : 'brown' },
    onBuy: () => {
      session.bus.emit('onRequestTavernLoan', {})
      ctx.redraw()
    },
  })
  const pay = sim.gold.min(sim.tavernDebt)
  row(scene, root, ui, rx, f.top + 34, rw, {
    icon: I.mug,
    name: TAVERN_COPY.settleTheTab,
    sub: hasDebt ? (sim.tavernLoanDefaulted ? 'Defaulted: 50% of gold garnished' : `Owe ${sim.tavernDebt.format()} gold`) : 'Nothing owed',
    effect: hasDebt ? `-${sim.tavernDebt.format()}` : '',
    price: { text: hasDebt ? pay.format() : 'Paid', icon: hasDebt ? I.gold : null, variant: hasDebt && pay.gt(0) ? 'gold' : 'grey' },
    onBuy: () => {
      session.bus.emit('onRequestTavernRepay', {})
      ctx.redraw()
    },
  })
  const spyCost = tavernSpyCostForWave(sim.wave)
  const spyData = TAVERN_DATA.spy
  row(scene, root, ui, rx, f.top + 68, rw, {
    icon: I.scroll,
    name: TAVERN_COPY.sendASpy,
    sub: spy
      ? spy.succeeded
        ? `Next wave: +${Math.round(spy.tapPct * 100)}% tap, +${Math.round(spy.critChance * 100)}% crit`
        : `Next wave: ${Math.round(spy.tapPct * 100)}% tap, ${Math.round(spy.critChance * 100)}% crit`
      : `${Math.round(spyData.successChance * 100)}% chance of secrets`,
    effect: spy ? (spy.succeeded ? 'Success' : 'Caught') : 'Risky',
    price: { text: spy ? 'Sent' : spyCost.format(), icon: spy ? null : I.gold, variant: spy ? 'grey' : sim.gold.gte(spyCost) ? 'brown' : 'grey' },
    onBuy: () => {
      session.bus.emit('onRequestTavernSpy', {})
      ctx.redraw()
    },
  })
  row(scene, root, ui, rx, f.top + 102, rw, {
    icon: I.crit,
    name: TAVERN_COPY.gamble,
    sub: `Dice table. Bets ${DICE_BET_OPTIONS.join(' / ')} gold`,
    effect: '2d6',
    price: { text: TAVERN_COPY.gamble, icon: null, variant: 'brown' },
    onBuy: () => requestEnterGamble(),
  })
  root.add(
    txt(scene, rx, f.top + 140, 'Loans repay themselves from wave gold. Unpaid debt at the end of a run trims your Crowns.', 'body', C.woodMid).setMaxWidth(rw),
  )
  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 30, 180, 22, { label: TAVERN_COPY.backToShop, icon: I.back, onPress: ctx.close })
}
