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

/** Dice gamble shell: Bet 10/50, ROLL DICE → onRequestDiceBet, Back to Tavern → onRequestLeaveGamble. */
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

  root.add(scene.add.rectangle(0, top, 640, midH, C.night, 0.88).setOrigin(0, 0))
  ui.add({ x: 0, y: top, w: 640, h: midH, silent: true })

  root.add(scene.add.rectangle(48, top + 16, 544, midH - 56, C.woodDark).setOrigin(0, 0))
  root.add(scene.add.image(48, top + 16, nine(scene, 'wood_frame', 544, midH - 56)).setOrigin(0, 0))

  ensureBarkeepAnim(scene)
  root.add(scene.add.sprite(320, top + 118, 'tavern_barkeep', 'tavern_barkeep_idle_0').setOrigin(0.5, 1).setScale(2.5))
  root.add(scene.add.image(200, top + 112, nine(scene, 'wood_bar', 240, 18)).setOrigin(0, 0))
  root.add(scene.add.image(220, top + 96, 'ui_kit3', 'prop_candle').setOrigin(0, 0))
  root.add(scene.add.image(400, top + 96, 'ui_kit3', 'prop_candle').setOrigin(0, 0))

  const feltX = 200
  const feltY = top + 130
  const feltW = 240
  const feltH = 100
  root.add(scene.add.rectangle(feltX, feltY, feltW, feltH, 0x3a6b3a).setOrigin(0, 0))
  root.add(scene.add.rectangle(feltX + 2, feltY + 2, feltW - 4, feltH - 4, 0x4a8a4a).setOrigin(0, 0))

  const player = o.last?.player ?? [5, 2]
  drawDie(scene, root, feltX + 54, feltY + 28, player[0] ?? 5, C.red, C.cream)
  drawDie(scene, root, feltX + 100, feltY + 36, player[1] ?? 2, C.cream, C.outline)
  const house = o.last?.house ?? [3, 4]
  drawDie(scene, root, feltX + 150, feltY + 28, house[0] ?? 3, C.steel, C.outline)
  drawDie(scene, root, feltX + 196, feltY + 36, house[1] ?? 4, C.steelDark, C.cream)

  for (let i = 0; i < 3; i++) {
    root.add(scene.add.image(feltX - 36, feltY + 20 + i * 18, 'icons', 'icon_gold').setOrigin(0, 0).setAlpha(0.9))
    root.add(scene.add.image(feltX + feltW + 12, feltY + 24 + i * 18, 'icons', 'icon_gold').setOrigin(0, 0).setAlpha(0.9))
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
    icon: I.crit,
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

function drawDie(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
  value: number,
  face: number,
  pip: number,
): void {
  const size = 28
  root.add(scene.add.rectangle(x + 2, y + 2, size, size, C.outline, 0.45).setOrigin(0, 0))
  root.add(scene.add.rectangle(x, y, size, size, face).setOrigin(0, 0))
  for (const [px, py] of pipLayout(value)) {
    root.add(scene.add.rectangle(x + px, y + py, 3, 3, pip).setOrigin(0, 0))
  }
}

function pipLayout(value: number): Array<[number, number]> {
  const c = 12
  const L = 6
  const R = 18
  const T = 6
  const B = 18
  const M = 12
  const map: Record<number, Array<[number, number]>> = {
    1: [[c, c]],
    2: [
      [L, T],
      [R, B],
    ],
    3: [
      [L, T],
      [c, c],
      [R, B],
    ],
    4: [
      [L, T],
      [R, T],
      [L, B],
      [R, B],
    ],
    5: [
      [L, T],
      [R, T],
      [c, c],
      [L, B],
      [R, B],
    ],
    6: [
      [L, T],
      [R, T],
      [L, M],
      [R, M],
      [L, B],
      [R, B],
    ],
  }
  return map[Math.max(1, Math.min(6, value))] ?? map[1]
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
