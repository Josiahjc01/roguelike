import { ACHIEVEMENTS, featProgress } from '../../../modules/achievements'
import { session } from '../../session'
import { bar, Btn, C, hline, iconTile, modal, scrollList, txt, type IconRef } from '../kit3'
import type { ScreenCtx } from './common'

function ref(spec: string): IconRef {
  const [key, frame] = spec.split(':')
  return { key, frame }
}

/** Feats list: framed icon (gold when earned), name, blurb, progress bar or DONE check. */
export function drawFeats(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const owned = new Set(session.save?.data.achievements ?? [])
  const f = modal(scene, root, ui, { w: 460, h: 280, title: 'Feats', onClose: ctx.close })
  root.add(txt(scene, f.right - 20, f.y + 14, `${owned.size}/${ACHIEVEMENTS.length}`, 'bold').setOrigin(1, 0))
  const rowH = 30
  scrollList(scene, root, ui, {
    id: 'feats',
    x: f.left,
    y: f.top,
    w: f.w - 36,
    h: rowH * 7,
    rowH,
    count: ACHIEVEMENTS.length,
    render: (i, y, c) => {
      const def = ACHIEVEMENTS[i]
      const done = owned.has(def.id)
      iconTile(scene, c, f.left, y + 3, ref(def.icon), done ? 'gold' : 'lock', 24, done ? undefined : 0x8a7a66)
      c.add(txt(scene, f.left + 30, y + 3, def.name, 'bold', done ? C.woodDark : C.steelDark))
      c.add(txt(scene, f.left + 30, y + 17, def.blurb, 'body', C.woodMid))
      const p = featProgress(def)
      const rx = f.left + f.w - 36 - 110
      if (done) {
        c.add(scene.add.image(rx + 96, y + 9, 'ui_kit2', 'checkbox_on').setOrigin(0, 0))
        c.add(txt(scene, rx + 90, y + 9, 'Done', 'bold', C.grass).setOrigin(1, 0))
      } else if (p) {
        bar(scene, c, rx - 6, y + 10, 70, 8, p.value / p.goal, 'gold')
        c.add(txt(scene, rx + 110, y + 9, `${p.value}/${p.goal}`, 'body', C.woodMid).setOrigin(1, 0))
      } else {
        c.add(txt(scene, rx + 110, y + 9, 'Locked', 'body', C.steelDark).setOrigin(1, 0))
      }
      hline(scene, c, f.left, y + rowH - 1, f.w - 36)
    },
  })
  new Btn(scene, root, ui, f.x + f.w / 2 - 80, f.y + f.h - 30, 160, 22, { label: 'Close', onPress: ctx.close })
}
