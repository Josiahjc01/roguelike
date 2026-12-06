import { Btn, C, divider, I, modal, playModalEnter, txt } from '../kit3'
import type { ScreenCtx } from './common'

const ROWS: Array<[string, string]> = [
  ['Esc', 'Pause / close overlay'],
  ['Q', 'Royal War Horn (combat)'],
  ['F', 'Toggle 2× speed (unlocks after first run)'],
  ['A', 'Auto-Next — skips shop; unlocks after first run'],
  ['1 / 2 / 3 / 4', 'Shop tabs: Tap / Keep / Env / Info'],
  ['T', 'Open Tavern (between waves)'],
  ['L', 'Open Research Lab'],
  ['R', 'Open Relic Chamber'],
  ['Space / Enter', 'To the shop / Next wave'],
  ['Tap goblins', 'Deal tap damage'],
  ['Quick-buy slots', 'Buy pinned upgrades between waves'],
  ['Pin (*)', 'Pin / unpin a quick-buy favorite in the shop'],
]

/** Pause/settings Controls sheet — teaches Warhorn QoL shortcuts without changing systems. */
export function drawControls(ctx: ScreenCtx, o: { onBack: () => void }): void {
  const { scene, root, ui } = ctx
  const f = modal(scene, root, ui, { w: 420, h: 292, title: 'Controls', onClose: o.onBack, dim: 0.55 })
  root.add(txt(scene, f.left, f.top - 2, 'Keyboard & combat shortcuts', 'body', C.woodMid))
  divider(scene, root, f.left, f.top + 12, f.w - 24)
  let y = f.top + 20
  for (const [key, desc] of ROWS) {
    root.add(txt(scene, f.left, y, key, 'bold', C.goldDark))
    root.add(txt(scene, f.left + 118, y, desc, 'body').setMaxWidth(f.w - 140))
    y += 16
  }
  new Btn(scene, root, ui, f.x + f.w / 2 - 60, f.y + f.h - 30, 120, 22, {
    label: 'Back',
    icon: I.back,
    variant: 'brown',
    onPress: o.onBack,
  })
  playModalEnter(scene, root)
}
