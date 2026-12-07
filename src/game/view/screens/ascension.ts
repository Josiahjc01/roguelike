import {
  ASCENSION_MODS,
  ASCENSION_TIERS,
  activeAscensionTier,
  ascensionEssenceMult,
  ascensionRewardMult,
  sanitizeAscensionMods,
} from '../../../modules/ascension'
import { session } from '../../session'
import { Btn, C, divider, modal, playModalEnter, txt } from '../kit3'
import type { ScreenCtx } from './common'

/** Ascension Depth Ladder (Tiers I–III) + optional challenge toggles with projected payout. */
export function drawAscensionScreen(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return
  const active = new Set(sanitizeAscensionMods(save.data.ascensionMods))
  const list = [...active]
  const crownMult = ascensionRewardMult(list)
  const essenceMult = ascensionEssenceMult(list)
  const curTier = activeAscensionTier(list)

  const f = modal(scene, root, ui, {
    w: 500,
    h: 326,
    title: 'Ascension Ladder & Challenges',
    onClose: ctx.close,
  })
  root.add(
    txt(
      scene,
      f.left,
      f.top,
      `Projected Payout: x${crownMult} Crowns  ·  x${essenceMult} Legacy Essence`,
      'bold',
      C.rust,
    ).setMaxWidth(f.w - 24),
  )

  // Tier I-III Ladder selector
  const tierY = f.top + 18
  const tierButtons: Array<{ label: string; id: string | null; tier: number }> = [
    { label: 'Tier 0 (Off)', id: null, tier: 0 },
    ...ASCENSION_TIERS.map((t) => ({ label: `Tier ${t.tier}`, id: t.id, tier: t.tier ?? 0 })),
  ]
  const bw = 112
  tierButtons.forEach((tb, idx) => {
    const selected = curTier === tb.tier
    new Btn(scene, root, ui, f.left + idx * (bw + 6), tierY, bw, 22, {
      label: tb.label,
      variant: selected ? 'gold' : 'brown',
      onPress: () => {
        for (const t of ASCENSION_TIERS) active.delete(t.id)
        if (tb.id) active.add(tb.id)
        save.setAscensionMods([...active])
        ctx.redraw()
      },
    })
  })

  const activeTierDef = ASCENSION_TIERS.find((t) => t.tier === curTier)
  root.add(
    txt(
      scene,
      f.left,
      tierY + 26,
      activeTierDef ? `${activeTierDef.name}: ${activeTierDef.blurb}` : 'Standard run — select Tier I–III to stack elites, boss amp, and essence.',
      'body',
      C.woodMid,
    ).setMaxWidth(f.w - 24),
  )

  const divY = tierY + 52
  divider(scene, root, f.left, divY, f.w - 24)

  // Optional stackable challenge flags
  ASCENSION_MODS.forEach((mod, i) => {
    const on = active.has(mod.id)
    const y = divY + 8 + i * 38
    root.add(txt(scene, f.left, y, mod.name, 'bold', on ? C.rust : C.outline))
    root.add(txt(scene, f.left, y + 13, mod.blurb, 'body', C.woodMid).setMaxWidth(340))
    new Btn(scene, root, ui, f.right - 96, y + 4, 86, 20, {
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

  new Btn(scene, root, ui, f.x + f.w / 2 - 70, f.y + f.h - 28, 140, 22, {
    label: 'Done',
    variant: 'brown',
    onPress: ctx.close,
  })
  playModalEnter(scene, root)
}
