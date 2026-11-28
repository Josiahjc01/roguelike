import { ACHIEVEMENTS } from '../../../modules/achievements'
import { RELICS } from '../../data/relics'
import { session } from '../../session'
import { derive } from '../../sim/derive'
import { Btn, C, divider, I, modal, statCell, txt } from '../kit3'
import { fmtTime, type ScreenCtx } from './common'

/** Stats modal: two columns of framed icon + CAPS label + value, lifetime footer, wide CLOSE. */
export function drawStats(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  const save = session.save?.data
  if (!save) return
  const stats = sim?.stats ?? derive(save.ranks, {}, {}, [], undefined)
  const f = modal(scene, root, ui, { w: 420, h: 262, title: 'Stats', onClose: ctx.close })
  const crit = `${Math.round(stats.critChance * 1000) / 10}%`
  const left: Array<[typeof I.sword, string, string]> = [
    [I.sword, 'Tap Damage', stats.tapDamage.format()],
    [I.crit, 'Crit Chance', `${crit} x${Math.round(stats.critMult * 100) / 100}`],
    [I.autotap, 'Auto-Tap /sec', `${Math.round(stats.autoTapRate * 100) / 100}`],
    [I.gold, 'Gold Multiplier', `x${Math.round(stats.goldMult * 100) / 100}`],
  ]
  const right: Array<[typeof I.sword, string, string]> = [
    [I.heart, 'Castle HP', sim ? `${sim.castleHp.format()}/${stats.maxHp.format()}` : stats.maxHp.format()],
    [I.flag, 'Highest Wave', String(Math.max(save.bestWave, sim?.highestCleared ?? 0))],
    [I.skull, 'Total Kills', String(save.kills + (sim?.kills ?? 0))],
    [I.crown, 'Crowns', save.crowns.format()],
  ]
  const colX = [f.left + 4, f.left + 206]
  left.forEach(([icon, label, value], i) => statCell(scene, root, colX[0], f.top + i * 34, icon, label, value))
  right.forEach(([icon, label, value], i) => statCell(scene, root, colX[1], f.top + i * 34, icon, label, value))
  const fy = f.top + 4 * 34 + 2
  divider(scene, root, f.left, fy, f.w - 24)
  const life = [
    `Runs ${save.runs}`,
    `Bosses ${save.bossKills}`,
    `Relics ${save.discoveredRelics.length}/${RELICS.length}`,
    `Feats ${save.achievements.length}/${ACHIEVEMENTS.length}`,
    `Played ${fmtTime(save.playSeconds)}`,
  ]
  root.add(txt(scene, f.x + f.w / 2, fy + 6, life.join('   '), 'body', C.woodMid).setOrigin(0.5, 0))
  if (sim) root.add(txt(scene, f.x + f.w / 2, fy + 18, `This run: wave ${sim.wave}, ${sim.kills} kills, ${sim.goldEarnedThisRun.format()} gold`, 'body', C.woodMid).setOrigin(0.5, 0))
  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 30, 180, 22, { label: 'Close', onPress: ctx.close })
}
