import { canPlaceDiceBet, diceScreenModel, type DiceDenyReason, type DiceResult } from '../../../modules/dice'
import { requestDiceBet, requestLeaveGamble } from '../../../modules/tavern'
import type { Big } from '../../num/Big'
import { Btn, C, chromeNine, I, txt } from '../kit3'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

/** Last settled roll adapted for the dice shell (Logic DiceResult fields). */
export type DiceUiResult = {
  bet: Big
  outcome: 'win' | 'lose' | 'push'
  payout: Big
  net: Big
  player: number[]
  house: number[]
}

/**
 * Dice shell (still 06): Art plate + Logic `diceScreenModel` bets/ROLL/Back + payoutText.
 * Bet brown idle / gold selected; ROLL cream/gold when bet set and affordable.
 */
export function drawDice(
  ctx: ScreenCtx,
  o: {
    bet: number
    setBet: (n: number) => void
    last: DiceUiResult | null
    deny: DiceDenyReason | null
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

  ui.add({ x: 0, y: top, w: LAYOUT.bufferW, h: midH, silent: true })

  // Art #5 interiors are mid-band only (no baked HUD chrome); fill remainder with night.
  if (hasInterior) {
    root.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.night, 1).setOrigin(0, 0))
    root.add(scene.add.image(0, top, 'dice_interior').setOrigin(0, 0))
  } else if (hasTable) {
    root.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.night, 1).setOrigin(0, 0))
    root.add(scene.add.image(0, 0, 'dice_table').setOrigin(0, 0))
  } else {
    root.add(scene.add.rectangle(0, top, LAYOUT.bufferW, midH, C.night, 0.88).setOrigin(0, 0))
    const feltX = 200
    const feltY = top + 130
    if (hasDealer) {
      ensureDealerAnim(scene)
      const dealer = scene.add.sprite(320, top + 118, 'dice_dealer', 'dice_dealer_idle_0').setOrigin(0.5, 1)
      if (scene.anims.exists('dice_dealer:idle')) dealer.play('dice_dealer:idle')
      root.add(dealer)
    }
    placeFelt(scene, root, hasProps, feltX, feltY)
    const player = o.last?.player ?? [5, 2]
    const house = o.last?.house ?? [3, 4]
    placeDie(scene, root, hasProps, feltX + 54, feltY + 28, player[0] ?? 5, 'red')
    placeDie(scene, root, hasProps, feltX + 100, feltY + 36, player[1] ?? 2, 'cream')
    placeDie(scene, root, hasProps, feltX + 150, feltY + 28, house[0] ?? 3, 'cream')
    placeDie(scene, root, hasProps, feltX + 196, feltY + 36, house[1] ?? 4, 'red')
    placeCup(scene, root, hasProps, feltX - 20, feltY + 48)
    placeCup(scene, root, hasProps, feltX + 220, feltY + 40)
    placeCoin(scene, root, hasProps, feltX - 36, feltY + 24)
    placeCoin(scene, root, hasProps, feltX + 248, feltY + 24)
  }

  if ((hasInterior || hasTable) && o.last && hasProps) {
    const player = o.last.player
    const house = o.last.house
    placeDie(scene, root, true, 250, top + 150, player[0] ?? 1, 'red')
    placeDie(scene, root, true, 290, top + 158, player[1] ?? 1, 'cream')
    placeDie(scene, root, true, 340, top + 150, house[0] ?? 1, 'cream')
    placeDie(scene, root, true, 380, top + 158, house[1] ?? 1, 'red')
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

  const statusY = bottom - 28
  root.add(scene.add.rectangle(160, statusY - 2, 320, 16, C.outline, 0.5).setOrigin(0, 0))
  if (model.payoutText) {
    root.add(txt(scene, 320, statusY + 2, model.payoutText, 'bold', o.last?.outcome === 'lose' ? C.warn : C.gold).setOrigin(0.5, 0))
  } else if (o.deny) {
    root.add(txt(scene, 320, statusY + 2, denyCopy(o.deny), 'body', C.warn).setOrigin(0.5, 0))
  } else {
    root.add(txt(scene, 320, statusY + 2, 'Pick a bet, then roll.', 'body', C.cream).setOrigin(0.5, 0))
  }

  root.add(scene.add.image(0, bottom, chromeNine(scene, 'wood_bar', LAYOUT.bufferW, LAYOUT.hudBottomH)).setOrigin(0, 0))
  // Art #5 denser flourishes (prefer sm to fit 30px wood bar; fall back to standard).
  if (scene.textures.exists('chrome_still')) {
    const atlas = scene.textures.get('chrome_still')
    const left = atlas.has('flourish_gold_left_sm') ? 'flourish_gold_left_sm' : atlas.has('flourish_gold_left') ? 'flourish_gold_left' : null
    const right = atlas.has('flourish_gold_right_sm') ? 'flourish_gold_right_sm' : atlas.has('flourish_gold_right') ? 'flourish_gold_right' : null
    if (left) {
      const fr = atlas.get(left)
      root.add(scene.add.image(2, bottom + Math.max(0, Math.floor((LAYOUT.hudBottomH - fr.cutHeight) / 2)), 'chrome_still', left).setOrigin(0, 0))
    }
    if (right) {
      const fr = atlas.get(right)
      root.add(
        scene.add
          .image(LAYOUT.bufferW - fr.cutWidth - 2, bottom + Math.max(0, Math.floor((LAYOUT.hudBottomH - fr.cutHeight) / 2)), 'chrome_still', right)
          .setOrigin(0, 0),
      )
    }
  }
  const d = LAYOUT.dice
  model.betChips.forEach((chip, i) => {
    new Btn(scene, root, ui, 8 + i * (d.betW + 8), bottom + 3, d.betW, d.betH, {
      label: chip.label,
      icon: I.gold,
      variant: o.bet === chip.amount ? 'gold' : 'brown',
      onPress: () => o.setBet(chip.amount),
    })
  })

  const deny = canPlaceDiceBet(sim.gold, o.bet, sim.tavernGamblesThisVisit)
  const rollArmed = !deny
  new Btn(scene, root, ui, 240, bottom + 1, d.rollW, Math.max(d.rollH, LAYOUT.btn.primaryH - 2), {
    label: model.rollLabel,
    icon: I.dicePair,
    variant: rollArmed ? 'gold' : 'grey',
    onPress: () => {
      if (deny) return
      requestDiceBet(o.bet)
    },
  })
  new Btn(scene, root, ui, LAYOUT.bufferW - d.backW - 8, bottom + 3, d.backW, d.betH, {
    label: model.backLabel,
    icon: I.back,
    onPress: () => requestLeaveGamble(),
  })
}

/** Art packs still-scale dice into padded 240×100 cells — crop to ~32px glyph. */
function placeDie(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  hasProps: boolean,
  x: number,
  y: number,
  value: number,
  color: 'red' | 'cream',
): void {
  const n = Math.max(1, Math.min(6, Math.round(value)))
  const frame = color === 'red' ? `dice_red_lg_${n}` : `dice_cream_lg_${n}`
  if (hasProps && scene.textures.get('dice_props').has(frame)) {
    const img = scene.add.image(x, y, 'dice_props', frame).setOrigin(0, 0)
    const fr = scene.textures.get('dice_props').get(frame)
    if (fr.cutWidth > 64) {
      const cw = 32
      const ch = 32
      img.setCrop(Math.floor((fr.cutWidth - cw) / 2), Math.floor((fr.cutHeight - ch) / 2), cw, ch)
    }
    root.add(img)
    return
  }
  const face = color === 'red' ? C.red : C.cream
  const pip = color === 'red' ? C.cream : C.outline
  root.add(scene.add.rectangle(x, y, 28, 28, face).setOrigin(0, 0))
  root.add(scene.add.rectangle(x + 12, y + 12, 3, 3, pip).setOrigin(0, 0))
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

function ensureDealerAnim(scene: Phaser.Scene): void {
  if (scene.anims.exists('dice_dealer:idle')) return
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
