import { ACHIEVEMENTS } from '../../../modules/achievements'
import { RELICS } from '../../data/relics'
import { session } from '../../session'
import { derive } from '../../sim/derive'
import { Btn, C, card, divider, I, modal, playModalEnter, statCell, txt } from '../kit3'
import { fmtTime, type ScreenCtx } from './common'

/** Stats modal: recessed stat cards with framed icons, lifetime summary plaque, and Close button. */
export function drawStats(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  const save = session.save?.data
  if (!save) return
  const stats = sim?.stats ?? derive(save.ranks, {}, {}, [], undefined)
  const f = modal(scene, root, ui, { w: 460, h: 292, title: 'Stats', onClose: ctx.close })
  const crit = `${Math.round(stats.critChance * 1000) / 10}%`
  const left: Array<[typeof I.sword, string, string]> = [
    [I.sword, 'Tap Damage', stats.tapDamage.format()],
    [I.crit, 'Crit Chance', `${crit}  x${Math.round(stats.critMult * 100) / 100}`],
    [I.autotap, 'Auto-Tap /sec', `${Math.round(stats.autoTapRate * 100) / 100}`],
    [I.gold, 'Gold Multiplier', `x${Math.round(stats.goldMult * 100) / 100}`],
  ]
  const right: Array<[typeof I.sword, string, string]> = [
    [I.heart, 'Castle HP', sim ? `${sim.castleHp.format()}/${stats.maxHp.format()}` : stats.maxHp.format()],
    [I.flag, 'Highest Wave', String(Math.max(save.bestWave, sim?.highestCleared ?? 0))],
    [I.skull, 'Total Kills', String(save.kills + (sim?.kills ?? 0))],
    [I.crown, 'Crowns', save.crowns.format()],
  ]
  const cardW = 212
  const cardH = 32
  const colX = [f.left, f.left + cardW + 12]
  left.forEach(([icon, label, value], i) => {
    const y = f.top + i * 36
    card(scene, root, colX[0], y, cardW, cardH)
    statCell(scene, root, colX[0] + 5, y + 4, icon, label, value)
  })
  right.forEach(([icon, label, value], i) => {
    const y = f.top + i * 36
    card(scene, root, colX[1], y, cardW, cardH)
    statCell(scene, root, colX[1] + 5, y + 4, icon, label, value)
  })
  const fy = f.top + 4 * 36 + 4
  divider(scene, root, f.left, fy, f.w - 24)
  card(scene, root, f.left, fy + 6, f.w - 24, sim ? 40 : 34)
  const lifeTop = [
    `Runs ${save.runs}`,
    `Bosses ${save.bossKills}`,
    `Relics ${save.discoveredRelics.length}/${RELICS.length}`,
  ]
  const lifeBot = [
    `Feats ${save.achievements.length}/${ACHIEVEMENTS.length}`,
    `Streak ${save.playStreakDays}d`,
    `Played ${fmtTime(save.playSeconds)}`,
  ]
  root.add(txt(scene, f.x + f.w / 2, fy + 10, lifeTop.join(' · '), 'bold', C.woodDark).setOrigin(0.5, 0))
  root.add(txt(scene, f.x + f.w / 2, fy + 22, lifeBot.join(' · '), 'bold', C.woodDark).setOrigin(0.5, 0))
  if (sim) {
    root.add(
      txt(
        scene,
        f.x + f.w / 2,
        fy + 34,
        `Run: Wave ${sim.wave} · ${sim.kills} kills · ${sim.goldEarnedThisRun.format()} gold`,
        'body',
        C.woodMid,
      ).setOrigin(0.5, 0),
    )
  }
  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 30, 180, 22, { label: 'Close', variant: 'brown', onPress: ctx.close })
  playModalEnter(scene, root)
}
