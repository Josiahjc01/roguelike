import { enemyCount } from '../../modules/waveScaling'

export type WaveGroup = {
  id: string
  count: number
  /** Seconds after the previous spawn in this group. */
  interval: number
  /** Extra pause before the first member of the group. */
  lead: number
}

/**
 * Packs that march in from the right.
 * Counts climb so a tap-focused gate holds through the early meadow
 * and starts leaking as the teens arrive.
 */
export function planWave(wave: number): WaveGroup[] {
  const groups: WaveGroup[] = [
    {
      id: 'goblin',
      count: enemyCount('goblin', wave),
      interval: Math.max(0.48, 0.88 - wave * 0.02),
      lead: 0.5,
    },
  ]
  if (wave >= 2) {
    groups.push({
      id: 'imp',
      count: enemyCount('imp', wave),
      interval: 0.68,
      lead: 0.28,
    })
  }
  if (wave >= 3) {
    groups.push({
      id: 'moonbat',
      count: enemyCount('moonbat', wave),
      interval: 1,
      lead: 0.64,
    })
  }
  if (wave >= 6) {
    groups.push({
      id: 'sulkcap',
      count: enemyCount('sulkcap', wave),
      interval: 1.56,
      lead: 1.15,
    })
  }
  if (wave % 5 === 0) {
    groups.push({
      id: 'bogtyrant',
      count: enemyCount('bogtyrant', wave),
      interval: 0.2,
      lead: 2,
    })
  }
  return groups
}

export type SpawnOrder = { id: string; delay: number }

export function spawnList(wave: number): SpawnOrder[] {
  const list: SpawnOrder[] = []
  let first = true
  for (const group of planWave(wave)) {
    for (let i = 0; i < group.count; i++) {
      const delay = first ? group.lead : i === 0 ? group.lead : group.interval
      first = false
      list.push({ id: group.id, delay })
    }
  }
  return list
}
