import { ASCENSION_MODS, ascensionRewardMult, sanitizeAscensionMods } from '../../../modules/ascension'
import { session } from '../../session'
import { Btn, C, modal, playModalEnter, txt } from '../kit3'
import type { ScreenCtx } from './common'

/** Ascension / challenge modifier picker (persists on save for the next run). */
export function drawAscensionScreen(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return
  const active = new Set(sanitizeAscensionMods(save.data.ascensionMods))
  const mult = ascensionRewardMult([...active])
  const f = modal(scene, root, ui, {
    w: 460,
    h: 280,
    title: 'Ascension Challenges',
    onClose: ctx.close,
  })
  root.add(
    txt(
      scene,
      f.left,
      f.top,
      `Optional run flags for skilled Legacy reclimbs. Reward mult x${mult} on crowns.`,
      'body',
      C.woodMid,
    ).setMaxWidth(f.w - 24),
  )
  ASCENSION_MODS.forEach((mod, i) => {
    const on = active.has(mod.id)
    const y = f.top + 28 + i * 42
    root.add(txt(scene, f.left, y, mod.name, 'bold', on ? C.rust : C.outline))
    root.add(txt(scene, f.left, y + 14, mod.blurb, 'body', C.woodMid).setMaxWidth(300))
    new Btn(scene, root, ui, f.right - 100, y + 4, 90, 22, {
      label: on ? 'ON' : 'Off',
      variant: on ? 'gold' : 'brown',
      onPress: () => {
        if (on) active.delete(mod.id)
        else active.add(mod.id)
        save.setAscensionMods([...active])
        ctx.redraw()
      },
    })
  })
  new Btn(scene, root, ui, f.x + f.w / 2 - 70, f.y + f.h - 30, 140, 22, {
    label: 'Done',
    variant: 'brown',
    onPress: ctx.close,
  })
  playModalEnter(scene, root)
}
