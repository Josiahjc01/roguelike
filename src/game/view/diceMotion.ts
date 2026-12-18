import type Phaser from 'phaser'
import { audio } from '../audio/sfx'
import type { GameEventMap } from '../events/types'
import juice from '../data/juice.json'
import { floatCoinText, paintDieFace, prefersReducedMotion, tumbleDice, type DieTarget } from './motion'

/**
 * Bind cup-shake → dump → hop tumble to Logic `onDiceResult`.
 * Procedural SFX on shake/dump/hop/lock beats (no music).
 */
export function playDiceResultMotion(
  scene: Phaser.Scene,
  slots: {
    player: DieTarget[]
    house: DieTarget[]
    feedbackRoot?: Phaser.GameObjects.Container
    feedbackAt?: { x: number; y: number }
    onBusy?: (busy: boolean) => void
    onSettled?: () => void
  },
  result: Pick<GameEventMap['onDiceResult'], 'player' | 'house' | 'net' | 'outcome'>,
): void {
  slots.onBusy?.(true)
  const player = slots.player.filter((d) => d.scene)
  const house = slots.house.filter((d) => d.scene)
  const finish = () => {
    if (result.net && !result.net.eq(0) && slots.feedbackRoot) {
      const at = slots.feedbackAt ?? { x: 320, y: 200 }
      const amount = result.net.gt(0) ? `+${result.net.format()}` : result.net.format()
      floatCoinText(scene, slots.feedbackRoot, at.x, at.y, amount)
    }
    if (result.outcome === 'win' || (result.net && result.net.gt(0))) {
      audio.play('tavernWin')
      audio.play('coin', 1.05)
    } else if (result.outcome === 'lose' || (result.net && result.net.lt(0))) {
      audio.play('tavernLose')
    }
    slots.onBusy?.(false)
    slots.onSettled?.()
  }

  if (prefersReducedMotion()) {
    tumbleDice(scene, player, result.player)
    tumbleDice(scene, house, result.house)
    finish()
    return
  }

  const stagger = juice.dice?.staggerMs ?? 70
  let clackCount = 0
  const beatSfx = (beat: 'toss' | 'bounce' | 'settle', dieIndex: number) => {
    if (beat === 'bounce') {
      clackCount += 1
      audio.play('diceClack', 0.92 + (clackCount % 3) * 0.06)
    } else if (beat === 'settle') {
      audio.play('diceSettle', 0.95 + dieIndex * 0.03)
    }
  }

  audio.play('diceRoll')
  tumbleDice(
    scene,
    player,
    result.player,
    () => {
      scene.time.delayedCall(stagger, () => {
        audio.play('diceRoll', 0.9)
        tumbleDice(scene, house, result.house, finish, beatSfx)
      })
    },
    beatSfx,
  )
}

export function resetDiceFaces(dice: DieTarget[], face = 1): void {
  for (const die of dice) {
    if (!die.scene) continue
    const baseScale = (die.getData('dieScale') as number | undefined) ?? 1
    die.setAngle(0)
    die.setScale(baseScale)
    const settleY = die.getData('settleY') as number | undefined
    const homeX = die.getData('homeX') as number | undefined
    if (settleY !== undefined) die.y = settleY
    if (homeX !== undefined) die.x = homeX
    paintDieFace(die, face)
  }
}

/** Cup gather+shake + dump + hopCount hops + settle for one die group. */
export function diceTumbleDurationMs(): number {
  if (prefersReducedMotion()) return 0
  const gather = 90
  const shake = juice.dice?.shakeMs ?? 280
  const dump = juice.dice?.dumpMs ?? 220
  const hop = juice.dice?.hopMs ?? 160
  const hops = Math.max(1, Math.min(4, Math.floor(juice.dice?.hopCount ?? 3)))
  const settle = juice.dice?.settleMs ?? 140
  return gather + shake + dump + hop * hops + settle
}
