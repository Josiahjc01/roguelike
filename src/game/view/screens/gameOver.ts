import type { RunEndPayload } from '../../events/types'
import { session } from '../../session'
import { badge, Btn, C, I, modal, statCell, txt } from '../kit3'
import { fmtTime, type ScreenCtx } from './common'

/** Run summary: crowns earned (count-up), waves, best wave, kills, bosses, time. */
export function drawGameOver(ctx: ScreenCtx, result: RunEndPayload, prevBest: number, o: { onMenu: () => void; onRetry: () => void }): void {
  const { scene, root, ui } = ctx
  const f = modal(scene, root, ui, { y: 40, w: 400, h: 270, title: result.reason === 'death' ? 'The gate fell' : 'Retreat!', dim: 0.5 })
  root.add(txt(scene, f.x + f.w / 2, f.top, result.reason === 'death' ? 'Sir Nib salutes the rubble. Spend your crowns and go again.' : 'You legged it with the crowns.', 'body', C.woodMid).setOrigin(0.5, 0))
  // Crowns earned, big
  const cy = f.top + 18
  root.add(scene.add.image(f.x + f.w / 2 - 40, cy + 2, 'icons', 'icon_crown').setOrigin(0, 0).setScale(2))
  const crowns = txt(scene, f.x + f.w / 2 - 2, cy + 6, '+0', 'title', C.goldDark)
  root.add(crowns)
  const target = result.crowns.toNumber()
  const counter = { v: 0 }
  scene.tweens.add({
    targets: counter,
    v: target,
    duration: 900,
    delay: 200,
    ease: 'Quad.easeOut',
    onUpdate: () => {
      if (crowns.scene) crowns.setText(`+${Math.round(counter.v)}`)
    },
    onComplete: () => {
      if (crowns.scene) crowns.setText(`+${result.crowns.format()}`)
    },
  })
  const gy = cy + 44
  const best = Math.max(prevBest, result.cleared)
  const cells: Array<[typeof I.sword, string, string]> = [
    [I.flag, 'Waves cleared', String(result.cleared)],
    [I.trophy, 'Best wave', String(best)],
    [I.skull, 'Kills', String(result.kills)],
    [I.crit, 'Bosses', String(result.bosses)],
    [I.time, 'Battle time', fmtTime(result.combatSeconds)],
    [I.crown, 'Crowns banked', session.save?.data.crowns.format() ?? '0'],
  ]
  cells.forEach(([icon, label, value], i) => statCell(scene, root, f.left + 10 + (i % 2) * 190, gy + Math.floor(i / 2) * 32, icon, label, value))
  if (result.cleared > prevBest) badge(scene, root, f.left + 300, gy + 34, 'New best')
  new Btn(scene, root, ui, f.left, f.y + f.h - 32, 170, 22, { label: 'Main menu', icon: I.back, onPress: o.onMenu })
  new Btn(scene, root, ui, f.right - 170, f.y + f.h - 32, 170, 22, { label: 'Try again', icon: I.play, variant: 'gold', onPress: o.onRetry })
}
