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
import { ensureRollCupTextures, ROLL_CUP_H, ROLL_CUP_LIP_TEX, ROLL_CUP_TEX, ROLL_CUP_W } from '../diceCup'
import { attachFlicker, enterOverlay, paintDieFace, prefersReducedMotion, type CupTarget, type DieTarget } from '../motion'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

let showRules = false
let typedWager = ''
let wagerFocused = false

export function diceWagerFocused(): boolean {
  return wagerFocused
}

export function blurDiceWager(): void {
  wagerFocused = false
}

/** Handle digit / backspace / enter while the in-canvas wager field is focused. */
export function handleDiceWagerKey(
  event: KeyboardEvent,
  maxBet: number,
  setBet: (n: number) => void,
  redraw: () => void,
): boolean {
  if (!wagerFocused) return false
  const cap = Math.max(1, Math.floor(maxBet))
  if (event.key === 'Enter') {
    event.preventDefault()
    commitTypedWager(cap, setBet)
    wagerFocused = false
    redraw()
    return true
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    wagerFocused = false
    redraw()
    return true
  }
  if (event.key === 'Backspace') {
    event.preventDefault()
    typedWager = typedWager.slice(0, -1)
    redraw()
    return true
  }
  if (/^\d$/.test(event.key)) {
    event.preventDefault()
    const next = `${typedWager}${event.key}`.replace(/^0+(?=\d)/, '')
    if (next.length <= 7) typedWager = next
    redraw()
    return true
  }
  return false
}

function commitTypedWager(maxBet: number, setBet: (n: number) => void): void {
  const n = Math.floor(Number(typedWager.replace(/[^\d]/g, '')))
  if (!Number.isFinite(n) || n <= 0) return
  const clamped = Math.max(1, Math.min(maxBet, n))
  typedWager = String(clamped)
  setBet(clamped)
}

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
 * Animations: candle flicker + live tumble over Art mid-air silhouette.
 * No dealer/goblin portrait overlay on the dice table.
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
  const hasProps = scene.textures.exists('dice_props')

  const shell = scene.add.container(0, 0)
  root.add(shell)
  ui.add({ x: 0, y: top, w: LAYOUT.bufferW, h: midH, silent: true })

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

  // Large roll cup sits behind the dice so all four can gather into the well, then pour out.
  const feltY = top + 168
  const rollCup = placeRollCup(scene, shell, 320, feltY + 14)

  // Dice rest in front of the cup: player pair nearer the lip, house pair to the sides.
  const playerFaces = o.last?.player ?? [5, 2]
  const houseFaces = o.last?.house ?? [3, 4]
  const playerDice = [
    placeDie(scene, shell, hasProps, 302, feltY + 40, playerFaces[0] ?? 5, 'red'),
    placeDie(scene, shell, hasProps, 340, feltY + 42, playerFaces[1] ?? 2, 'cream'),
  ]
  const houseDice = [
    placeDie(scene, shell, hasProps, 224, feltY + 28, houseFaces[0] ?? 3, 'cream'),
    placeDie(scene, shell, hasProps, 418, feltY + 28, houseFaces[1] ?? 4, 'red'),
  ]
  placeRollCupLip(scene, shell, rollCup)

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

  // Status plate sits on the felt lip; wager/rules share the wood bar.
  const statusY = bottom - 28
  const statusW = 280
  const statusH = 24
  const statusX = 180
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
  const betW = 78
  const wagerW = 58
  const rulesW = 56
  const rollW = 128
  const backW = 118
  const gap = 4
  const maxBet = Math.max(1, Math.floor(maxAllowedBet(sim.gold).toNumber()))
  let barX = 6
  model.betChips.forEach((chip) => {
    new Btn(scene, shell, ui, barX, bottom + 3, betW, d.betH, {
      label: chip.label,
      icon: I.gold,
      variant: o.bet === chip.amount && !wagerFocused ? 'gold' : 'brown',
      onPress: () => {
        wagerFocused = false
        typedWager = String(chip.amount)
        o.setBet(chip.amount)
        audio.play('diceBet')
        pulseBetFeedback(scene, shell, barX + betW / 2, bottom + 3 + d.betH / 2)
      },
    })
    barX += betW + gap
  })

  const wagerX = barX
  const wagerShown = wagerFocused ? typedWager || '_' : String(o.bet)
  shell.add(scene.add.image(wagerX, bottom + 3, nine(scene, wagerFocused ? 'tile_gold' : 'tile_norm', wagerW, d.betH)).setOrigin(0, 0))
  shell.add(txt(scene, wagerX + wagerW / 2, bottom + 3 + d.betH / 2, wagerShown, 'bold', C.woodDark).setOrigin(0.5, 0.5))
  ui.add({
    x: wagerX,
    y: bottom + 3,
    w: wagerW,
    h: d.betH,
    label: 'Custom wager',
    onPress: () => {
      wagerFocused = true
      typedWager = typedWager || String(o.bet)
      ctx.redraw()
    },
  })
  barX += wagerW + gap
  new Btn(scene, shell, ui, barX, bottom + 3, rulesW, d.betH, {
    label: 'Rules',
    variant: showRules ? 'gold' : 'brown',
    onPress: () => {
      if (wagerFocused) commitTypedWager(maxBet, o.setBet)
      wagerFocused = false
      showRules = !showRules
      ctx.redraw()
    },
  })
  barX += rulesW + gap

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
  const rollX = barX
  const rollY = bottom + 1
  const rollH = Math.max(d.rollH, LAYOUT.btn.primaryH - 2)
  new Btn(scene, shell, ui, rollX, rollY, rollW, rollH, {
    label: model.rollLabel,
    icon: I.dicePair,
    variant: rollArmed ? 'gold' : 'grey',
    onPress: () => {
      if (wagerFocused) {
        commitTypedWager(maxBet, o.setBet)
        wagerFocused = false
      }
      const liveDeny = canPlaceDiceBet(sim.gold, o.bet, sim.tavernGamblesThisVisit)
      // Always route through Logic so deny reasons emit onDiceDenied (SFX + status).
      if (!liveDeny) pressRollFeedback(scene, shell, rollX + rollW / 2, rollY + rollH / 2)
      requestDiceBet(o.bet)
    },
  })
  new Btn(scene, shell, ui, LAYOUT.bufferW - backW - 6, bottom + 3, backW, d.betH, {
    label: model.backLabel,
    icon: I.back,
    onPress: () => {
      showRules = false
      wagerFocused = false
      requestLeaveGamble()
    },
  })

  enterOverlay(scene, shell, { fromY: 8, fromScale: 0.96 })

  const tumbleKey = o.tumbleKey ?? ''
  if (o.last && tumbleKey && tumbleKey !== lastTumbleKey) {
    lastTumbleKey = tumbleKey
    resetDiceFaces([...playerDice, ...houseDice], 1)
    playDiceResultMotion(
      scene,
      {
        player: playerDice,
        house: houseDice,
        cup: rollCup,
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
  // No drop shadows under dice — motion sells height via scale only.
  if (scene.textures.exists('dice_sprites') && scene.textures.get('dice_sprites').has(customFrame)) {
    const img = scene.add.image(x, y, 'dice_sprites', customFrame).setOrigin(0.5, 1).setScale(1.1)
    img.setData('dieColor', color)
    img.setData('face', n)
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

/** Centered roll cup used by the pour animation (open leather cup sized for four dice). */
function placeRollCup(scene: Phaser.Scene, root: Phaser.GameObjects.Container, x: number, y: number): CupTarget {
  ensureRollCupTextures(scene)
  if (scene.textures.exists(ROLL_CUP_TEX)) {
    const img = scene.add.image(x, y, ROLL_CUP_TEX).setOrigin(0.5, 1)
    img.setDisplaySize(ROLL_CUP_W, ROLL_CUP_H)
    img.setData('restX', x)
    img.setData('restY', y)
    img.setData('cupW', ROLL_CUP_W)
    img.setData('cupH', ROLL_CUP_H)
    root.add(img)
    return img
  }
  const body = scene.add.rectangle(x, y, ROLL_CUP_W, ROLL_CUP_H, 0x5a3a28, 1).setOrigin(0.5, 1)
  body.setStrokeStyle(2, 0xc4a574, 1)
  body.setData('restX', x)
  body.setData('restY', y)
  body.setData('cupW', ROLL_CUP_W)
  body.setData('cupH', ROLL_CUP_H)
  root.add(body)
  return body
}

function placeRollCupLip(scene: Phaser.Scene, root: Phaser.GameObjects.Container, cup: CupTarget): void {
  if (!scene.textures.exists(ROLL_CUP_LIP_TEX)) return
  const restX = (cup.getData('restX') as number | undefined) ?? cup.x
  const restY = (cup.getData('restY') as number | undefined) ?? cup.y
  const lip = scene.add.image(restX, restY, ROLL_CUP_LIP_TEX).setOrigin(0.5, 1)
  lip.setDisplaySize(ROLL_CUP_W, ROLL_CUP_H)
  cup.setData('lip', lip)
  root.add(lip)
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

