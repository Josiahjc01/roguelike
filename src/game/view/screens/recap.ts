import { ENEMIES } from '../../data/enemies'
import { latestWaveClear } from '../../../modules/waveClear'
import { atlases } from '../assets'
import { badge, Btn, C, card, I, iconTile, modal, playModalEnter, txt } from '../kit3'
import { countUpValue, playNpcIdle } from '../motion'
import type { ScreenCtx } from './common'

/** Wave cleared modal (Gemini still 03): 2×2 stats via Logic waveClear + COPY labels. */
export function drawRecap(ctx: ScreenCtx, onContinue: () => void): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const summary = latestWaveClear(sim.waveStats)
  const f = modal(scene, root, ui, { y: 44, w: 420, h: 272, title: summary.title || `Wave ${sim.wave} cleared`, dim: 0.3 })
  const L = summary.labels
  const rows: Array<[typeof I.sword, string, number, (n: number) => string]> = [
    [I.target, L.tapAccuracy, summary.accuracyPct, (n) => `${Math.round(n)}%`],
    [I.wasted, L.wastedTaps, summary.wastedTaps, (n) => `${Math.round(n)}`],
    [I.gateDamage, L.gateDamage, summary.gateDamage.toNumber(), (n) => fmtShort(n)],
    [I.goldEarned, L.goldEarned, summary.goldEarned.toNumber(), (n) => fmtShort(n)],
  ]
  rows.forEach(([icon, label, value, fmt], i) => {
    const x = f.left + (i % 2) * 200
    const y = f.top + Math.floor(i / 2) * 40
    iconTile(scene, root, x, y, icon, 'norm', 24)
    root.add(txt(scene, x + 30, y + 1, label.toUpperCase(), 'body', C.woodMid))
    const num = txt(scene, x + 30, y + 14, fmt(0), 'bold')
    root.add(num)
    countUpValue(scene, 0, value, (v) => {
      if (num.scene) num.setText(fmt(v))
    }, { durationMs: 520, delayMs: 120 + i * 90 })
  })
  const ey = f.top + 96
  card(scene, root, f.left, ey, f.w - 24, 72)
  root.add(txt(scene, f.left + 6, ey + 4, L.defeated, 'body', C.woodMid))
  const defeated = summary.defeated
    .map((row) => ({ enemy: ENEMIES.find((e) => e.id === row.id), count: row.count }))
    .filter((row): row is { enemy: (typeof ENEMIES)[number]; count: number } => Boolean(row.enemy))
  defeated.slice(0, 7).forEach(({ enemy, count }, index) => {
    const x = f.left + 28 + index * 54
    const art = atlases(scene).get(enemy.artKey)
    const sprite = scene.add.sprite(x, ey + 62, enemy.artKey, `${enemy.artKey}_idle_0`).setOrigin(0.5, 1)
    if ((art?.frameHeight ?? 0) > 40) sprite.setScale(0.6)
    playNpcIdle(sprite, enemy.artKey)
    root.add(sprite)
    badge(scene, root, x + 8, ey + 42, `x${count}`)
  })
  if (defeated.length === 0) root.add(txt(scene, f.left + 6, ey + 28, 'Nothing defeated.', 'body'))
  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 30, 180, 22, {
    label: L.toTheShop,
    icon: I.gold,
    variant: 'gold',
    onPress: onContinue,
  })
  // Still 03 energy: taller parchment pop into place.
  playModalEnter(scene, root, { durationMs: 160, fromY: 18, fromScale: 0.9 })
}

function fmtShort(n: number): string {
  const v = Math.round(n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(v)
}
