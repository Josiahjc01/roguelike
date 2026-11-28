import { ENEMIES } from '../../data/enemies'
import { session } from '../../session'
import { atlases } from '../assets'
import { badge, Btn, C, card, I, iconTile, modal, txt } from '../kit3'
import type { ScreenCtx } from './common'

/** Wave recap: icon rows that count up, gold earned, defeated enemies, Continue. */
export function drawRecap(ctx: ScreenCtx, onContinue: () => void): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const stat = sim.waveStats[sim.waveStats.length - 1]
  const f = modal(scene, root, ui, { y: 44, w: 420, h: 272, title: `Wave ${sim.wave} cleared`, dim: 0.3 })
  const accuracy = stat && stat.taps > 0 ? Math.round((stat.hits / stat.taps) * 100) : 100
  const wasted = stat ? stat.taps - stat.hits : 0
  const best = session.save?.data.bestWave ?? 0
  const isBest = sim.wave > best
  const rows: Array<[typeof I.sword, string, number, (n: number) => string]> = [
    [I.accuracy, 'Tap accuracy', accuracy, (n) => `${Math.round(n)}%`],
    [I.wasted, 'Wasted taps', wasted, (n) => `${Math.round(n)}`],
    [I.time, 'Wave time', stat?.durationS ?? 0, (n) => `${n.toFixed(1)}s`],
    [I.gold, 'Gold earned', stat ? stat.goldEarned.toNumber() : 0, (n) => fmtShort(n)],
    [I.heart, 'Gate damage', stat ? stat.castleDamageTaken.toNumber() : 0, (n) => fmtShort(n)],
    [I.trophy, isBest ? 'New best wave' : 'Best wave', Math.max(best, sim.wave), (n) => `${Math.round(n)}`],
  ]
  rows.forEach(([icon, label, value, fmt], i) => {
    const x = f.left + (i % 2) * 200
    const y = f.top + Math.floor(i / 2) * 32
    iconTile(scene, root, x, y, icon, i === 5 && isBest ? 'gold' : 'norm', 24)
    root.add(txt(scene, x + 30, y + 1, label.toUpperCase(), 'body', C.woodMid))
    const num = txt(scene, x + 30, y + 11, fmt(0), 'bold')
    root.add(num)
    const counter = { v: 0 }
    scene.tweens.add({
      targets: counter,
      v: value,
      duration: 520,
      delay: 120 + i * 90,
      ease: 'Quad.easeOut',
      onUpdate: () => {
        if (num.scene) num.setText(fmt(counter.v))
      },
    })
  })
  const ey = f.top + 3 * 32 + 4
  card(scene, root, f.left, ey, f.w - 24, 62)
  root.add(txt(scene, f.left + 6, ey + 4, 'DEFEATED', 'body', C.woodMid))
  const defeated = ENEMIES.filter((enemy) => (stat?.killsByType[enemy.id] ?? 0) > 0)
  defeated.slice(0, 7).forEach((enemy, index) => {
    const x = f.left + 24 + index * 54
    const art = atlases(scene).get(enemy.artKey)
    const sprite = scene.add.sprite(x, ey + 54, enemy.artKey, `${enemy.artKey}_idle_0`).setOrigin(0.5, 1)
    if ((art?.frameHeight ?? 0) > 40) sprite.setScale(0.6)
    if (scene.anims.exists(`${enemy.artKey}:idle`)) sprite.play(`${enemy.artKey}:idle`)
    root.add(sprite)
    badge(scene, root, x + 8, ey + 38, `x${stat?.killsByType[enemy.id] ?? 0}`)
  })
  if (defeated.length === 0) root.add(txt(scene, f.left + 6, ey + 26, 'Nothing defeated.', 'body'))
  if (sim.gems > 0 || sim.wave % 5 === 0) root.add(txt(scene, f.left, f.y + f.h - 26, `Gems ${sim.gems}`, 'bold', C.skyDeep))
  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 30, 180, 22, { label: 'To the shop', icon: I.gold, variant: 'gold', onPress: onContinue })
}

function fmtShort(n: number): string {
  const v = Math.round(n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(v)
}
