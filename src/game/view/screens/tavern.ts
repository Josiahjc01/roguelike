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
import { FEATURE_UNLOCK, loansUnlocked, spyUnlocked, gambleUnlocked } from '../../../modules/featureUnlocks'
import { session } from '../../session'
import { Btn, C, chromeNine, FONT_UI_SIZE, I, nine, txt, type IconRef } from '../kit3'
import { attachFlicker, prefersReducedMotion } from '../motion'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

export type TavernTab = 'bar' | 'borrow' | 'spy'

const QUIPS = {
  idle: 'Coin, ale or secrets. Pick one.',
  debt: 'The rich goblin keeps his ledger. Pay him back.',
  defaulted: 'You hit the 250% cap. Gold is garnished each wave.',
  spyWin: 'SUCCESS — My lad marked their weak spots for the next wave!',
  spyLose: 'FAIL — They caught my lad. He talked. Next wave hurts.',
}

const TAB_ICON: Partial<Record<TavernActionId, IconRef>> = {
  bar: I.tower,
  borrow: I.gold,
  spy: I.scroll,
  gamble: I.dice,
  nextWave: I.flag,
  backToShop: I.back,
}

const NPC_TIP: Record<'borrow' | 'spy' | 'bar', { title: string; body: string }> = {
  borrow: {
    title: 'Rich Goblin',
    body: 'Loans after Wave 10. Interest climbs each wave; pay him back before the 250% garnish cap.',
  },
  spy: {
    title: 'Hooded Spy',
    body: 'Unlocks after Wave 13. Pay for a chance at next-wave tap/crit buffs — failure applies penalties.',
  },
  bar: {
    title: 'Bartender',
    body: 'Runs the house. Gamble opens at Wave 15. Back to Shop returns you to upgrades.',
  },
}

let lastCamTab: TavernTab = 'bar'
/** Avoid enterOverlay flash when redrawing the same tavern visit. */
let tavernVisitToken = 0
let lastDrawnVisit = -1
let hoverNpc: 'borrow' | 'spy' | 'bar' | null = null

/** Zooms cleanly to fit the full mid-band viewport with zero edge clipping. */
function camTarget(tab: TavernTab, top: number, midH: number): { x: number; y: number; scale: number } {
  if (tab === 'borrow') {
    const scale = 1.42
    const x = Math.min(0, Math.max(LAYOUT.bufferW * (1 - scale), 0))
    const y = Math.min(top, Math.max(top + midH * (1 - scale), top - midH * (scale - 1)))
    return { x, y, scale }
  }
  if (tab === 'spy') {
    const scale = 1.42
    const x = LAYOUT.bufferW * (1 - scale)
    const y = top + midH * (1 - scale)
    return { x, y, scale }
  }
  return { x: 0, y: 0, scale: 1 }
}

export function beginTavernVisit(): void {
  tavernVisitToken += 1
  lastCamTab = 'bar'
  hoverNpc = null
}

/** Tavern hub: full-screen interior with clamped NPC zoom, hover tips, and bottom actions. */
export function drawTavern(
  ctx: ScreenCtx,
  o: { tab: TavernTab; setTab: (t: TavernTab) => void },
): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const top = LAYOUT.hudTopH - 4
  const bottom = LAYOUT.bufferH - LAYOUT.hudBottomH
  const midH = bottom - top
  const cleared = sim.highestCleared

  ui.add({ x: 0, y: top, w: LAYOUT.bufferW, h: midH, silent: true })

  const camLayer = scene.add.container(0, 0)
  root.add(camLayer)
  const maskGfx = scene.make.graphics({})
  maskGfx.fillStyle(0xffffff, 1)
  maskGfx.fillRect(0, top, LAYOUT.bufferW, midH)
  camLayer.setMask(maskGfx.createGeometryMask())
  root.once('destroy', () => maskGfx.destroy())

  drawInterior(ctx, camLayer, top, midH, o.tab)

  const prev = camTarget(lastCamTab, top, midH)
  const nextTarget = camTarget(o.tab, top, midH)
  // Animate only the camera layer — never re-flash the whole tavern root on redraw.
  if (lastCamTab !== o.tab && !prefersReducedMotion()) {
    camLayer.setPosition(prev.x, prev.y).setScale(prev.scale)
    scene.tweens.add({
      targets: camLayer,
      x: nextTarget.x,
      y: nextTarget.y,
      scaleX: nextTarget.scale,
      scaleY: nextTarget.scale,
      duration: 280,
      ease: 'Cubic.Out',
    })
  } else {
    camLayer.setPosition(nextTarget.x, nextTarget.y).setScale(nextTarget.scale)
  }
  lastCamTab = o.tab

  if (o.tab === 'bar') {
    addNpcHotspot(ctx, 80, top + 120, 120, 140, 'borrow', () => {
      if (loansUnlocked(cleared) || sim.tavernDebt.gt(0)) o.setTab('borrow')
    })
    addNpcHotspot(ctx, 470, top + 120, 130, 140, 'spy', () => {
      if (spyUnlocked(cleared)) o.setTab('spy')
    })
    addNpcHotspot(ctx, 280, top + 110, 100, 150, 'bar', () => {})
  }

  if (hoverNpc) {
    const tip = NPC_TIP[hoverNpc]
    const bx = hoverNpc === 'spy' ? 360 : hoverNpc === 'borrow' ? 40 : 200
    const by = top + 40
    root.add(scene.add.image(bx, by, nine(scene, 'modal', 220, 56)).setOrigin(0, 0))
    root.add(txt(scene, bx + 10, by + 8, tip.title, 'bold'))
    root.add(txt(scene, bx + 10, by + 24, tip.body, 'body', C.woodMid).setMaxWidth(200))
  }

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
          hoverNpc = null
          ctx.close()
          return
        }
        if (action.bind === 'onRequestEnterGamble') {
          if (!gambleUnlocked(cleared)) return
          lastCamTab = 'bar'
          hoverNpc = null
          requestEnterGamble()
          return
        }
        if (action.bind === 'beginNextWave') {
          if (requestNextWave()) {
            lastCamTab = 'bar'
            hoverNpc = null
            ctx.close()
          }
          return
        }
        if (action.id === 'borrow') {
          if (loansUnlocked(cleared) || sim.tavernDebt.gt(0)) o.setTab('borrow')
          return
        }
        if (action.id === 'spy') {
          if (spyUnlocked(cleared)) o.setTab('spy')
          return
        }
        if (action.id === 'bar') o.setTab('bar')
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
          hoverNpc = null
          ctx.close()
        }
      },
    })
  }
  // First paint of a visit only — prevents background flash on tab redraws.
  if (lastDrawnVisit !== tavernVisitToken) {
    lastDrawnVisit = tavernVisitToken
  }
}

function addNpcHotspot(
  ctx: ScreenCtx,
  x: number,
  y: number,
  w: number,
  h: number,
  id: 'borrow' | 'spy' | 'bar',
  onPress: () => void,
): void {
  const { ui } = ctx
  ui.add({
    x,
    y,
    w,
    h,
    label: NPC_TIP[id].title,
    onPress: () => {
      hoverNpc = id
      onPress()
      ctx.redraw()
    },
    setHover: (over) => {
      const next = over ? id : hoverNpc === id ? null : hoverNpc
      if (over) {
        if (hoverNpc !== id) {
          hoverNpc = id
          ctx.redraw()
        }
      } else if (hoverNpc === id) {
        hoverNpc = null
        ctx.redraw()
      }
      void next
    },
  })
}

function drawInterior(
  ctx: ScreenCtx,
  camLayer: Phaser.GameObjects.Container,
  top: number,
  midH: number,
  tab: TavernTab,
): void {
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
    if (scene.textures.exists('tavern_npcs_anim')) {
      const reduced = prefersReducedMotion()
      const addNpc = (x: number, y: number, name: string) => {
        const sp = scene.add.sprite(x, y, 'tavern_npcs_anim', `${name}_idle_0`).setOrigin(0.5, 1)
        if (!reduced && scene.anims.exists(`${name}:idle`)) sp.play(`${name}:idle`)
        camLayer.add(sp)
      }
      addNpc(88, top + midH - 52, 'tavern_patron_rich')
      addNpc(552, top + midH - 52, 'tavern_spy')
      addNpc(320, top + midH - 56, 'tavern_bartender')
    } else if (scene.textures.exists('tavern_npcs')) {
      camLayer.add(scene.add.image(88, top + midH - 52, 'tavern_npcs', 'tavern_patron_rich').setOrigin(0.5, 1))
      camLayer.add(scene.add.image(552, top + midH - 52, 'tavern_npcs', 'tavern_spy').setOrigin(0.5, 1))
      camLayer.add(scene.add.image(320, top + midH - 56, 'tavern_npcs', 'tavern_bartender').setOrigin(0.5, 1))
    }
  }

  attachTavernFire(scene, camLayer, top, midH, painted, tab)
  // Animated pixel beeswax candles along the counter & tables (#10)
  if (scene.textures.exists('tavern_candles')) {
    const reduced = prefersReducedMotion()
    const spots = [
      { x: 138, y: top + midH - 64 },
      { x: 268, y: top + midH - 70 },
      { x: 374, y: top + midH - 70 },
      { x: 504, y: top + midH - 64 },
    ]
    for (const s of spots) {
      const c = scene.add.sprite(s.x, s.y, 'tavern_candles', 'candle_0').setOrigin(0.5, 1)
      if (!reduced && scene.anims.exists('tavern_candles:flicker')) c.play('tavern_candles:flicker')
      camLayer.add(c)
    }
  }

  const spy = sim.tavernSpyState
  const cleared = sim.highestCleared
  const quip =
    tab === 'borrow'
      ? !loansUnlocked(cleared) && sim.tavernDebt.lte(0)
        ? `Loans unlock after Wave ${FEATURE_UNLOCK.loansWave}. Come back with scars.`
        : sim.tavernLoanDefaulted
          ? 'Heh! 250% cap hit — half your wave gold is mine till we are even!'
          : sim.tavernDebt.gt(0)
            ? 'Tick-tock, Your Majesty. Interest climbs every wave you dodge me.'
            : sim.gold.lt(25)
              ? 'Pockets jingling with lint? I can float you a royal tab.'
              : 'Need quick coin for the shop? My rates are... mostly legal.'
      : tab === 'spy'
        ? !spyUnlocked(cleared)
          ? `Spy work after Wave ${FEATURE_UNLOCK.spyWave}. Patience, Your Majesty.`
          : spy
            ? spy.succeeded
              ? QUIPS.spyWin
              : QUIPS.spyLose
            : 'Slip me a few coins and I will scout the next wave for you.'
        : sim.tavernLoanDefaulted
          ? QUIPS.defaulted
          : spy
            ? spy.succeeded
              ? QUIPS.spyWin
              : QUIPS.spyLose
            : sim.tavernDebt.gt(0)
              ? QUIPS.debt
              : sim.tavernGamblesThisVisit > 0
                ? 'Hot dice tonight! Care to press your luck or save the coin?'
                : !gambleUnlocked(cleared)
                  ? `Dice table opens at Wave ${FEATURE_UNLOCK.gambleWave}.`
                  : sim.gold.gte(150)
                    ? 'Heavy coin purse! The dice table is calling your name.'
                    : QUIPS.idle
  // Speech plate over the hall — sized to the quip so gambling/loan tips sit centered in a real box.
  const quipText = txt(scene, 0, 0, `"${quip}"`, 'bold', C.woodDark).setOrigin(0.5, 0).setMaxWidth(360).setCenterAlign()
  const lines = Math.max(1, Math.round(quipText.height / Math.max(1, FONT_UI_SIZE)))
  const glyphH = FONT_UI_SIZE * lines
  const boxW = Math.min(420, Math.max(220, Math.round(quipText.width + 24)))
  const boxH = Math.max(26, glyphH + 10)
  const boxX = Math.round(320 - boxW / 2)
  const boxY = top + 12
  root.add(scene.add.image(boxX, boxY, nine(scene, 'modal', boxW, boxH)).setOrigin(0, 0))
  // Use glyph height (not BMFont lineHeight) so cream text sits true-center in the plate.
  quipText.setPosition(320, Math.round(boxY + (boxH - glyphH) / 2))
  root.add(quipText)
}

function attachTavernFire(
  scene: Phaser.Scene,
  camLayer: Phaser.GameObjects.Container,
  top: number,
  midH: number,
  painted: boolean,
  tab: TavernTab,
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
    const barBob = scene.add.rectangle(338, top + 144, 18, 14, C.cream, 0.14).setOrigin(0.5, 0.5)
    camLayer.add(barBob)
    scene.tweens.add({ targets: barBob, y: barBob.y - 2, alpha: 0.28, duration: 850, yoyo: true, repeat: -1, ease: 'Sine.InOut' })

    const mugSway = scene.add.rectangle(296, top + 74, 8, 8, C.gold, 0.18).setOrigin(0.5, 0.5)
    camLayer.add(mugSway)
    scene.tweens.add({ targets: mugSway, x: mugSway.x + 2, alpha: 0.34, duration: 1200, yoyo: true, repeat: -1, ease: 'Sine.InOut' })

    const patronBob = scene.add.rectangle(86, top + 118, 14, 10, C.cream, 0.12).setOrigin(0.5, 0.5)
    camLayer.add(patronBob)
    scene.tweens.add({ targets: patronBob, y: patronBob.y - 2, alpha: 0.24, duration: 1050, yoyo: true, repeat: -1, ease: 'Sine.InOut' })

    const coinGlint = scene.add.image(102, top + midH - 64, 'ui_kit3', 'sparkle').setOrigin(0.5, 0.5).setScale(tab === 'borrow' ? 1.4 : 1)
    camLayer.add(coinGlint)
    scene.tweens.add({
      targets: coinGlint,
      y: coinGlint.y - 4,
      angle: 45,
      alpha: { from: 0.35, to: 1 },
      duration: tab === 'borrow' ? 520 : 800,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    })

    const spyEyeL = scene.add.rectangle(530, top + midH - 102, 3, 2, C.gold, 0.45).setOrigin(0.5, 0.5)
    const spyEyeR = scene.add.rectangle(539, top + midH - 102, 3, 2, C.gold, 0.45).setOrigin(0.5, 0.5)
    camLayer.add([spyEyeL, spyEyeR])
    scene.tweens.add({
      targets: [spyEyeL, spyEyeR],
      alpha: 1,
      scaleX: tab === 'spy' ? 1.3 : 1.1,
      duration: tab === 'spy' ? 650 : 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    })
  }
}

function drawBorrowPanel(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  root.add(scene.add.image(280, 56, nine(scene, 'modal', 320, 214)).setOrigin(0, 0))
  ui.add({ x: 280, y: 56, w: 320, h: 214, silent: true })
  root.add(txt(scene, 294, 68, TAVERN_COPY.borrowGold, 'title'))
  const hasDebt = sim.tavernDebt.gt(0)

  if (!loansUnlocked(sim.highestCleared) && !hasDebt) {
    root.add(
      txt(
        scene,
        294,
        110,
        `The Rich Goblin keeps his coin purse shut until you clear Wave ${FEATURE_UNLOCK.loansWave}.`,
        'body',
        C.warn,
      ).setMaxWidth(292),
    )
    return
  }

  if (hasDebt) {
    const cap = sim.tavernLoanCap.gt(0) ? sim.tavernLoanCap : sim.tavernDebt.times(TAVERN_LOAN_CAP_MULT).round()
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

  if (!spyUnlocked(sim.highestCleared)) {
    root.add(
      txt(
        scene,
        54,
        100,
        `The Hooded Spy only works jobs after Wave ${FEATURE_UNLOCK.spyWave}.`,
        'body',
        C.warn,
      ).setMaxWidth(212),
    )
    return
  }

  if (spy) {
    const tone = spy.succeeded ? C.goldDark : C.warn
    root.add(
      txt(
        scene,
        54,
        96,
        spy.succeeded ? 'OUTCOME: SUCCESS' : 'OUTCOME: FAIL',
        'bold',
        tone,
      ),
    )
    root.add(
      txt(
        scene,
        54,
        116,
        spy.succeeded
          ? `Next wave: +${Math.round(spy.tapPct * 100)}% tap, +${Math.round(spy.critChance * 100)}% crit.`
          : `Next wave: ${Math.round(spy.tapPct * 100)}% tap, ${Math.round(spy.critChance * 100)}% crit.`,
        'body',
      ).setMaxWidth(212),
    )
  } else {
    root.add(
      txt(
        scene,
        54,
        100,
        `${Math.round(spyData.successChance * 100)}% chance of secrets. Costs ${spyCost.format()} gold.`,
        'body',
      ).setMaxWidth(212),
    )
  }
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
