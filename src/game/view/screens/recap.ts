import { ENEMIES } from '../../data/enemies'
import { nextThreatScout } from '../../data/scout'
import { latestWaveClear, type WaveClearTileId } from '../../../modules/waveClear'
import { session } from '../../session'
import { atlases } from '../assets'
import { badge, Btn, C, card, I, iconTile, modal, playModalEnter, txt, type IconRef } from '../kit3'
import { countUpValue, playNpcIdle } from '../motion'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

const TILE_ICON: Record<WaveClearTileId, IconRef> = {
  tapAccuracy: I.target,
  wastedTaps: I.wasted,
  gateDamage: I.gateDamage,
  goldEarned: I.goldEarned,
}

/** Wave cleared modal: player stats left, defeated right — fills the mid-screen. */
export function drawRecap(ctx: ScreenCtx, onContinue: () => void): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const summary = latestWaveClear(sim.waveStats)
  const f = modal(scene, root, ui, { y: 28, w: 560, h: 308, title: summary.title || `Wave ${sim.wave} cleared`, dim: 0.35 })
  const best = session.save?.data.bestWave ?? 0
  const isBest = sim.wave > best

  // Left column: player / run stats
  const leftW = 248
  const rightX = f.left + leftW + 12
  const rightW = f.w - 24 - leftW - 12

  root.add(txt(scene, f.left, f.top, 'YOUR STATS', 'bold', C.woodMid))
  summary.tiles.forEach((tile, i) => {
    const y = f.top + 16 + i * 36
    const cardH = 32
    card(scene, root, f.left, y, leftW, cardH)
    iconTile(scene, root, f.left + 5, y + 4, TILE_ICON[tile.id], 'norm', 24)
    // Center label + value in the text column (right of the icon), vertically balanced in the card.
    const textCx = Math.round(f.left + 34 + (leftW - 39) / 2)
    root.add(txt(scene, textCx, y + 5, tile.label.toUpperCase(), 'body', C.woodMid).setOrigin(0.5, 0))
    const num = txt(scene, textCx, y + 16, tile.id === 'tapAccuracy' ? '0%' : '0', 'bold').setOrigin(0.5, 0)
    root.add(num)
    countUpValue(scene, 0, tile.raw, (v) => {
      if (!num.scene) return
      num.setText(tile.id === 'tapAccuracy' ? `${Math.round(v)}%` : fmtShort(v))
    }, { durationMs: 520, delayMs: 120 + i * 90 })
  })

  const sy = f.top + 164
  card(scene, root, f.left, sy, leftW, 54)
  const bd = sim.damageBySource
  const bdTotal = bd.tap + bd.crit + bd.tower
  const statusItems: Array<[IconRef, string]> = [
    [I.heart, `${sim.castleHp.format()}/${sim.stats.maxHp.format()}`],
    [I.gold, `${sim.gold.format()}g`],
    [I.skull, `${summary.kills}`],
    [I.gem, `${sim.gems}`],
  ]
  statusItems.forEach(([ic, label], idx) => {
    const cellW = 118
    const sx = f.left + 8 + (idx % 2) * cellW
    const sy0 = sy + 6 + Math.floor(idx / 2) * 22
    root.add(scene.add.image(sx, sy0, ic.key, ic.frame).setOrigin(0, 0))
    // Center value in the remaining cell width beside the icon.
    root.add(txt(scene, sx + 18 + (cellW - 26) / 2, sy0 + 8, label, 'bold', C.woodDark).setOrigin(0.5, 0.5))
  })
  if (bdTotal > 0) {
    const tapPct = Math.round((bd.tap / bdTotal) * 100)
    const critPct = Math.round((bd.crit / bdTotal) * 100)
    const twrPct = Math.max(0, 100 - tapPct - critPct)
    root.add(
      txt(scene, f.left + leftW / 2, sy + 58, `Split  Tap ${tapPct}% · Crit ${critPct}% · Tower ${twrPct}%`, 'body', C.woodMid)
        .setOrigin(0.5, 0)
        .setMaxWidth(leftW)
        .setCenterAlign(),
    )
  }

  // Right column: defeated enemies
  root.add(txt(scene, rightX, f.top, `${summary.defeatedHeading} (${summary.kills})`, 'bold', C.woodMid))
  const defeatedBoxY = f.top + 16
  const defeatedBoxH = 198
  card(scene, root, rightX, defeatedBoxY, rightW, defeatedBoxH)
  const defeated = summary.defeated
    .map((row) => ({ enemy: ENEMIES.find((e) => e.id === row.id), countLabel: row.countLabel }))
    .filter((row): row is { enemy: (typeof ENEMIES)[number]; countLabel: string } => Boolean(row.enemy))
  defeated.slice(0, 12).forEach(({ enemy, countLabel }, index) => {
    const col = index % 4
    const row = Math.floor(index / 4)
    const x = rightX + 28 + col * 58
    const y = f.top + 70 + row * 48
    const art = atlases(scene).get(enemy.artKey)
    const sprite = scene.add.sprite(x, y, enemy.artKey, `${enemy.artKey}_idle_0`).setOrigin(0.5, 1)
    if ((art?.frameHeight ?? 0) > 40) sprite.setScale(0.55)
    playNpcIdle(sprite, enemy.artKey)
    root.add(sprite)
    badge(scene, root, x + 6, y - 18, countLabel)
  })
  if (defeated.length === 0) {
    root.add(
      txt(scene, rightX + rightW / 2, defeatedBoxY + defeatedBoxH / 2, 'Nothing defeated.', 'body', C.woodMid).setOrigin(0.5, 0.5),
    )
  }

  if (isBest) {
    root.add(
      txt(scene, f.right - 8, f.top + 2, `NEW BEST · Wave ${Math.max(best, sim.wave)}`, 'bold', C.goldDark).setOrigin(1, 0),
    )
  }

  const scout = nextThreatScout(sim.wave)
  if (scout) {
    root.add(txt(scene, f.x + f.w / 2, f.y + f.h - 52, scout, 'body', C.woodMid).setOrigin(0.5, 0.5).setMaxWidth(f.w - 36))
  }

  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 32, 180, LAYOUT.btn.primaryH, {
    label: summary.toTheShop,
    icon: I.gold,
    variant: 'gold',
    onPress: onContinue,
  })
  playModalEnter(scene, root)
}

function fmtShort(n: number): string {
  const v = Math.round(n)
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`
  return String(v)
}
