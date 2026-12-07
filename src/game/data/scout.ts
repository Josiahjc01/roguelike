import { ENEMIES } from './enemies'
import { waveBossId } from '../../modules/waveScaling'
import { scriptedEventForWave } from './waves'

/** One-line intermission scout for the next wave's notable threat. */
export function nextThreatScout(clearedWave: number): string | null {
  const next = clearedWave + 1
  if (next <= 1) return null

  const bossId = waveBossId(next)
  if (bossId) {
    const boss = ENEMIES.find((e) => e.id === bossId)
    const lateNote = next > 60 ? ' [Post-60 Enrage & faster specials!]' : ''
    if (bossId === 'goblin_king') return `Wave ${next}: Goblin King rallies the horde — bring burst DPS.${lateNote}`
    if (bossId === 'mossy_siege_troll') return `Wave ${next}: Siege Troll slam — watch the gate.${lateNote}`
    if (bossId === 'wraith_queen') return `Wave ${next}: Wraith Queen silences the War Horn — time Q carefully.${lateNote}`
    if (bossId === 'dread_colossus')
      return `Wave ${next}: Dread Colossus — break its arcane shield, then brace for escorts & slam!${lateNote}`
    if (boss) return `Wave ${next}: Boss — ${boss.name}.${lateNote}`
  }

  const unlocks = ENEMIES.filter((e) => !e.boss && e.unlockWave === next && e.weight > 0)
  if (unlocks.length) {
    const e = unlocks[0]!
    if (e.id === 'mole_burrower') return `Wave ${next}: Mole Burrowers dig under moats.`
    if (e.id === 'iron_warden') return `Wave ${next}: Iron Wardens — armored fliers over the moat.`
    if (e.id === 'blight_nest') return `Wave ${next}: Blight Nests spawn mid-wave adds — burn them down fast!`
    if (e.id === 'bat_swarm') return `Wave ${next}: Bat Swarms fly over briars and moats.`
    if (e.id === 'mushroom_shaman') return `Wave ${next}: Shamans heal packs — snipe them first.`
    if (e.id === 'bomb_goblin') return `Wave ${next}: Bomb Goblins explode on the gate.`
    return `Wave ${next}: ${e.name} joins the raid.`
  }

  if (next === 11) return `Wave ${next}: Twilight woods — bats begin to appear.`
  if (next === 16) return `Wave ${next}: Swamp plate — murky ground between twilight and night.`
  if (next === 21) return `Wave ${next}: Night Keep — denser fog and harder packs.`
  if (next === 26) return `Wave ${next}: Aegis Wardens join — regenerating elites need burst or pierce.`
  if (next === 32) return `Wave ${next}: Frenzy Raiders join — they enrage below 50% HP!`
  const ev = scriptedEventForWave(next)
  if (ev) return `Wave ${next}: ${ev.scout}`

  return null
}
