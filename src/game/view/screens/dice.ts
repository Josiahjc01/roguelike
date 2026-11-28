import { canPlaceDiceBet, DICE_BET_OPTIONS, DICE_COPY, type DiceDenyReason } from '../../../modules/dice'
import { COPY } from '../../../modules/copy'
import { requestDiceBet, requestLeaveGamble } from '../../../modules/tavern'
import type { Big } from '../../num/Big'
import { Btn, C, I, nine, txt } from '../kit3'
import type { ScreenCtx } from './common'

/** Last settled roll from Logic's onDiceResult (still 06 shell). */
export type DiceUiResult = {
  bet: Big
  outcome: 'win' | 'lose' | 'push'
  payout: Big
  net: Big
  player: number[]
  house: number[]
}

/** Dice gamble shell using Art dice_interior / dice_dealer / dice_props (art_code_wiring.json). */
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
  const top = 24
  const bottom = 330
  const midH = bottom - top
  const hasInterior = scene.textures.exists('dice_interior')
  const hasDealer = scene.textures.exists('dice_dealer')
  const hasProps = scene.textures.exists('dice_props')

  root.add(scene.add.rectangle(0, top, 640, midH, C.night, 0.88).setOrigin(0, 0))
  ui.add({ x: 0, y: top, w: 640, h: midH, silent: true })

  if (hasInterior) {
    root.add(scene.add.image(0, top, 'dice_interior').setOrigin(0, 0))
  } else {
    root.add(scene.add.rectangle(48, top + 16, 544, midH - 56, C.woodDark).setOrigin(0, 0))
    root.add(scene.add.image(48, top + 16, nine(scene, 'wood_frame', 544, midH - 56)).setOrigin(0, 0))
  }

  if (hasDealer) {
    ensureDealerAnim(scene)
    const dealer = scene.add.sprite(320, top + 118, 'dice_dealer', 'dice_dealer_idle_0').setOrigin(0.5, 1)
    if (scene.anims.exists('dice_dealer:idle')) dealer.play('dice_dealer:idle')
    root.add(dealer)
  } else if (scene.textures.exists('tavern_barkeep')) {
    root.add(scene.add.sprite(320, top + 118, 'tavern_barkeep', 'tavern_barkeep_idle_0').setOrigin(0.5, 1).setScale(2.5))
  }

  if (hasProps) {
    root.add(scene.add.image(220, top + 96, 'dice_props', 'prop_candle').setOrigin(0, 0))
    root.add(scene.add.image(400, top + 96, 'dice_props', 'prop_lantern').setOrigin(0, 0))
  }

  const feltX = 200
  const feltY = top + 130
  const feltW = 240
  const feltH = 100
  if (hasProps && scene.textures.get('dice_props').has('felt_mat_lg')) {
    root.add(scene.add.image(feltX, feltY, 'dice_props', 'felt_mat_lg').setOrigin(0, 0))
  } else {
    root.add(scene.add.rectangle(feltX, feltY, feltW, feltH, 0x3a6b3a).setOrigin(0, 0))
    root.add(scene.add.rectangle(feltX + 2, feltY + 2, feltW - 4, feltH - 4, 0x4a8a4a).setOrigin(0, 0))
  }

  const player = o.last?.player ?? [5, 2]
  const house = o.last?.house ?? [3, 4]
  placeDie(scene, root, hasProps, feltX + 54, feltY + 28, player[0] ?? 5, 'red')
  placeDie(scene, root, hasProps, feltX + 100, feltY + 36, player[1] ?? 2, 'cream')
  placeDie(scene, root, hasProps, feltX + 150, feltY + 28, house[0] ?? 3, 'cream')
  placeDie(scene, root, hasProps, feltX + 196, feltY + 36, house[1] ?? 4, 'red')

  if (hasProps) {
    root.add(scene.add.image(feltX - 40, feltY + 24, 'dice_props', 'coin_stack').setOrigin(0, 0))
    root.add(scene.add.image(feltX + feltW + 8, feltY + 24, 'dice_props', 'coin_stack').setOrigin(0, 0))
    root.add(scene.add.image(feltX - 28, feltY + 70, 'dice_props', 'dice_cup').setOrigin(0, 0))
  }

  const statusY = feltY + feltH + 8
  if (o.last) {
    const msg =
      o.last.outcome === 'win'
        ? `Won +${o.last.net.format()} ${COPY.gold}`
        : o.last.outcome === 'push'
          ? 'Push — stake returned'
          : `Lost ${o.last.bet.format()} ${COPY.gold}`
    root.add(txt(scene, 320, statusY, msg, 'bold', o.last.outcome === 'lose' ? C.warn : C.gold).setOrigin(0.5, 0))
  } else if (o.deny) {
    root.add(txt(scene, 320, statusY, denyCopy(o.deny), 'body', C.warn).setOrigin(0.5, 0))
  } else {
    root.add(txt(scene, 320, statusY, 'Pick a bet, then roll.', 'body', C.leather).setOrigin(0.5, 0))
  }

  root.add(scene.add.image(0, bottom, nine(scene, 'wood_bar', 640, 30)).setOrigin(0, 0))
  const bets = DICE_BET_OPTIONS.length ? [...DICE_BET_OPTIONS] : [10, 50]
  bets.forEach((amount, i) => {
    new Btn(scene, root, ui, 8 + i * 110, bottom + 3, 104, 24, {
      label: DICE_COPY.betLabel(amount),
      icon: I.gold,
      variant: o.bet === amount ? 'gold' : 'brown',
      onPress: () => o.setBet(amount),
    })
  })

  const deny = canPlaceDiceBet(sim.gold, o.bet, sim.tavernGamblesThisVisit)
  new Btn(scene, root, ui, 240, bottom + 3, 160, 24, {
    label: DICE_COPY.rollDice,
    icon: I.dicePair,
    variant: deny ? 'grey' : 'gold',
    onPress: () => {
      if (deny) return
      requestDiceBet(o.bet)
    },
  })
  new Btn(scene, root, ui, 456, bottom + 3, 176, 24, {
    label: DICE_COPY.backToTavern,
    icon: I.back,
    onPress: () => requestLeaveGamble(),
  })
}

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
    root.add(scene.add.image(x, y, 'dice_props', frame).setOrigin(0, 0))
    return
  }
  // Fallback rectangles if Art assets are not loaded yet
  const face = color === 'red' ? C.red : C.cream
  const pip = color === 'red' ? C.cream : C.outline
  const size = 28
  root.add(scene.add.rectangle(x + 2, y + 2, size, size, C.outline, 0.45).setOrigin(0, 0))
  root.add(scene.add.rectangle(x, y, size, size, face).setOrigin(0, 0))
  for (const [px, py] of [
    [12, 12],
    [6, 6],
    [18, 18],
  ].slice(0, n > 3 ? 3 : n)) {
    root.add(scene.add.rectangle(x + px, y + py, 3, 3, pip).setOrigin(0, 0))
  }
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
