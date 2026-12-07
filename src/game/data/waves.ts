import economyJson from './json/economy.json'
import { ENEMIES } from './enemies'
import { totalWaveEnemyCount, waveBossId, waveEliteCount, waveSpawnWindowSec } from '../../modules/waveScaling'
import { courtActForWave, factionInvasionForWave } from '../../modules/courtActs'

export type SpawnOrder = { id: string; delay: number }

export function spawnList(
  wave: number,
  rng?: () => number,
  mods?: { enemyCountMult?: number; shamanWeightMult?: number; batWeightMult?: number; moleWeightMult?: number; wardenWeightMult?: number },
): SpawnOrder[] {
  const totalCount = totalWaveEnemyCount(wave, mods?.enemyCountMult ?? 1)
  const bossId = waveBossId(wave)
  const eliteId = economyJson.waves.elite_count.type
  const elites = waveEliteCount(wave)

  const trashTarget = bossId
    ? Math.max(1, Math.round(totalCount * economyJson.waves.boss_wave_trash_fraction))
    : totalCount

  const unlocked = ENEMIES.filter((e) => !e.boss && !e.elite && e.weight > 0 && e.unlockWave <= wave)
  const invasionFaction = factionInvasionForWave(wave)
  const weighted = unlocked.map((e) => {
    let w = e.weight
    if (e.id === 'mushroom_shaman') w *= mods?.shamanWeightMult ?? 1
    if (e.id === 'bat_swarm') w *= mods?.batWeightMult ?? 1
    if (e.id === 'mole_burrower') w *= mods?.moleWeightMult ?? 1
    if (e.id === 'iron_warden') w *= mods?.wardenWeightMult ?? 1
    if (invasionFaction) {
      w *= e.faction === invasionFaction ? 4.5 : 0.4
    }
    return { id: e.id, weight: Math.max(0.1, w) }
  })

  const totalW = weighted.reduce((s, e) => s + e.weight, 0)
  // Largest-remainder rounding for shuffle-bag counts
  const exact = weighted.map((e) => ({ id: e.id, raw: (e.weight / totalW) * trashTarget }))
  const bag: string[] = []
  const remainders = exact.map((e) => {
    const count = Math.floor(e.raw)
    for (let i = 0; i < count; i++) bag.push(e.id)
    return { id: e.id, rem: e.raw - count }
  })
  remainders.sort((a, b) => b.rem - a.rem)
  let idx = 0
  while (bag.length < trashTarget && remainders.length > 0) {
    bag.push(remainders[idx % remainders.length].id)
    idx++
  }

  // Add elites (rotate across unlocked elite roles: Ogre Brute, Aegis Warden, Frenzy Raider)
  const unlockedElites = ENEMIES.filter((e) => e.elite && !e.midboss && e.unlockWave <= wave).map((e) => e.id)
  const elitePool = unlockedElites.length > 0 ? unlockedElites : [eliteId]
  for (let i = 0; i < elites; i++) {
    const pick = elitePool[(wave + i) % elitePool.length] ?? eliteId
    bag.push(pick)
  }

  // Deterministic Fisher-Yates shuffle when rng is provided
  if (rng) {
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const tmp = bag[i]
      bag[i] = bag[j]
      bag[j] = tmp
    }
  }

  // Clockwork Bailiff non-rotation midboss every ~15 waves past W45 (W45, W58, W75, W88...)
  if (!bossId && wave >= 45 && ((wave - 45) % 15 === 0 || (wave - 58) % 30 === 0)) {
    bag.push('clockwork_bailiff')
  }
  const act = courtActForWave(wave)
  if (!bossId && act && act.midbossWave === wave && !bag.includes('clockwork_bailiff')) {
    bag.push('clockwork_bailiff')
  }
  if (bossId) {
    bag.push(bossId)
    // #34 Duo Bosses past W80: add a Court escort boss on W80, W90, W100...
    if (wave >= 80) {
      const rot = economyJson.waves.boss_rotation as string[]
      const primaryIdx = rot.indexOf(bossId)
      const escortBoss = rot[(primaryIdx + 1) % rot.length]
      if (escortBoss && escortBoss !== bossId) bag.push(escortBoss)
    }
  }

  const windowS = waveSpawnWindowSec(wave)
  const baseInterval = bag.length > 1 ? windowS / bag.length : 0.5
  return bag.map((id, i) => {
    const jitter = rng ? (rng() - 0.5) * 0.25 * baseInterval : 0
    const delay = i === 0 ? 0.5 : Math.max(0.25, baseInterval + jitter)
    return { id, delay }
  })
}

export type ScriptedWaveEventDef = {
  id: string
  label: string
  min_wave: number
  trigger_remaining_frac: number
  spawns: string[]
  scout: string
}

/** Deterministic mid-wave scripted event for mid/late waves (returns null on early or boss waves). */
export function scriptedEventForWave(wave: number): ScriptedWaveEventDef | null {
  const list = (economyJson.waves as { scripted_events?: ScriptedWaveEventDef[] }).scripted_events ?? []
  if (waveBossId(wave)) return null
  const eligible = list.filter((ev) => wave >= ev.min_wave)
  if (eligible.length === 0) return null
  // Trigger on every 3rd non-boss wave once eligible (W28, W31, W34, W37, W41, W44, W47...)
  if ((wave - 28) % 3 !== 0) return null
  return eligible[Math.floor((wave - 28) / 3) % eligible.length] ?? null
}
