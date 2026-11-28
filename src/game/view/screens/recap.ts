import { ENEMIES } from '../../data/enemies'
import { latestWaveClear, type WaveClearTileId } from '../../../modules/waveClear'
import { session } from '../../session'
import { atlases } from '../assets'
import { badge, Btn, C, card, I, iconTile, modal, txt, type IconRef } from '../kit3'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

const TILE_ICON: Record<WaveClearTileId, IconRef> = {
  tapAccuracy: I.target,
  wastedTaps: I.wasted,
  gateDamage: I.gateDamage,
  goldEarned: I.goldEarned,
}

/** Wave cleared modal (still 03): Logic `summary.tiles` 2×2 + defeated + To the shop. */
export function drawRecap(ctx: ScreenCtx, onContinue: () => void): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const summary = latestWaveClear(sim.waveStats)
  const f = modal(scene, root, ui, { y: 44, w: 420, h: 272, title: summary.title || `Wave ${sim.wave} cleared`, dim: 0.3 })
  const best = session.save?.data.bestWave ?? 0
  const isBest = sim.wave > best

  summary.tiles.forEach((tile, i) => {
    const x = f.left + (i % 2) * 200
    const y = f.top + Math.floor(i / 2) * 40
    iconTile(scene, root, x, y, TILE_ICON[tile.id], 'norm', 24)
    root.add(txt(scene, x + 30, y + 1, tile.label.toUpperCase(), 'body', C.woodMid))
    const num = txt(scene, x + 30, y + 14, tile.id === 'tapAccuracy' ? '0%' : '0', 'bold')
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

  const ey = f.top + 96
  card(scene, root, f.left, ey, f.w - 24, 72)
  root.add(txt(scene, f.left + 6, ey + 4, summary.defeatedHeading, 'body', C.woodMid))
  const defeated = summary.defeated
    .map((row) => ({ enemy: ENEMIES.find((e) => e.id === row.id), countLabel: row.countLabel }))
    .filter((row): row is { enemy: (typeof ENEMIES)[number]; countLabel: string } => Boolean(row.enemy))
  defeated.slice(0, 7).forEach(({ enemy, countLabel }, index) => {
    const x = f.left + 28 + index * 54
    const art = atlases(scene).get(enemy.artKey)
    const sprite = scene.add.sprite(x, ey + 62, enemy.artKey, `${enemy.artKey}_idle_0`).setOrigin(0.5, 1)
    if ((art?.frameHeight ?? 0) > 40) sprite.setScale(0.6)
    if (scene.anims.exists(`${enemy.artKey}:idle`)) sprite.play(`${enemy.artKey}:idle`)
    root.add(sprite)
    badge(scene, root, x + 8, ey + 42, countLabel)
  })
  if (defeated.length === 0) root.add(txt(scene, f.left + 6, ey + 28, 'Nothing defeated.', 'body'))
  if (isBest) root.add(txt(scene, f.right - 8, f.top - 2, `Best ${Math.max(best, sim.wave)}`, 'body', C.goldDark).setOrigin(1, 0))

  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 34, 180, LAYOUT.btn.primaryH, {
    label: summary.toTheShop,
    icon: I.gold,
    variant: 'gold',
    onPress: onContinue,
  })
}

function fmtShort(n: number): string {
  const v = Math.round(n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(v)
}
