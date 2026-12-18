import { LEGACY_MIN_WAVE } from '../../../modules/legacyPrestige'
import type { RunEndPayload } from '../../events/types'
import { session } from '../../session'
import { badge, Btn, C, I, modal, statCell, txt } from '../kit3'
import { fmtTime, type ScreenCtx } from './common'

/** Run summary: crowns earned (count-up), waves, best wave, kills, bosses, time, plus Crown Tree / Legacy CTAs. */
export function drawGameOver(
  ctx: ScreenCtx,
  result: RunEndPayload,
  prevBest: number,
  o: { onMenu: () => void; onRetry: () => void; onCrownTree?: () => void; onLegacy?: () => void },
): void {
  const { scene, root, ui } = ctx
  const best = Math.max(prevBest, result.cleared)
  const legacyJustUnlocked = result.cleared >= LEGACY_MIN_WAVE && prevBest < LEGACY_MIN_WAVE
  const bankedCrowns = session.save?.data.crowns.toNumber() ?? 0
  const showCrownCta = Boolean(o.onCrownTree && bankedCrowns >= 1)

  const bd = result.damageBreakdown
  const bdTotal = bd ? bd.tap + bd.crit + bd.tower : 0
  const hasBreakdown = bdTotal > 0
  const crownTip = result.crowns.toNumber() > 0
  const h = (legacyJustUnlocked ? 292 : 272) + (hasBreakdown ? 26 : 0) + (crownTip ? 14 : 0)
  const f = modal(scene, root, ui, {
    y: legacyJustUnlocked || hasBreakdown || crownTip ? 18 : 40,
    w: 424,
    h,
    title: result.reason === 'death' ? 'The gate fell' : 'Retreat!',
    dim: 0.5,
  })
  root.add(
    txt(
      scene,
      f.x + f.w / 2,
      f.top + 2,
      result.reason === 'death'
        ? showCrownCta
          ? 'Sir Nib salutes the rubble. Spend your Crowns to come back stronger!'
          : 'Sir Nib salutes the rubble. Rally the keep and go again.'
        : 'You legged it with the crowns.',
      'body',
      C.woodMid,
    )
      .setOrigin(0.5, 0)
      .setMaxWidth(f.w - 36)
      .setCenterAlign(),
  )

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
  const cells: Array<[typeof I.sword, string, string]> = [
    [I.flag, 'Waves cleared', String(result.cleared)],
    [I.trophy, 'Best wave', String(best)],
    [I.skull, 'Kills', String(result.kills)],
    [I.crit, 'Bosses', String(result.bosses)],
    [I.time, 'Battle time', fmtTime(result.combatSeconds)],
    [I.crown, 'Total crowns', session.save?.data.crowns.format() ?? '0'],
  ]
  cells.forEach(([icon, label, value], i) => statCell(scene, root, f.left + 12 + (i % 2) * 198, gy + Math.floor(i / 2) * 32, icon, label, value))
  if (result.cleared > prevBest) badge(scene, root, f.left + 314, gy + 34, 'New best')

  if (legacyJustUnlocked) {
    const ly = gy + 98
    const banner = scene.add.rectangle(f.x + f.w / 2, ly + 9, f.w - 36, 18, 0x16293d, 0.92).setStrokeStyle(1, 0x8bd8ff, 0.95)
    root.add(banner)
    root.add(
      txt(scene, f.x + f.w / 2, ly + 9, 'LEGACY SANCTUM UNLOCKED! Visit Main Menu to Prestige.', 'bold', 0x9ce4ff).setOrigin(0.5, 0.5).setMaxWidth(f.w - 44),
    )
  }

  if (hasBreakdown && bd) {
    const barY = f.y + f.h - 56
    const barX = f.left + 12
    const barW = f.w - 48
    const tapPct = Math.round((bd.tap / bdTotal) * 100)
    const critPct = Math.round((bd.crit / bdTotal) * 100)
    const twrPct = Math.max(0, 100 - tapPct - critPct)
    root.add(
      txt(
        scene,
        barX,
        barY - 11,
        `Damage Split:  Taps ${tapPct}%   Crits ${critPct}%   Towers ${twrPct}%`,
        'body',
        C.woodMid,
      ),
    )
    root.add(scene.add.rectangle(barX, barY, barW, 8, 0x2a1a14, 1).setOrigin(0, 0))
    const wTap = Math.round(((barW - 2) * tapPct) / 100)
    const wCrit = Math.round(((barW - 2) * critPct) / 100)
    const wTwr = Math.max(0, barW - 2 - wTap - wCrit)
    if (wTap > 0) root.add(scene.add.rectangle(barX + 1, barY + 1, wTap, 6, 0xeab544, 1).setOrigin(0, 0))
    if (wCrit > 0) root.add(scene.add.rectangle(barX + 1 + wTap, barY + 1, wCrit, 6, 0xe05a47, 1).setOrigin(0, 0))
    if (wTwr > 0) root.add(scene.add.rectangle(barX + 1 + wTap + wCrit, barY + 1, wTwr, 6, 0x5aa8e6, 1).setOrigin(0, 0))
  }

  if (crownTip) {
    root.add(
      txt(
        scene,
        f.x + f.w / 2,
        f.y + f.h - 46,
        'Crowns bank between runs — spend them on the Crown Tree.',
        'body',
        C.woodMid,
      ).setOrigin(0.5, 0.5).setMaxWidth(f.w - 36),
    )
  }

  const by = f.y + f.h - 32
  if (showCrownCta && o.onCrownTree) {
    // Main menu stays primary so Phaser stale-data + gold CTA don't strand players on the tree.
    new Btn(scene, root, ui, f.left, by, 128, 22, {
      label: 'Main menu',
      icon: I.back,
      variant: 'gold',
      onPress: o.onMenu,
    })
    new Btn(scene, root, ui, f.left + 134, by, 136, 22, {
      label: `Spend crowns`,
      icon: I.crown,
      variant: 'brown',
      onPress: o.onCrownTree,
    })
    new Btn(scene, root, ui, f.right - 122, by, 122, 22, { label: 'Try again', icon: I.play, onPress: o.onRetry })
  } else {
    new Btn(scene, root, ui, f.left, by, 170, 22, { label: 'Main menu', icon: I.back, onPress: o.onMenu })
    new Btn(scene, root, ui, f.right - 170, by, 170, 22, { label: 'Try again', icon: I.play, variant: 'gold', onPress: o.onRetry })
  }
}
