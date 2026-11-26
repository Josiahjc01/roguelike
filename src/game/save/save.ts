import type { DisplayScaleChoice } from '../../modules/settings'
import { SAVE_KEY } from '../config'
import { META_NODES, metaById, metaRequirementsMet } from '../data/meta'
import { Big } from '../num/Big'
import type { RunResult } from '../sim/sim'
import type { SaveBackend } from './storage'

export type SaveData = {
  version: 1
  crowns: Big
  ranks: Record<string, number>
  bestWave: number
  runs: number
  kills: number
  discovered: string[]
  screenshakeIntensity: number
  sfx: number
  displayScale: DisplayScaleChoice
  achievements: string[]
}

type SaveJson = {
  version: 1
  crowns: string | number
  ranks?: Record<string, number>
  bestWave?: number
  runs?: number
  kills?: number
  discovered?: string[]
  shake?: number
  screenshakeIntensity?: number
  sfx?: number
  displayScale?: DisplayScaleChoice | number
  achievements?: string[]
}

export function defaultSave(): SaveData {
  return {
    version: 1,
    crowns: Big.zero,
    ranks: {},
    bestWave: 0,
    runs: 0,
    kills: 0,
    discovered: [],
    screenshakeIntensity: 1,
    sfx: 0.8,
    displayScale: 'auto',
    achievements: [],
  }
}

export function serializeSave(data: SaveData): string {
  const json: SaveJson = {
    version: 1,
    crowns: data.crowns.toJSON(),
    ranks: data.ranks,
    bestWave: data.bestWave,
    runs: data.runs,
    kills: data.kills,
    discovered: data.discovered,
    screenshakeIntensity: data.screenshakeIntensity,
    sfx: data.sfx,
    displayScale: data.displayScale,
    achievements: data.achievements,
  }
  return JSON.stringify(json)
}

export function parseSave(raw: string | null): SaveData {
  const blank = defaultSave()
  if (!raw) return blank
  try {
    const parsed = JSON.parse(raw) as SaveJson
    if (!parsed || parsed.version !== 1) return blank
    return {
      version: 1,
      crowns: Big.fromJSON(parsed.crowns),
      ranks: sanitizeRanks(parsed.ranks),
      bestWave: nonNegInt(parsed.bestWave),
      runs: nonNegInt(parsed.runs),
      kills: nonNegInt(parsed.kills),
      discovered: Array.isArray(parsed.discovered) ? parsed.discovered.filter((id) => typeof id === 'string') : [],
      screenshakeIntensity: clamp01(
        typeof parsed.screenshakeIntensity === 'number'
          ? parsed.screenshakeIntensity
          : typeof parsed.shake === 'number'
            ? parsed.shake
            : 1,
      ),
      sfx: clamp01(typeof parsed.sfx === 'number' ? parsed.sfx : 0.8),
      displayScale: parseScale(parsed.displayScale),
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements.filter((id) => typeof id === 'string') : [],
    }
  } catch {
    return blank
  }
}

export class SaveGame {
  data: SaveData = defaultSave()
  private committed = new Set<string>()

  constructor(private readonly backend: SaveBackend) {}

  async load(): Promise<void> {
    this.data = parseSave(await this.backend.load(SAVE_KEY))
  }

  async persist(): Promise<void> {
    await this.backend.save(SAVE_KEY, serializeSave(this.data))
  }

  async wipe(): Promise<void> {
    this.data = defaultSave()
    this.committed.clear()
    await this.backend.clear(SAVE_KEY)
  }

  rank(id: string): number {
    return this.data.ranks[id] ?? 0
  }

  discover(id: string): void {
    if (this.data.discovered.includes(id)) return
    this.data.discovered.push(id)
    void this.persist()
  }

  setScreenshake(value: number): void {
    this.data.screenshakeIntensity = clamp01(value)
    void this.persist()
  }

  setShake(value: number): void {
    this.setScreenshake(value)
  }

  setSfx(value: number): void {
    this.data.sfx = clamp01(value)
    void this.persist()
  }

  setDisplayScale(value: DisplayScaleChoice): void {
    this.data.displayScale = value === 1 || value === 2 || value === 3 || value === 4 ? value : 'auto'
    void this.persist()
  }

  buyMeta(id: string): boolean {
    const node = metaById(id)
    const rank = this.rank(id)
    if (rank >= node.maxRank) return false
    if (!metaRequirementsMet(node, this.data.ranks)) return false
    const cost = Big.from(node.costs[rank] ?? node.costs[node.costs.length - 1])
    if (this.data.crowns.lt(cost)) return false
    this.data.crowns = this.data.crowns.minus(cost)
    this.data.ranks[id] = rank + 1
    void this.persist()
    return true
  }

  commitRun(result: RunResult): boolean {
    const token = `${result.reason}:${result.wave}:${result.kills}:${result.combatSeconds}`
    if (this.committed.has(token)) return false
    this.committed.add(token)
    this.data.crowns = this.data.crowns.plus(result.crowns)
    this.data.runs += 1
    this.data.kills += result.kills
    this.data.bestWave = Math.max(this.data.bestWave, result.cleared)
    void this.persist()
    return true
  }

  unlockMeta(): void {
    for (const node of META_NODES) this.data.ranks[node.id] = node.maxRank
    void this.persist()
  }

  resetMeta(): void {
    this.data.ranks = {}
    void this.persist()
  }

  addCrowns(amount: Big): void {
    this.data.crowns = this.data.crowns.plus(amount)
    void this.persist()
  }
}

function sanitizeRanks(ranks: Record<string, number> | undefined): Record<string, number> {
  const out: Record<string, number> = {}
  if (!ranks) return out
  for (const node of META_NODES) {
    const value = ranks[node.id]
    if (typeof value === 'number' && value > 0) out[node.id] = Math.min(node.maxRank, Math.floor(value))
  }
  return out
}

function nonNegInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function parseScale(value: unknown): DisplayScaleChoice {
  if (value === 1 || value === 2 || value === 3 || value === 4) return value
  return 'auto'
}
