import type Phaser from 'phaser'
import { CONTACT_X } from '../../data/layout'
import { enemyById } from '../../data/enemies'
import type { EnemyInst } from '../../sim/sim'

/** Big-safe ratio in [0, 1] without Infinity/NaN overflow past 1e308. */
export function safeBigRatio(cur: EnemyInst['hp'], max: EnemyInst['maxHp']): number {
  if (!max || !max.gt(0)) return 0
  const raw = cur.div(max).toNumber()
  if (!Number.isFinite(raw)) return 0
  return Math.max(0, Math.min(1, raw))
}

/** Render enemy HP bar, Dread Colossus cyan shield bar, siege-rage pips, and bomb-goblin fuse telegraph. */
export function drawEnemyBar(bars: Phaser.GameObjects.Graphics, enemy: EnemyInst, nowMs: number): void {
  const ratio = safeBigRatio(enemy.hp, enemy.maxHp)
  const width = enemy.boss ? 36 : 16
  const height = enemy.boss ? 40 : enemyById(enemy.defId).size === 'elite' ? 28 : 20
  const x = Math.round(enemy.x - width / 2)
  const y = Math.round(enemy.y - height - 5)

  bars.fillStyle(0x241820, 1)
  bars.fillRect(x - 1, y, width + 2, 3)
  bars.fillStyle(ratio > 0.35 ? 0x6fbf45 : 0xd4534c, 1)
  bars.fillRect(x, y + 1, Math.round(width * ratio), 1)

  if (enemy.shieldHp && enemy.maxShieldHp && enemy.shieldHp.gt(0)) {
    const sRatio = safeBigRatio(enemy.shieldHp, enemy.maxShieldHp)
    bars.fillStyle(0x162430, 1)
    bars.fillRect(x - 1, y - 3, width + 2, 3)
    bars.fillStyle(0x5be7ff, 1)
    bars.fillRect(x, y - 2, Math.round(width * sRatio), 1)
  }

  if (enemy.siegeStacks > 0) {
    bars.fillStyle(0xff4a4a, 1)
    for (let i = 0; i < enemy.siegeStacks; i++) {
      bars.fillRect(x + i * 3, y - 3, 2, 2)
    }
  }

  if (enemy.explodesOnContact && enemy.x < CONTACT_X + 165) {
    const pulse = Math.floor(nowMs / 120) % 2 === 0
    const wx = Math.round(enemy.x)
    const wy = y - 10
    bars.fillStyle(pulse ? 0xff4a3d : 0xffd35a, 1)
    bars.fillRect(wx - 1, wy, 2, 5)
    bars.fillRect(wx - 1, wy + 6, 2, 2)
    bars.fillStyle(pulse ? 0xfff0a0 : 0xff8a2b, 1)
    bars.fillRect(wx + 5, y + 6, 2, 2)
  }
}
