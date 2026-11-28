import economyJson from './json/economy.json'
import { ENEMIES } from './enemies'
import { totalWaveEnemyCount, waveBossId, waveEliteCount, waveSpawnWindowSec } from '../../modules/waveScaling'

export type SpawnOrder = { id: string; delay: number }

export function spawnList(
  wave: number,
  rng?: () => number,
  mods?: { enemyCountMult?: number; shamanWeightMult?: number; batWeightMult?: number },
): SpawnOrder[] {
  const totalCount = totalWaveEnemyCount(wave, mods?.enemyCountMult ?? 1)
  const bossId = waveBossId(wave)
  const eliteId = economyJson.waves.elite_count.type
  const elites = waveEliteCount(wave)

  const trashTarget = bossId
    ? Math.max(1, Math.round(totalCount * economyJson.waves.boss_wave_trash_fraction))
    : totalCount

  const unlocked = ENEMIES.filter((e) => !e.boss && !e.elite && e.weight > 0 && e.unlockWave <= wave)
  const weighted = unlocked.map((e) => {
    let w = e.weight
    if (e.id === 'mushroom_shaman') w *= mods?.shamanWeightMult ?? 1
    if (e.id === 'bat_swarm') w *= mods?.batWeightMult ?? 1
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

  // Add elites
  for (let i = 0; i < elites; i++) bag.push(eliteId)

  // Deterministic Fisher-Yates shuffle when rng is provided
  if (rng) {
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      const tmp = bag[i]
      bag[i] = bag[j]
      bag[j] = tmp
    }
  }

  if (bossId) bag.push(bossId)

  const windowS = waveSpawnWindowSec(wave)
  const baseInterval = bag.length > 1 ? windowS / bag.length : 0.5
  return bag.map((id, i) => {
    const jitter = rng ? (rng() - 0.5) * 0.25 * baseInterval : 0
    const delay = i === 0 ? 0.5 : Math.max(0.25, baseInterval + jitter)
    return { id, delay }
  })
}
