import { ENEMIES } from './enemies'
import { waveBossId } from '../../modules/waveScaling'

/** One-line intermission scout for the next wave's notable threat. */
export function nextThreatScout(clearedWave: number): string | null {
  const next = clearedWave + 1
  if (next <= 1) return null

  const bossId = waveBossId(next)
  if (bossId) {
    const boss = ENEMIES.find((e) => e.id === bossId)
    if (bossId === 'goblin_king') return `Wave ${next}: Goblin King rallies the horde — bring burst DPS.`
    if (bossId === 'mossy_siege_troll') return `Wave ${next}: Siege Troll slam — watch the gate.`
    if (bossId === 'wraith_queen') return `Wave ${next}: Wraith Queen silences the War Horn — time Q carefully.`
    if (boss) return `Wave ${next}: Boss — ${boss.name}.`
  }

  const unlocks = ENEMIES.filter((e) => !e.boss && e.unlockWave === next && e.weight > 0)
  if (unlocks.length) {
    const e = unlocks[0]!
    if (e.id === 'mole_burrower') return `Wave ${next}: Mole Burrowers dig under moats.`
    if (e.id === 'iron_warden') return `Wave ${next}: Iron Wardens — armored fliers over the moat.`
    if (e.id === 'bat_swarm') return `Wave ${next}: Bat Swarms fly over briars and moats.`
    if (e.id === 'mushroom_shaman') return `Wave ${next}: Shamans heal packs — snipe them first.`
    if (e.id === 'bomb_goblin') return `Wave ${next}: Bomb Goblins explode on the gate.`
    return `Wave ${next}: ${e.name} joins the raid.`
  }

  if (next === 11) return `Wave ${next}: Twilight woods — bats begin to appear.`
  if (next === 16) return `Wave ${next}: Swamp plate — murky ground between twilight and night.`
  if (next === 21) return `Wave ${next}: Night Keep — denser fog and harder packs.`

  return null
}
