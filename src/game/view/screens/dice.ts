import Phaser from 'phaser'
import {
  canPlaceDiceBet,
  DICE_MAX_PER_VISIT,
  DICE_MAX_WAGER_FRACTION,
  DICE_WIN_MULTIPLIER,
  diceScreenModel,
  maxAllowedBet,
  type DiceDenyReason,
  type DiceResult,
} from '../../../modules/dice'
import { requestDiceBet, requestLeaveGamble } from '../../../modules/tavern'
import { audio } from '../../audio/sfx'
import type { Big } from '../../num/Big'
import { playDiceResultMotion, resetDiceFaces } from '../diceMotion'
import { Btn, C, chromeNine, FONT_UI_SIZE, I, modal, nine, txt } from '../kit3'
import { attachFlicker, enterOverlay, paintDieFace, playDealerReact, prefersReducedMotion, type DieTarget } from '../motion'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

let showRules = false
let typedWager = ''

/** Last settled roll adapted for the dice shell (Logic DiceResult fields). */
export type DiceUiResult = {
  bet: Big
  outcome: 'win' | 'lose' | 'push'
  payout: Big
  net: Big
  player: number[]
  house: number[]
}

/** Tracks which result token already played tumble (avoid re-tumble on incidental redraw). */
let lastTumbleKey = ''

/**
 * Dice shell (still 06): Art plate + Logic `diceScreenModel` bets/ROLL/Back + payoutText.
 * Animations: candle flicker, dealer react, live tumble over Art mid-air silhouette.
 */
export function drawDice(
  ctx: ScreenCtx,
  o: {
    bet: number
    setBet: (n: number) => void
    last: DiceUiResult | null
    deny: DiceDenyReason | null
    /** Bump when a fresh onDiceResult arrives so tumble plays once. */
    tumbleKey?: string
    onBusy?: (busy: boolean) => void
  },
): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const top = LAYOUT.hudTopH - 4
  const bottom = LAYOUT.bufferH - LAYOUT.hudBottomH
  const midH = bottom - top
  const hasInterior = scene.textures.exists('dice_interior')
  const hasTable = scene.textures.exists('dice_table')
  const hasDealer = scene.textures.exists('dice_dealer')
  const hasProps = scene.textures.exists('dice_props')

  const shell = scene.add.container(0, 0)
  root.add(shell)
  ui.add({ x: 0, y: top, w: LAYOUT.bufferW, h: midH, silent: true })

  let dealer: Phaser.GameObjects.Sprite | null = null

  // Art #5 interiors are mid-band only (no baked HUD chrome); fill remainder with night.
  if (hasInterior) {
    shell.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.night, 1).setOrigin(0, 0))
    shell.add(scene.add.image(0, top, 'dice_interior').setOrigin(0, 0))
  } else if (hasTable) {
    shell.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.night, 1).setOrigin(0, 0))
    shell.add(scene.add.image(0, 0, 'dice_table').setOrigin(0, 0))
  } else {
    shell.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.night, 0.88).setOrigin(0, 0))
    const feltX = 200
    const feltY = top + 130
    if (hasDealer) {
      ensureDealerAnim(scene)
      dealer = scene.add.sprite(320, top + 118, 'dice_dealer', 'dice_dealer_idle_0').setOrigin(0.5, 1)
      if (scene.anims.exists('dice_dealer:idle')) dealer.play('dice_dealer:idle')
      shell.add(dealer)
    }
    placeFelt(scene, shell, hasProps, feltX, feltY)
    placeCup(scene, shell, hasProps, feltX - 20, feltY + 48)
    placeCup(scene, shell, hasProps, feltX + 220, feltY + 40)
    placeCoin(scene, shell, hasProps, feltX - 36, feltY + 24)
    placeCoin(scene, shell, hasProps, feltX + 248, feltY + 24)
  }

  // Soft candle / lantern glows over still 06 light sources (works on Art plates too).
  const glowPts: Array<[number, number, number]> = [
    [168, top + 148, 14],
    [472, top + 140, 12],
    [500, top + 132, 10],
    [528, top + 148, 16],
  ]
  for (const [gx, gy, r] of glowPts) {
    const glow = scene.add.rectangle(gx, gy, r, r, C.gold, 0.28).setOrigin(0.5, 0.5)
    shell.add(glow)
    attachFlicker(scene, glow, { minAlpha: 0.1, maxAlpha: 0.38, periodMs: 140 + ((gx + gy) % 90) })
  }
  if (hasProps && scene.textures.get('dice_props').has('prop_candle') && !hasInterior && !hasTable) {
    const cL = scene.add.image(156, top + 120, 'dice_props', 'prop_candle').setOrigin(0, 0)
    const cR = scene.add.image(460, top + 118, 'dice_props', 'prop_candle').setOrigin(0, 0)
    shell.add([cL, cR])
    attachFlicker(scene, cL, { minAlpha: 0.72, maxAlpha: 1, periodMs: 160 })
    attachFlicker(scene, cR, { minAlpha: 0.68, maxAlpha: 1, periodMs: 200 })
  }

  // Natural placement on the clean green felt mat: player dice front-center, house dice beside them.
  const feltY = top + 168
  const playerFaces = o.last?.player ?? [5, 2]
  const houseFaces = o.last?.house ?? [3, 4]
  const playerDice = [
    placeDie(scene, shell, hasProps, 294, feltY, playerFaces[0] ?? 5, 'red'),
    placeDie(scene, shell, hasProps, 346, feltY + 6, playerFaces[1] ?? 2, 'cream'),
  ]
  const houseDice = [
    placeDie(scene, shell, hasProps, 246, feltY + 22, houseFaces[0] ?? 3, 'cream'),
    placeDie(scene, shell, hasProps, 394, feltY + 22, houseFaces[1] ?? 4, 'red'),
  ]

  // Dealer lean overlay (Art plate dealer is painted; lean sprite flashes on tumble).
  if (!dealer && hasDealer) {
    ensureDealerAnim(scene)
    dealer = scene.add
      .sprite(320, top + 132, 'dice_dealer', 'dice_dealer_idle_0')
      .setOrigin(0.5, 1)
      .setScale(hasInterior || hasTable ? 1.15 : 1)
      .setAlpha(hasInterior || hasTable ? 0 : 1)
    if (!(hasInterior || hasTable) && scene.anims.exists('dice_dealer:idle')) dealer.play('dice_dealer:idle')
    shell.add(dealer)
  }

  const logicLast: DiceResult | null = o.last
    ? {
        bet: o.last.bet,
        roll: {
          player: o.last.player,
          house: o.last.house,
          playerSum: o.last.player.reduce((a, b) => a + b, 0),
          houseSum: o.last.house.reduce((a, b) => a + b, 0),
        },
        outcome: o.last.outcome,
        payout: o.last.payout,
        net: o.last.net,
      }
    : null
  const model = diceScreenModel(sim.gold, sim.tavernGamblesThisVisit, logicLast)

  // Idle coin sparkles & lantern pulse on the dice table
  for (const [sx, sy] of [[104, top + 190], [548, top + 188], [320, top + 78]] as Array<[number, number]>) {
    const sp = scene.add.image(sx, sy, 'ui_kit3', 'sparkle').setOrigin(0.5, 0.5).setAlpha(0.4)
    shell.add(sp)
    scene.tweens.add({ targets: sp, alpha: 0.9, angle: 45, duration: 750 + (sx % 200), yoyo: true, repeat: -1 })
  }

  // Status plate above the wood bar (right of Wager/Rules) — tall enough for native glyphs.
  const statusY = bottom - 32
  const statusW = 300
  const statusH = 26
  const statusX = 210
  shell.add(scene.add.image(statusX, statusY, nine(scene, 'modal', statusW, statusH)).setOrigin(0, 0))
  const statusCx = Math.round(statusX + statusW / 2)
  const placeStatus = (label: string, style: 'bold' | 'body', tint: number) => {
    const t = txt(scene, statusCx, statusY, label, style, tint).setOrigin(0.5, 0).setMaxWidth(statusW - 20).setCenterAlign()
    t.setPosition(statusCx, Math.round(statusY + (statusH - FONT_UI_SIZE) / 2))
    shell.add(t)
  }
  if (model.payoutText) {
    placeStatus(model.payoutText, 'bold', o.last?.outcome === 'lose' ? C.warn : C.goldDark)
  } else if (o.deny) {
    placeStatus(denyCopy(o.deny), 'body', C.warn)
  } else {
    placeStatus('Pick a bet, then roll.', 'bold', C.woodDark)
  }

  shell.add(scene.add.image(0, bottom, chromeNine(scene, 'wood_bar', LAYOUT.bufferW, LAYOUT.hudBottomH)).setOrigin(0, 0))
  // Art #5 denser flourishes (prefer sm to fit 30px wood bar; fall back to standard).
  if (scene.textures.exists('chrome_still')) {
    const atlas = scene.textures.get('chrome_still')
    const left = atlas.has('flourish_gold_left_sm') ? 'flourish_gold_left_sm' : atlas.has('flourish_gold_left') ? 'flourish_gold_left' : null
    const right = atlas.has('flourish_gold_right_sm') ? 'flourish_gold_right_sm' : atlas.has('flourish_gold_right') ? 'flourish_gold_right' : null
    if (left) {
      const fr = atlas.get(left)
      shell.add(scene.add.image(2, bottom + Math.max(0, Math.floor((LAYOUT.hudBottomH - fr.cutHeight) / 2)), 'chrome_still', left).setOrigin(0, 0))
    }
    if (right) {
      const fr = atlas.get(right)
      shell.add(
        scene.add
          .image(LAYOUT.bufferW - fr.cutWidth - 2, bottom + Math.max(0, Math.floor((LAYOUT.hudBottomH - fr.cutHeight) / 2)), 'chrome_still', right)
          .setOrigin(0, 0),
      )
    }
  }
  const d = LAYOUT.dice
  model.betChips.forEach((chip, i) => {
    new Btn(scene, shell, ui, 8 + i * (d.betW + 8), bottom + 3, d.betW, d.betH, {
      label: chip.label,
      icon: I.gold,
      variant: o.bet === chip.amount ? 'gold' : 'brown',
      onPress: () => {
        typedWager = String(chip.amount)
        o.setBet(chip.amount)
        audio.play('diceBet')
        pulseBetFeedback(scene, shell, 8 + i * (d.betW + 8) + d.betW / 2, bottom + 3 + d.betH / 2)
      },
    })
  })

  // Typed wager field (DOM overlay) — always available alongside chips.
  const maxBet = maxAllowedBet(sim.gold).toNumber()
  const wagerLabel = typedWager || String(o.bet)
  new Btn(scene, shell, ui, 8, bottom - 26, 120, 20, {
    label: `Wager ${wagerLabel}`,
    variant: 'brown',
    a11y: 'Type a custom wager',
    onPress: () => {
      const raw = window.prompt(`Enter wager (1–${Math.max(1, Math.floor(maxBet))})`, String(o.bet))
      if (raw == null) return
      const n = Math.floor(Number(String(raw).replace(/[^\d]/g, '')))
      if (!Number.isFinite(n) || n <= 0) return
      typedWager = String(n)
      o.setBet(n)
      audio.play('diceBet')
      pulseBetFeedback(scene, shell, 68, bottom - 16)
    },
  })
  new Btn(scene, shell, ui, 132, bottom - 26, 64, 20, {
    label: 'Rules',
    icon: I.scroll,
    variant: showRules ? 'gold' : 'brown',
    onPress: () => {
      showRules = !showRules
      ctx.redraw()
    },
  })

  if (showRules) {
    const f = modal(scene, shell, ui, {
      w: 360,
      h: 160,
      title: 'Dice Rules',
      dim: 0.45,
      onClose: () => {
        showRules = false
        ctx.redraw()
      },
    })
    rootRules(scene, shell, f.left, f.top, f.w - 24, DICE_WIN_MULTIPLIER, DICE_MAX_PER_VISIT, DICE_MAX_WAGER_FRACTION)
    new Btn(scene, shell, ui, f.x + f.w / 2 - 60, f.y + f.h - 30, 120, 22, {
      label: 'Got it',
      variant: 'gold',
      onPress: () => {
        showRules = false
        ctx.redraw()
      },
    })
  }

  const deny = canPlaceDiceBet(sim.gold, o.bet, sim.tavernGamblesThisVisit)
  const rollArmed = !deny
  const rollX = 240
  const rollY = bottom + 1
  const rollH = Math.max(d.rollH, LAYOUT.btn.primaryH - 2)
  new Btn(scene, shell, ui, rollX, rollY, d.rollW, rollH, {
    label: model.rollLabel,
    icon: I.dicePair,
    variant: rollArmed ? 'gold' : 'grey',
    onPress: () => {
      // Always route through Logic so deny reasons emit onDiceDenied (SFX + status).
      if (!deny) pressRollFeedback(scene, shell, rollX + d.rollW / 2, rollY + rollH / 2)
      requestDiceBet(o.bet)
    },
  })
  new Btn(scene, shell, ui, LAYOUT.bufferW - d.backW - 8, bottom + 3, d.backW, d.betH, {
    label: model.backLabel,
    icon: I.back,
    onPress: () => {
      showRules = false
      requestLeaveGamble()
    },
  })

  enterOverlay(scene, shell, { fromY: 8, fromScale: 0.96 })

  const tumbleKey = o.tumbleKey ?? ''
  if (o.last && tumbleKey && tumbleKey !== lastTumbleKey) {
    lastTumbleKey = tumbleKey
    resetDiceFaces([...playerDice, ...houseDice], 1)
    if (dealer) playDealerReact(scene, dealer)
    playDiceResultMotion(
      scene,
      {
        player: playerDice,
        house: houseDice,
        feedbackRoot: shell,
        feedbackAt: { x: 320, y: feltY - 8 },
        onBusy: o.onBusy,
      },
      o.last,
    )
  } else if (!o.last) {
    lastTumbleKey = ''
  }
}

function placeDie(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  hasProps: boolean,
  x: number,
  y: number,
  value: number,
  color: 'red' | 'cream',
): DieTarget {
  const n = Math.max(1, Math.min(6, Math.round(value)))
  const customFrame = `dice_${color}_${n}`
  const shadow = scene.add.ellipse(x, y + 2, 26, 9, 0x000000, 0.38).setOrigin(0.5, 0.5)
  root.add(shadow)
  if (scene.textures.exists('dice_sprites') && scene.textures.get('dice_sprites').has(customFrame)) {
    const img = scene.add.image(x, y, 'dice_sprites', customFrame).setOrigin(0.5, 1).setScale(1.1)
    img.setData('dieColor', color)
    img.setData('face', n)
    img.setData('shadow', shadow)
    img.setData('settleY', y)
    img.setData('homeX', x)
    img.setData('dieScale', 1.1)
    root.add(img)
    return img
  }
  const frame = color === 'red' ? `dice_red_lg_${n}` : `dice_cream_lg_${n}`
  if (hasProps && scene.textures.get('dice_props').has(frame)) {
    const img = scene.add.image(x, y, 'dice_props', frame).setOrigin(0.5, 1).setScale(2)
    img.setData('dieColor', color)
    img.setData('face', n)
    img.setData('shadow', shadow)
    img.setData('settleY', y)
    img.setData('homeX', x)
    img.setData('dieScale', 2)
    root.add(img)
    return img
  }
  const face = color === 'red' ? C.red : C.cream
  const pip = color === 'red' ? C.cream : C.outline
  const die = scene.add.container(x, y)
  die.setData('faceColor', face)
  die.setData('pipColor', pip)
  die.setData('size', 36)
  die.setData('face', n)
  die.setData('dieColor', color)
  die.setData('shadow', shadow)
  die.setData('settleY', y)
  die.setData('homeX', x)
  die.setData('dieScale', 1)
  paintDieFace(die, n)
  root.add(die)
  return die
}

/** Brief gold spark when a wager chip is chosen. */
function pulseBetFeedback(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
): void {
  if (prefersReducedMotion()) return
  const spark = scene.add.image(x, y, 'ui_kit3', 'sparkle').setOrigin(0.5, 0.5).setScale(0.6).setAlpha(0.9)
  root.add(spark)
  scene.tweens.add({
    targets: spark,
    scale: 1.4,
    alpha: 0,
    duration: 220,
    ease: 'Quad.easeOut',
    onComplete: () => {
      if (spark.scene) spark.destroy()
    },
  })
}

/** Squash-pop on ROLL so the press feels physical before the toss. */
function pressRollFeedback(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
): void {
  if (prefersReducedMotion()) return
  const ring = scene.add.rectangle(x, y, 36, 12, C.gold, 0.35).setOrigin(0.5, 0.5)
  root.add(ring)
  scene.tweens.add({
    targets: ring,
    scaleX: 2.2,
    scaleY: 1.6,
    alpha: 0,
    duration: 180,
    ease: 'Quad.easeOut',
    onComplete: () => {
      if (ring.scene) ring.destroy()
    },
  })
}

function placeFelt(scene: Phaser.Scene, root: Phaser.GameObjects.Container, hasProps: boolean, x: number, y: number): void {
  if (scene.textures.exists('felt_mat_still')) {
    root.add(scene.add.image(x, y, 'felt_mat_still').setOrigin(0, 0).setDisplaySize(240, 100))
    return
  }
  if (hasProps && scene.textures.get('dice_props').has('felt_mat_lg')) {
    root.add(scene.add.image(x, y, 'dice_props', 'felt_mat_lg').setOrigin(0, 0))
    return
  }
  root.add(scene.add.rectangle(x, y, 240, 100, 0x3a6b3a).setOrigin(0, 0))
}

function placeCup(scene: Phaser.Scene, root: Phaser.GameObjects.Container, hasProps: boolean, x: number, y: number): void {
  if (!hasProps || !scene.textures.get('dice_props').has('dice_cup')) return
  const img = scene.add.image(x, y, 'dice_props', 'dice_cup').setOrigin(0, 0)
  const fr = scene.textures.get('dice_props').get('dice_cup')
  if (fr.cutWidth > 64) img.setCrop(Math.floor((fr.cutWidth - 36) / 2), Math.floor((fr.cutHeight - 28) / 2), 36, 28)
  root.add(img)
}

function placeCoin(scene: Phaser.Scene, root: Phaser.GameObjects.Container, hasProps: boolean, x: number, y: number): void {
  if (!hasProps || !scene.textures.get('dice_props').has('coin_stack')) return
  const img = scene.add.image(x, y, 'dice_props', 'coin_stack').setOrigin(0, 0)
  const fr = scene.textures.get('dice_props').get('coin_stack')
  if (fr.cutWidth > 64) img.setCrop(Math.floor((fr.cutWidth - 28) / 2), Math.floor((fr.cutHeight - 20) / 2), 28, 20)
  root.add(img)
}

function denyCopy(reason: DiceDenyReason): string {
  switch (reason) {
    case 'limit':
      return 'No more gambles this visit'
    case 'broke':
      return 'Not enough gold'
    case 'cap':
      return 'Bet too high for your pouch'
    case 'bad_bet':
      return 'Pick a listed bet'
    default:
      return 'Cannot roll now'
  }
}

function rootRules(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
  w: number,
  winMult: number,
  maxPerVisit: number,
  maxFrac: number,
): void {
  const lines = [
    `Player vs house, ${2}d6 — higher sum wins.`,
    `Win pays ×${winMult} your stake. Ties push the stake back.`,
    `Up to ${maxPerVisit} rolls per shop visit.`,
    `Max wager is ${Math.round(maxFrac * 100)}% of your gold (or chips).`,
    'Type a custom wager or use the Bet chips anytime.',
  ]
  lines.forEach((line, i) => {
    root.add(txt(scene, x, y + i * 14, line, 'body').setMaxWidth(w))
  })
}

function ensureDealerAnim(scene: Phaser.Scene): void {
  if (!scene.anims.exists('dice_dealer:idle')) {
    scene.anims.create({
      key: 'dice_dealer:idle',
      frames: [
        { key: 'dice_dealer', frame: 'dice_dealer_idle_0' },
        { key: 'dice_dealer', frame: 'dice_dealer_idle_1' },
      ],
      frameRate: 3,
      repeat: -1,
    })
  }
  if (!scene.anims.exists('dice_dealer:lean')) {
    scene.anims.create({
      key: 'dice_dealer:lean',
      frames: [{ key: 'dice_dealer', frame: 'dice_dealer_lean_0' }],
      frameRate: 1,
      repeat: 0,
    })
  }
}
