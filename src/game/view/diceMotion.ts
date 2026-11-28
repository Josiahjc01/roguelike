import type Phaser from 'phaser'
import type { GameEventMap } from '../events/types'
import juice from '../data/juice.json'
import { floatCoinText, paintDieFace, prefersReducedMotion, tumbleDice, type DieTarget } from './motion'

/**
 * Bind tumble/settle to Logic `onDiceResult` face arrays.
 * Code dice shell passes player/house die Containers from `drawDice`.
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
  result: Pick<GameEventMap['onDiceResult'], 'player' | 'house' | 'net'>,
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
    slots.onBusy?.(false)
    slots.onSettled?.()
  }

  if (prefersReducedMotion()) {
    tumbleDice(scene, player, result.player)
    tumbleDice(scene, house, result.house)
    finish()
    return
  }

  const stagger = juice.dice?.staggerMs ?? 80
  tumbleDice(scene, player, result.player, () => {
    scene.time.delayedCall(stagger, () => {
      tumbleDice(scene, house, result.house, finish)
    })
  })
}

export function resetDiceFaces(dice: DieTarget[], face = 1): void {
  for (const die of dice) {
    if (!die.scene) continue
    const baseScale = (die.getData('dieScale') as number | undefined) ?? 1
    die.setAngle(0)
    die.setScale(baseScale)
    const settleY = die.getData('settleY') as number | undefined
    if (settleY !== undefined) die.y = settleY
    paintDieFace(die, face)
  }
}

export function diceTumbleDurationMs(): number {
  return prefersReducedMotion() ? 0 : (juice.dice?.tumbleMs ?? 420)
}
