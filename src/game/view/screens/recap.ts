import { ENEMIES } from '../../data/enemies'
import { latestWaveClear } from '../../../modules/waveClear'
import { session } from '../../session'
import { atlases } from '../assets'
import { badge, Btn, C, card, I, iconTile, modal, txt } from '../kit3'
import type { ScreenCtx } from './common'

/** Wave recap: icon rows that count up, gold earned, defeated enemies, Continue. */
export function drawRecap(ctx: ScreenCtx, onContinue: () => void): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const summary = latestWaveClear(sim.waveStats)
  const f = modal(scene, root, ui, { y: 44, w: 420, h: 272, title: summary.title || `Wave ${sim.wave} cleared`, dim: 0.3 })
  const best = session.save?.data.bestWave ?? 0
  const isBest = sim.wave > best
  const tileIcon = {
    tapAccuracy: I.accuracy,
    wastedTaps: I.wasted,
    gateDamage: I.heart,
    goldEarned: I.gold,
  } as const
  // Still 03: 2×2 tiles only (Tap accuracy, Wasted taps, Gate damage, Gold earned).
  summary.tiles.forEach((tile, i) => {
    const x = f.left + (i % 2) * 200
    const y = f.top + Math.floor(i / 2) * 36
    iconTile(scene, root, x, y, tileIcon[tile.id], 'norm', 24)
    root.add(txt(scene, x + 30, y + 1, tile.label.toUpperCase(), 'body', C.woodMid))
    const num = txt(scene, x + 30, y + 13, tile.id === 'tapAccuracy' ? '0%' : '0', 'bold')
    root.add(num)
    const counter = { v: 0 }
    scene.tweens.add({
      targets: counter,
      v: tile.raw,
      duration: 520,
      delay: 120 + i * 90,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        if (!num.scene) return
        num.setText(tile.id === 'tapAccuracy' ? `${Math.round(counter.v)}%` : fmtShort(counter.v))
      },
    })
  })
  const ey = f.top + 2 * 36 + 8
  card(scene, root, f.left, ey, f.w - 24, 62)
  root.add(txt(scene, f.left + 6, ey + 4, summary.defeatedHeading, 'body', C.woodMid))
  const defeated = summary.defeated
    .map((row) => ({ enemy: ENEMIES.find((e) => e.id === row.id), countLabel: row.countLabel }))
    .filter((row): row is { enemy: (typeof ENEMIES)[number]; countLabel: string } => Boolean(row.enemy))
  defeated.slice(0, 7).forEach(({ enemy, countLabel }, index) => {
    const x = f.left + 24 + index * 54
    const art = atlases(scene).get(enemy.artKey)
    const sprite = scene.add.sprite(x, ey + 54, enemy.artKey, `${enemy.artKey}_idle_0`).setOrigin(0.5, 1)
    if ((art?.frameHeight ?? 0) > 40) sprite.setScale(0.6)
    if (scene.anims.exists(`${enemy.artKey}:idle`)) sprite.play(`${enemy.artKey}:idle`)
    root.add(sprite)
    badge(scene, root, x + 8, ey + 38, countLabel)
  })
  if (defeated.length === 0) root.add(txt(scene, f.left + 6, ey + 26, 'Nothing defeated.', 'body'))
  if (isBest) root.add(txt(scene, f.right - 8, f.top - 2, `Best ${Math.max(best, sim.wave)}`, 'body', C.goldDark).setOrigin(1, 0))
  if (sim.gems > 0 || sim.wave % 5 === 0) root.add(txt(scene, f.left, f.y + f.h - 26, `Gems ${sim.gems}`, 'bold', C.skyDeep))
  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 30, 180, 22, { label: summary.toTheShop, icon: I.gold, variant: 'gold', onPress: onContinue })
}

function fmtShort(n: number): string {
  const v = Math.round(n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(v)
}
