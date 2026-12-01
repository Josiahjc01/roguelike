import type Phaser from 'phaser'
import {
  requestEnterGamble,
  requestNextWave,
  scaledLoanPrincipal,
  TAVERN_COPY,
  TAVERN_DATA,
  TAVERN_LOAN_CAP_MULT,
  tavernActions,
  tavernSpyCostForWave,
  type TavernActionId,
} from '../../../modules/tavern'
import { session } from '../../session'
import { Btn, C, chromeNine, I, nine, txt, type IconRef } from '../kit3'
import { attachFlicker, enterOverlay, prefersReducedMotion } from '../motion'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

export type TavernTab = 'bar' | 'borrow' | 'spy'

const QUIPS = {
  idle: 'Coin, ale or secrets. Pick one.',
  debt: 'The rich goblin keeps his ledger. Pay him back.',
  defaulted: 'You hit the 250% cap. Gold is garnished each wave.',
  spyWin: 'My lad came back with their battle plans.',
  spyLose: 'They caught my lad. He talked. Sorry.',
}

const TAB_ICON: Partial<Record<TavernActionId, IconRef>> = {
  bar: I.tower,
  borrow: I.gold,
  spy: I.scroll,
  gamble: I.dice,
  nextWave: I.flag,
  backToShop: I.back,
}

let lastCamTab: TavernTab = 'bar'

function camTarget(tab: TavernTab, top: number, midH: number): { x: number; y: number; scale: number } {
  if (tab === 'borrow') {
    const scale = 1.32
    return { x: 0, y: top + midH * (1 - scale), scale }
  }
  if (tab === 'spy') {
    const scale = 1.32
    return { x: LAYOUT.bufferW * (1 - scale), y: top + midH * (1 - scale), scale }
  }
  return { x: 0, y: 0, scale: 1 }
}

/** Tavern hub (still 05): Art mid-band with camera pan + Logic `tavernActions` bottom row. */
export function drawTavern(
  ctx: ScreenCtx,
  o: { tab: TavernTab; setTab: (t: TavernTab) => void },
): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const top = LAYOUT.hudTopH - 4
  const bottom = LAYOUT.bufferH - LAYOUT.hudBottomH
  const midH = bottom - top

  ui.add({ x: 0, y: top, w: LAYOUT.bufferW, h: midH, silent: true })

  const camLayer = scene.add.container(0, 0)
  root.add(camLayer)
  const maskGfx = scene.make.graphics({})
  maskGfx.fillStyle(0xffffff, 1)
  maskGfx.fillRect(0, top, LAYOUT.bufferW, midH)
  camLayer.setMask(maskGfx.createGeometryMask())
  root.once('destroy', () => maskGfx.destroy())

  drawInterior(ctx, camLayer, top, midH)

  const prev = camTarget(lastCamTab, top, midH)
  const nextTarget = camTarget(o.tab, top, midH)
  if (lastCamTab !== o.tab && !prefersReducedMotion()) {
    camLayer.setPosition(prev.x, prev.y).setScale(prev.scale)
    scene.tweens.add({
      targets: camLayer,
      x: nextTarget.x,
      y: nextTarget.y,
      scaleX: nextTarget.scale,
      scaleY: nextTarget.scale,
      duration: 240,
      ease: 'Cubic.Out',
    })
  } else {
    camLayer.setPosition(nextTarget.x, nextTarget.y).setScale(nextTarget.scale)
  }
  lastCamTab = o.tab

  if (o.tab === 'borrow') drawBorrowPanel(ctx)
  if (o.tab === 'spy') drawSpyPanel(ctx)

  root.add(scene.add.image(0, bottom, chromeNine(scene, 'wood_bar', LAYOUT.bufferW, LAYOUT.hudBottomH)).setOrigin(0, 0))
  const actions = tavernActions(sim)
  const row = actions.filter((a) => a.id !== 'nextWave')
  const gap = LAYOUT.tavernTabGap
  const tabH = LAYOUT.btn.secondaryH
  const btnW = Math.floor((LAYOUT.bufferW - 16 - gap * (row.length - 1)) / row.length)
  row.forEach((action, i) => {
    const x = 8 + i * (btnW + gap)
    const selected = action.id === o.tab || (action.id === 'bar' && o.tab === 'bar')
    new Btn(scene, root, ui, x, bottom + 3, btnW, tabH, {
      label: action.label,
      icon: TAB_ICON[action.id] ?? null,
      variant: selected && action.bind === 'tab' ? 'gold' : action.enabled ? 'brown' : 'grey',
      onPress: () => {
        if (action.bind === 'closeTavern') {
          lastCamTab = 'bar'
          ctx.close()
          return
        }
        if (action.bind === 'onRequestEnterGamble') {
          requestEnterGamble()
          return
        }
        if (action.bind === 'beginNextWave') {
          if (requestNextWave()) {
            lastCamTab = 'bar'
            ctx.close()
          }
          return
        }
        if (action.id === 'borrow' || action.id === 'spy' || action.id === 'bar') {
          o.setTab(action.id)
        }
      },
    })
  })
  const next = actions.find((a) => a.id === 'nextWave')
  if (next?.enabled) {
    new Btn(scene, root, ui, LAYOUT.bufferW - 118, bottom - 28, 110, 22, {
      label: next.label,
      icon: I.flag,
      variant: 'gold',
      onPress: () => {
        if (requestNextWave()) {
          lastCamTab = 'bar'
          ctx.close()
        }
      },
    })
  }
  if (lastCamTab === 'bar') enterOverlay(scene, root, { fromY: 8, fromScale: 0.97 })
}

function drawInterior(ctx: ScreenCtx, camLayer: Phaser.GameObjects.Container, top: number, midH: number): void {
  const { scene, root, sim } = ctx
  if (!sim) return
  const painted = scene.textures.exists('tavern_interior') || scene.textures.exists('tavern_hub')
  if (scene.textures.exists('tavern_interior')) {
    camLayer.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.hud, 1).setOrigin(0, 0))
    camLayer.add(scene.add.image(0, top, 'tavern_interior').setOrigin(0, 0))
  } else if (scene.textures.exists('tavern_hub')) {
    camLayer.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.hud, 1).setOrigin(0, 0))
    camLayer.add(scene.add.image(0, 0, 'tavern_hub').setOrigin(0, 0))
  } else {
    camLayer.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.hud, 0.96).setOrigin(0, 0))
    camLayer.add(scene.add.rectangle(24, top + 12, 592, midH - 48, C.woodDark).setOrigin(0, 0))
    camLayer.add(scene.add.image(24, top + 12, nine(scene, 'wood_frame', 592, midH - 48)).setOrigin(0, 0))
    if (scene.textures.exists('tavern_npcs')) {
      camLayer.add(scene.add.image(88, top + midH - 52, 'tavern_npcs', 'tavern_patron_rich').setOrigin(0.5, 1))
      camLayer.add(scene.add.image(552, top + midH - 52, 'tavern_npcs', 'tavern_spy').setOrigin(0.5, 1))
      camLayer.add(scene.add.image(320, top + midH - 56, 'tavern_npcs', 'tavern_bartender').setOrigin(0.5, 1))
    }
    const candle = scene.add.image(230, top + 78, 'ui_kit3', 'prop_candle').setOrigin(0, 0)
    camLayer.add(candle)
    attachFlicker(scene, candle, { minAlpha: 0.7, maxAlpha: 1, periodMs: 170 })
    camLayer.add(scene.add.rectangle(520, top + 50, 64, 80, C.rust, 0.55).setOrigin(0, 0))
    const hearth = scene.add.rectangle(532, top + 70, 40, 48, C.gold, 0.45).setOrigin(0, 0)
    camLayer.add(hearth)
    attachFlicker(scene, hearth, { minAlpha: 0.25, maxAlpha: 0.55, periodMs: 240 })
  }

  attachTavernFire(scene, camLayer, top, midH, painted)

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
  root.add(scene.add.rectangle(120, top + 18, 400, 18, C.outline, 0.55).setOrigin(0, 0))
  root.add(txt(scene, 320, top + 22, `"${quip}"`, 'bold', C.cream).setOrigin(0.5, 0).setMaxWidth(380))
}

function attachTavernFire(
  scene: Phaser.Scene,
  camLayer: Phaser.GameObjects.Container,
  top: number,
  midH: number,
  painted: boolean,
): void {
  const hearthCore = scene.add
    .rectangle(painted ? 568 : 548, top + (painted ? 168 : 92), painted ? 36 : 40, painted ? 42 : 48, C.gold, 0.4)
    .setOrigin(0.5, 0.5)
  const hearthHalo = scene.add
    .rectangle(hearthCore.x, hearthCore.y - 6, painted ? 52 : 56, painted ? 58 : 64, 0xff8a3a, 0.18)
    .setOrigin(0.5, 0.5)
  camLayer.add([hearthHalo, hearthCore])
  attachFlicker(scene, hearthCore, { minAlpha: 0.22, maxAlpha: 0.55, periodMs: 210 })
  attachFlicker(scene, hearthHalo, { minAlpha: 0.08, maxAlpha: 0.28, periodMs: 280 })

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
    camLayer.add(glow)
    attachFlicker(scene, glow, { minAlpha: 0.12, maxAlpha: 0.42, periodMs: 150 + ((x * 3 + y) % 100) })
  }

  if (!prefersReducedMotion()) {
    // Subtle idle animations: bartender mug bob, rich goblin coin glint, hooded spy eye glint
    const barBob = scene.add.rectangle(338, top + 144, 16, 12, C.cream, 0.14).setOrigin(0.5, 0.5)
    camLayer.add(barBob)
    scene.tweens.add({ targets: barBob, y: barBob.y - 2, alpha: 0.28, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' })

    const coinGlint = scene.add.rectangle(104, top + midH - 64, 8, 8, C.gold, 0.25).setOrigin(0.5, 0.5)
    camLayer.add(coinGlint)
    scene.tweens.add({ targets: coinGlint, y: coinGlint.y - 3, alpha: 0.6, scale: 1.25, duration: 750, yoyo: true, repeat: -1, ease: 'Sine.InOut' })

    const spyEyeL = scene.add.rectangle(530, top + midH - 102, 3, 2, C.gold, 0.35).setOrigin(0.5, 0.5)
    const spyEyeR = scene.add.rectangle(539, top + midH - 102, 3, 2, C.gold, 0.35).setOrigin(0.5, 0.5)
    camLayer.add([spyEyeL, spyEyeR])
    scene.tweens.add({ targets: [spyEyeL, spyEyeR], alpha: 0.9, duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
  }
}

function drawBorrowPanel(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  root.add(scene.add.image(280, 56, nine(scene, 'modal', 320, 214)).setOrigin(0, 0))
  ui.add({ x: 280, y: 56, w: 320, h: 214, silent: true })
  root.add(txt(scene, 294, 68, TAVERN_COPY.borrowGold, 'title'))
  const hasDebt = sim.tavernDebt.gt(0)

  if (hasDebt) {
    const cap = sim.tavernLoanCap.gt(0)
      ? sim.tavernLoanCap
      : sim.tavernDebt.times(TAVERN_LOAN_CAP_MULT).round()
    const statusLine = sim.tavernLoanDefaulted
      ? `Debt hit the 250% cap (${cap.format()}).\n50% of wave gold is garnished until paid.`
      : `Owe ${sim.tavernDebt.format()} / ${cap.format()} gold (250% cap).\nPay the rich goblin directly; +${Math.round(sim.tavernLoanInterest * 100)}% per wave after grace.`
    root.add(txt(scene, 294, 100, statusLine, 'body').setMaxWidth(292))

    const pay = sim.gold.min(sim.tavernDebt)
    new Btn(scene, root, ui, 294, 224, 292, 26, {
      label: pay.gt(0) ? `Pay Rich Goblin (${pay.format()} gold)` : 'Not enough gold to pay',
      icon: pay.gt(0) ? I.gold : I.lock,
      variant: pay.gt(0) ? 'gold' : 'grey',
      onPress: () => {
        if (pay.gt(0)) {
          session.bus.emit('onRequestTavernRepay', {})
          ctx.redraw()
        }
      },
    })
    return
  }

  root.add(
    txt(
      scene,
      294,
      98,
      'Manual repayment only. Interest accrues per wave up to 250%; at 250%, wave gold is garnished.',
      'body',
      C.woodMid,
    ).setMaxWidth(292),
  )

  TAVERN_DATA.loan.tiers.forEach((tier, idx) => {
    const principal = scaledLoanPrincipal(sim.wave, idx)
    const y = 132 + idx * 42
    root.add(txt(scene, 294, y + 2, tier.label, 'bold'))
    root.add(txt(scene, 294, y + 16, `${Math.round(tier.interestPerWave * 100)}%/wave after ${tier.graceWaves}w grace`, 'body', C.woodMid))
    new Btn(scene, root, ui, 480, y + 2, 106, 26, {
      label: `+${principal.format()}`,
      icon: I.gold,
      variant: 'gold',
      onPress: () => {
        session.bus.emit('onRequestTavernLoan', { tierIndex: idx })
        ctx.redraw()
      },
    })
  })
}

function drawSpyPanel(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  root.add(scene.add.image(40, 56, nine(scene, 'modal', 240, 200)).setOrigin(0, 0))
  ui.add({ x: 40, y: 56, w: 240, h: 200, silent: true })
  root.add(txt(scene, 54, 68, TAVERN_COPY.sendASpy, 'title'))
  const spy = sim.tavernSpyState
  const spyCost = tavernSpyCostForWave(sim.wave)
  const spyData = TAVERN_DATA.spy
  root.add(
    txt(
      scene,
      54,
      100,
      spy
        ? spy.succeeded
          ? `Success. Next wave: +${Math.round(spy.tapPct * 100)}% tap, +${Math.round(spy.critChance * 100)}% crit.`
          : `Caught. Next wave: ${Math.round(spy.tapPct * 100)}% tap, ${Math.round(spy.critChance * 100)}% crit.`
        : `${Math.round(spyData.successChance * 100)}% chance of secrets. Costs ${spyCost.format()} gold.`,
      'body',
    ).setMaxWidth(212),
  )
  new Btn(scene, root, ui, 54, 212, 212, 26, {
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
