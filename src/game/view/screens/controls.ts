import { Btn, C, divider, I, modal, playModalEnter, txt } from '../kit3'
import { gamepadConnected } from '../gamepad'
import type { ScreenCtx } from './common'

const ROWS: Array<[string, string]> = [
  ['Esc', 'Pause / close overlay'],
  ['Q', 'Royal War Horn (combat)'],
  ['F', '2× speed (after first run, or from wave 10)'],
  ['A', 'Auto-Next skips shop (same unlock as F)'],
  ['1 / 2 / 3 / 4', 'Shop tabs: Tap / Keep / Env / Info'],
  ['T', 'Open Tavern (between waves)'],
  ['L', 'Open Research Lab'],
  ['R', 'Open Relic Chamber'],
  ['Space / Enter', 'To the shop / Next wave'],
  ['Tap goblins', 'Deal tap damage'],
  ['Quick-buy slots', 'Buy pinned upgrades between waves'],
  ['Pin (*)', 'Pin / unpin a quick-buy favorite in the shop'],
]

const PAD_ROWS: Array<[string, string]> = [
  ['Left stick', 'Move on-screen cursor'],
  ['A / Cross', 'Click / tap at cursor'],
  ['RT', 'Hold for rapid tap'],
]

/** Pause/settings Controls sheet — teaches Warhorn QoL shortcuts without changing systems. */
export function drawControls(ctx: ScreenCtx, o: { onBack: () => void }): void {
  const { scene, root, ui } = ctx
  const pad = gamepadConnected()
  const h = pad ? 318 : 292
  const f = modal(scene, root, ui, { w: 420, h, title: 'Controls', onClose: o.onBack, dim: 0.55 })
  root.add(txt(scene, f.left, f.top - 2, 'Keyboard & combat shortcuts', 'body', C.woodMid))
  divider(scene, root, f.left, f.top + 12, f.w - 24)
  let y = f.top + 20
  for (const [key, desc] of ROWS) {
    root.add(txt(scene, f.left, y, key, 'bold', C.goldDark))
    root.add(txt(scene, f.left + 118, y, desc, 'body').setMaxWidth(f.w - 140))
    y += 16
  }
  if (pad) {
    y += 2
    root.add(txt(scene, f.left, y, 'Controller detected', 'bold', C.goldDark))
    y += 14
    for (const [key, desc] of PAD_ROWS) {
      root.add(txt(scene, f.left, y, key, 'bold', C.goldDark))
      root.add(txt(scene, f.left + 118, y, desc, 'body').setMaxWidth(f.w - 140))
      y += 14
    }
  }
  new Btn(scene, root, ui, f.x + f.w / 2 - 60, f.y + f.h - 30, 120, 22, {
    label: 'Back',
    icon: I.back,
    variant: 'brown',
    onPress: o.onBack,
  })
  playModalEnter(scene, root)
}
