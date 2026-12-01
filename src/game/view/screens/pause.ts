import { Btn, C, divider, I, modal, playModalEnter, txt } from '../kit3'
import type { ScreenCtx } from './common'

export function drawPause(
  ctx: ScreenCtx,
  o: { onResume: () => void; onSettings: () => void; onStats: () => void; onRetreat: () => void; onQuit: () => void },
): void {
  const { scene, root, ui, sim } = ctx
  const f = modal(scene, root, ui, { w: 264, h: 248, title: 'Paused', onClose: o.onResume, dim: 0.55 })
  root.add(txt(scene, f.left, f.top - 2, sim ? `Wave ${sim.wave}  ·  Esc to resume` : 'Esc to resume', 'body', C.woodMid))
  divider(scene, root, f.left, f.top + 12, f.w - 24)
  const bw = f.w - 24
  let y = f.top + 22
  const add = (label: string, icon: typeof I.play, variant: 'gold' | 'brown' | 'red', fn: () => void) => {
    new Btn(scene, root, ui, f.left, y, bw, 25, { label, icon, variant, onPress: fn })
    y += 31
  }
  add('Resume', I.play, 'gold', o.onResume)
  add('Settings', I.gear, 'brown', o.onSettings)
  add('Stats', I.chart, 'brown', o.onStats)
  add('Retreat (end run)', I.flag, 'red', o.onRetreat)
  add('Save and quit', I.door, 'brown', o.onQuit)
  playModalEnter(scene, root)
}
