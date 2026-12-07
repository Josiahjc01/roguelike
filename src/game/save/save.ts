import type { DisplayScaleChoice, FpsLimitChoice, ResolutionChoice } from '../../modules/settings'
import { SAVE_KEY } from '../config'
import { META_NODES, metaById, metaRequirementsMet } from '../data/meta'
import { Big } from '../num/Big'
import type { ActiveRunSnapshot, RunResult } from '../sim/sim'
import type { SaveBackend } from './storage'

export type SaveData = {
  version: number
  crowns: Big
  ranks: Record<string, number>
  bestWave: number
  runs: number
  kills: number
  discovered: string[]
  discoveredRelics: string[]
  screenshakeIntensity: number
  sfx: number
  displayScale: DisplayScaleChoice
  resolution: ResolutionChoice
  fpsLimit: FpsLimitChoice
  reducedMotion: boolean
  achievements: string[]
  devAutoTapRate: number
  activeRun: ActiveRunSnapshot | null
  masterVolume: number
  music: number
  damageNumbers: boolean
  showFps: boolean
  fullscreen: boolean
  /** Lifetime kills per enemy id (Bestiary). */
  killsByType: Record<string, number>
  bossKills: number
  playSeconds: number
  crownsEarned: Big
  legacyEssence: number
  legacyUpgrades: string[]
  legacyStages: Record<string, number>
  legacyPrestiges: number
  legacyIntroSeen: boolean
  /** Best wave remembered across prestige for soft-land reclimbs. */
  legacyAnchorWave: number
  /** Free post-prestige start wave (Waymark replacement while crowns are wiped). */
  legacySoftLandWave: number
  /** Lifetime Legacy Essence spent on the tree. */
  legacyEssenceSpent: number
  /** ISO date (YYYY-MM-DD) of last play day for session streak. */
  lastPlayDay: string
  /** Consecutive local calendar days with a committed run. */
  playStreakDays: number
  /** Gems granted on the next run start from the watch streak. */
  pendingStreakGems: number
  /** Preferred Ascension/challenge modifier ids for the next run. */
  ascensionMods: string[]
  /** Four bottom-HUD quick-buy favorites (upgrade ids). */
  quickBuySlots: string[]
}

type SaveJson = {
  version: number
  crowns: string | number
  ranks?: Record<string, number>
  bestWave?: number
  runs?: number
  kills?: number
  discovered?: string[]
  discoveredRelics?: string[]
  shake?: number
  screenshakeIntensity?: number
  sfx?: number
  displayScale?: DisplayScaleChoice | number
  resolution?: ResolutionChoice
  fpsLimit?: FpsLimitChoice
  reducedMotion?: boolean
  achievements?: string[]
  devAutoTapRate?: number
  activeRun?: ActiveRunSnapshot | null
  masterVolume?: number
  music?: number
  damageNumbers?: boolean
  showFps?: boolean
  fullscreen?: boolean
  killsByType?: Record<string, number>
  bossKills?: number
  playSeconds?: number
  crownsEarned?: string | number
  legacyEssence?: number
  legacyUpgrades?: string[]
  legacyStages?: Record<string, number>
  legacyPrestiges?: number
  legacyIntroSeen?: boolean
  legacyAnchorWave?: number
  legacySoftLandWave?: number
  legacyEssenceSpent?: number
  lastPlayDay?: string
  playStreakDays?: number
  pendingStreakGems?: number
  ascensionMods?: string[]
  quickBuySlots?: string[]
}

export const DEFAULT_QUICK_BUY = ['tap_pointy_finger', 'tap_lucky_clover', 'cas_stone_walls', 'cas_archer_tower']

const CURRENT_SAVE_VERSION = 5

const MIGRATIONS: Record<number, (raw: SaveJson) => SaveJson> = {
  1: (raw) => ({
    ...raw,
    version: 2,
    discoveredRelics: Array.isArray(raw.discoveredRelics) ? raw.discoveredRelics : [],
    reducedMotion: Boolean(raw.reducedMotion),
  }),
  2: (raw) => ({
    ...raw,
    version: 3,
    quickBuySlots: sanitizeQuickBuy(raw.quickBuySlots),
  }),
  3: (raw) => ({
    ...raw,
    version: 4,
    legacyAnchorWave: typeof raw.legacyAnchorWave === 'number' ? Math.max(0, Math.floor(raw.legacyAnchorWave)) : 0,
    legacySoftLandWave: typeof raw.legacySoftLandWave === 'number' ? Math.max(0, Math.floor(raw.legacySoftLandWave)) : 0,
    legacyEssenceSpent: typeof raw.legacyEssenceSpent === 'number' ? Math.max(0, Math.floor(raw.legacyEssenceSpent)) : 0,
    lastPlayDay: typeof raw.lastPlayDay === 'string' ? raw.lastPlayDay : '',
    playStreakDays: typeof raw.playStreakDays === 'number' ? Math.max(0, Math.floor(raw.playStreakDays)) : 0,
    pendingStreakGems: typeof raw.pendingStreakGems === 'number' ? Math.max(0, Math.floor(raw.pendingStreakGems)) : 0,
    ascensionMods: Array.isArray(raw.ascensionMods)
      ? raw.ascensionMods.filter((id): id is string => typeof id === 'string')
      : [],
  }),
  4: (raw) => {
    const removed = ['cr_tr_charter', 'cr_tr_weather_purse', 'cr_sc_war_herald']
    const ranks: Record<string, number> = { ...(raw.ranks ?? {}) }
    let refunded = 0
    for (const id of removed) {
      const r = Math.max(0, Math.floor(Number(ranks[id] ?? 0)))
      if (r > 0) {
        refunded += r * 15
        delete ranks[id]
      }
    }
    const baseCrowns = Big.from(raw.crowns ?? 0)
    return {
      ...raw,
      version: 5,
      ranks,
      crowns: refunded > 0 ? baseCrowns.plus(refunded).toJSON() : raw.crowns,
    }
  },
}

function sanitizeQuickBuy(raw: unknown): string[] {
  const defaults = [...DEFAULT_QUICK_BUY]
  if (!Array.isArray(raw)) return defaults
  const ids = raw.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 4)
  while (ids.length < 4) ids.push(defaults[ids.length]!)
  return ids
}

export function defaultSave(): SaveData {
  return {
    version: CURRENT_SAVE_VERSION,
    crowns: Big.zero,
    ranks: {},
    bestWave: 0,
    runs: 0,
    kills: 0,
    discovered: [],
    discoveredRelics: [],
    // Screenshake defaults low (Game Feel): 25%.
    screenshakeIntensity: 0.25,
    sfx: 0.8,
    displayScale: 'auto',
    resolution: '1280x720',
    fpsLimit: 60,
    reducedMotion: false,
    achievements: [],
    devAutoTapRate: 0,
    activeRun: null,
    masterVolume: 0.9,
    music: 0.5,
    damageNumbers: true,
    showFps: false,
    fullscreen: false,
    killsByType: {},
    bossKills: 0,
    playSeconds: 0,
    crownsEarned: Big.zero,
    legacyEssence: 0,
    legacyUpgrades: ['legacy_heart'],
    legacyStages: { legacy_heart: 1 },
    legacyPrestiges: 0,
    legacyIntroSeen: false,
    legacyAnchorWave: 0,
    legacySoftLandWave: 0,
    legacyEssenceSpent: 0,
    lastPlayDay: '',
    playStreakDays: 0,
    pendingStreakGems: 0,
    ascensionMods: [],
    quickBuySlots: [...DEFAULT_QUICK_BUY],
  }
}

export function serializeSave(data: SaveData): string {
  const json: SaveJson = {
    version: CURRENT_SAVE_VERSION,
    crowns: data.crowns.toJSON(),
    ranks: data.ranks,
    bestWave: data.bestWave,
    runs: data.runs,
    kills: data.kills,
    discovered: data.discovered,
    discoveredRelics: data.discoveredRelics,
    screenshakeIntensity: data.screenshakeIntensity,
    sfx: data.sfx,
    displayScale: data.displayScale,
    resolution: data.resolution,
    fpsLimit: data.fpsLimit,
    reducedMotion: data.reducedMotion,
    achievements: data.achievements,
    devAutoTapRate: data.devAutoTapRate,
    activeRun: data.activeRun,
    masterVolume: data.masterVolume,
    music: data.music,
    damageNumbers: data.damageNumbers,
    showFps: data.showFps,
    fullscreen: data.fullscreen,
    killsByType: data.killsByType,
    bossKills: data.bossKills,
    playSeconds: data.playSeconds,
    crownsEarned: data.crownsEarned.toJSON(),
    legacyEssence: data.legacyEssence,
    legacyUpgrades: data.legacyUpgrades,
    legacyStages: data.legacyStages,
    legacyPrestiges: data.legacyPrestiges,
    legacyIntroSeen: data.legacyIntroSeen,
    legacyAnchorWave: data.legacyAnchorWave,
    legacySoftLandWave: data.legacySoftLandWave,
    legacyEssenceSpent: data.legacyEssenceSpent,
    lastPlayDay: data.lastPlayDay,
    playStreakDays: data.playStreakDays,
    pendingStreakGems: data.pendingStreakGems,
    ascensionMods: data.ascensionMods,
    quickBuySlots: data.quickBuySlots,
  }
  return JSON.stringify(json)
}

export function parseSave(raw: string | null): SaveData {
  const blank = defaultSave()
  if (!raw) return blank
  try {
    let parsed = JSON.parse(raw) as SaveJson
    if (!parsed || typeof parsed !== 'object') return blank

    let ver = typeof parsed.version === 'number' ? parsed.version : 1
    while (ver < CURRENT_SAVE_VERSION && MIGRATIONS[ver]) {
      parsed = MIGRATIONS[ver](parsed)
      ver = parsed.version
    }

    // Do not wipe progress on unknown future versions: best-effort field extraction
    return {
      version: Math.max(CURRENT_SAVE_VERSION, ver),
      crowns: Big.fromJSON(parsed.crowns ?? 0),
      ranks: sanitizeRanks(parsed.ranks),
      bestWave: nonNegInt(parsed.bestWave),
      runs: nonNegInt(parsed.runs),
      kills: nonNegInt(parsed.kills),
      discovered: Array.isArray(parsed.discovered) ? parsed.discovered.filter((id) => typeof id === 'string') : [],
      discoveredRelics: Array.isArray(parsed.discoveredRelics)
        ? parsed.discoveredRelics.filter((id) => typeof id === 'string')
        : [],
      screenshakeIntensity: clamp01(
        typeof parsed.screenshakeIntensity === 'number'
          ? parsed.screenshakeIntensity
          : typeof parsed.shake === 'number'
            ? parsed.shake
            : 0.25,
      ),
      sfx: clamp01(typeof parsed.sfx === 'number' ? parsed.sfx : 0.8),
      displayScale: parseScale(parsed.displayScale),
      resolution: parseResolution(parsed.resolution),
      fpsLimit: parseFpsLimit(parsed.fpsLimit),
      reducedMotion: Boolean(parsed.reducedMotion),
      achievements: Array.isArray(parsed.achievements)
        ? parsed.achievements.filter((id) => typeof id === 'string')
        : [],
      devAutoTapRate: nonNegInt(parsed.devAutoTapRate),
      activeRun: parsed.activeRun && typeof parsed.activeRun === 'object' ? parsed.activeRun : null,
      masterVolume: clamp01(typeof parsed.masterVolume === 'number' ? parsed.masterVolume : 0.9),
      music: clamp01(typeof parsed.music === 'number' ? parsed.music : 0.5),
      damageNumbers: parsed.damageNumbers !== false,
      showFps: Boolean(parsed.showFps),
      fullscreen: Boolean(parsed.fullscreen),
      killsByType: sanitizeCounts(parsed.killsByType),
      bossKills: nonNegInt(parsed.bossKills),
      playSeconds: nonNegInt(parsed.playSeconds),
      crownsEarned: Big.fromJSON(parsed.crownsEarned ?? 0),
      legacyEssence: nonNegInt(parsed.legacyEssence),
      legacyStages: sanitizeLegacyStages(parsed.legacyStages, parsed.legacyUpgrades),
      legacyUpgrades: Array.isArray(parsed.legacyUpgrades)
        ? Array.from(new Set(['legacy_heart', ...parsed.legacyUpgrades.filter((id) => typeof id === 'string')]))
        : ['legacy_heart'],
      legacyPrestiges: nonNegInt(parsed.legacyPrestiges),
      legacyIntroSeen: Boolean(parsed.legacyIntroSeen),
      legacyAnchorWave: nonNegInt(parsed.legacyAnchorWave),
      legacySoftLandWave: nonNegInt(parsed.legacySoftLandWave),
      legacyEssenceSpent: nonNegInt(parsed.legacyEssenceSpent),
      lastPlayDay: typeof parsed.lastPlayDay === 'string' ? parsed.lastPlayDay : '',
      playStreakDays: nonNegInt(parsed.playStreakDays),
      pendingStreakGems: nonNegInt(parsed.pendingStreakGems),
      ascensionMods: Array.isArray(parsed.ascensionMods)
        ? parsed.ascensionMods.filter((id): id is string => typeof id === 'string')
        : [],
      quickBuySlots: sanitizeQuickBuy(parsed.quickBuySlots),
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
    const primary = await this.backend.load(SAVE_KEY)
    if (primary) {
      const parsed = parseSave(primary)
      if (parsed.runs > 0 || parsed.crowns.gt(0) || parsed.activeRun !== null || Object.keys(parsed.ranks).length > 0) {
        this.data = parsed
        return
      }
    }
    const backup = await this.backend.load(`${SAVE_KEY}.bak`)
    this.data = parseSave(backup ?? primary)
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

  discoverRelic(id: string): boolean {
    if (this.data.discoveredRelics.includes(id)) return false
    this.data.discoveredRelics.push(id)
    void this.persist()
    return true
  }

  setScreenshake(value: number, persistNow = true): void {
    this.data.screenshakeIntensity = clamp01(value)
    if (persistNow) void this.persist()
  }

  setShake(value: number): void {
    this.setScreenshake(value)
  }

  setSfx(value: number, persistNow = true): void {
    this.data.sfx = clamp01(value)
    if (persistNow) void this.persist()
  }

  markLegacyIntroSeen(persistNow = true): void {
    if (this.data.legacyIntroSeen) return
    this.data.legacyIntroSeen = true
    if (persistNow) void this.persist()
  }

  grantLegacyEssence(amount: number, persistNow = true): void {
    const n = Math.max(0, Math.floor(amount))
    if (n <= 0) return
    this.data.legacyEssence += n
    if (persistNow) void this.persist()
  }

  buyLegacyUpgrade(id: string, cost: number, maxStage = 5, persistNow = true): boolean {
    const cur = this.data.legacyStages[id] ?? (this.data.legacyUpgrades.includes(id) ? 1 : 0)
    if (cur >= maxStage || this.data.legacyEssence < cost) return false
    this.data.legacyEssence -= cost
    this.data.legacyEssenceSpent += Math.max(0, Math.floor(cost))
    this.data.legacyStages = { ...this.data.legacyStages, legacy_heart: 1, [id]: cur + 1 }
    this.data.legacyUpgrades = Array.from(new Set(['legacy_heart', ...this.data.legacyUpgrades, id]))
    if (persistNow) void this.persist()
    return true
  }

  performLegacyPrestige(gainedEssence: number, persistNow = true): void {
    const best = this.data.bestWave
    const prestigesAfter = this.data.legacyPrestiges + 1
    const softFrac = Math.min(
      0.4,
      0.18 + Math.max(0, prestigesAfter - 1) * 0.03 + Math.min(0.08, (this.data.legacyEssence + gainedEssence) / 5000 * 0.08),
    )
    const softLand = Math.max(0, Math.floor(best * softFrac))
    this.data.legacyEssence += Math.max(0, Math.floor(gainedEssence))
    this.data.legacyPrestiges = prestigesAfter
    this.data.legacyAnchorWave = Math.max(this.data.legacyAnchorWave, best)
    this.data.legacySoftLandWave = Math.max(this.data.legacySoftLandWave, softLand)
    this.data.crowns = Big.zero
    this.data.ranks = {}
    this.data.bestWave = 0
    // Keep discoveredRelics — chamber remains a long-term trophy case.
    this.data.activeRun = null
    if (persistNow) void this.persist()
  }

  setResolution(value: ResolutionChoice, persistNow = true): void {
    this.data.resolution = parseResolution(value)
    if (persistNow) void this.persist()
  }

  setFpsLimit(value: FpsLimitChoice, persistNow = true): void {
    this.data.fpsLimit = parseFpsLimit(value)
    if (persistNow) void this.persist()
  }

  setDisplayScale(value: DisplayScaleChoice, persistNow = true): void {
    this.data.displayScale = value === 1 || value === 2 || value === 3 || value === 4 ? value : 'auto'
    if (persistNow) void this.persist()
  }

  setReducedMotion(value: boolean, persistNow = true): void {
    this.data.reducedMotion = Boolean(value)
    if (persistNow) void this.persist()
  }

  /** Generic settings write (master/music volume, toggles). */
  setFlag<K extends 'masterVolume' | 'music'>(key: K, value: number, persistNow?: boolean): void
  setFlag<K extends 'damageNumbers' | 'showFps' | 'fullscreen'>(key: K, value: boolean, persistNow?: boolean): void
  setFlag(key: 'masterVolume' | 'music' | 'damageNumbers' | 'showFps' | 'fullscreen', value: number | boolean, persistNow = true): void {
    if (key === 'masterVolume' || key === 'music') this.data[key] = clamp01(Number(value))
    else this.data[key] = Boolean(value)
    if (persistNow) void this.persist()
  }

  /** Lifetime per-enemy kill tally (Bestiary). Persisted with the next save write. */
  noteKill(defId: string): void {
    this.data.killsByType[defId] = (this.data.killsByType[defId] ?? 0) + 1
  }

  setAutoTapRate(rate: number): void {
    this.data.devAutoTapRate = nonNegInt(rate)
    void this.persist()
  }

  /** Pin an upgrade id into a quick-buy slot (0–3). */
  setQuickBuySlot(index: number, upgradeId: string): void {
    const slots = sanitizeQuickBuy(this.data.quickBuySlots)
    if (index < 0 || index >= 4) return
    slots[index] = upgradeId
    this.data.quickBuySlots = slots
    void this.persist()
  }

  /** Toggle favorite: remove if present, else place in first slot (or replace last). */
  toggleQuickBuyFavorite(upgradeId: string): void {
    const slots = sanitizeQuickBuy(this.data.quickBuySlots)
    const at = slots.indexOf(upgradeId)
    if (at >= 0) {
      slots[at] = DEFAULT_QUICK_BUY[at] ?? upgradeId
      this.data.quickBuySlots = slots
      void this.persist()
      return
    }
    // Prefer replacing a default that matches DEFAULT, else replace slot 3.
    let target = slots.findIndex((id, i) => id === DEFAULT_QUICK_BUY[i])
    if (target < 0) target = 3
    slots[target] = upgradeId
    this.data.quickBuySlots = slots
    void this.persist()
  }

  saveActiveRun(snapshot: ActiveRunSnapshot | null): void {
    this.data.activeRun = snapshot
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
    this.data.bossKills += result.bosses
    this.data.playSeconds += Math.round(result.combatSeconds)
    this.data.crownsEarned = this.data.crownsEarned.plus(result.crowns)
    this.data.activeRun = null
    this.notePlayDay()
    void this.persist()
    return true
  }

  /** Update consecutive-day streak (local calendar). Day 2+ banks +1–3 gems for the next run. */
  notePlayDay(now = new Date()): { streak: number; bonusGems: number } {
    const day = localDayKey(now)
    const prev = this.data.lastPlayDay
    if (prev === day) return { streak: this.data.playStreakDays, bonusGems: 0 }
    const yesterday = localDayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
    const streak = prev === yesterday ? this.data.playStreakDays + 1 : 1
    this.data.playStreakDays = streak
    this.data.lastPlayDay = day
    const bonusGems = streak >= 2 ? Math.min(3, streak - 1) : 0
    if (bonusGems > 0) this.data.pendingStreakGems += bonusGems
    return { streak, bonusGems }
  }

  consumePendingStreakGems(): number {
    const n = this.data.pendingStreakGems
    if (n <= 0) return 0
    this.data.pendingStreakGems = 0
    void this.persist()
    return n
  }

  setAscensionMods(ids: string[], persistNow = true): void {
    this.data.ascensionMods = Array.from(new Set(ids.filter((id) => typeof id === 'string' && id.length > 0)))
    if (persistNow) void this.persist()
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

function sanitizeCounts(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.floor(v)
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

function parseResolution(raw: unknown): ResolutionChoice {
  const valid: ResolutionChoice[] = ['1280x720', '1600x900', '1920x1080', '2560x1440', '3840x2160']
  return valid.includes(raw as ResolutionChoice) ? (raw as ResolutionChoice) : '1280x720'
}

function parseFpsLimit(raw: unknown): FpsLimitChoice {
  const valid: FpsLimitChoice[] = [30, 60, 120, 144, 240, 0]
  return valid.includes(raw as FpsLimitChoice) ? (raw as FpsLimitChoice) : 60
}

function sanitizeLegacyStages(raw: unknown, upgradesRaw: unknown): Record<string, number> {
  const out: Record<string, number> = { legacy_heart: 1 }
  if (Array.isArray(upgradesRaw)) {
    for (const id of upgradesRaw) {
      if (typeof id === 'string') out[id] = Math.max(out[id] ?? 0, 1)
    }
  }
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        out[k] = Math.min(5, Math.floor(v))
      }
    }
  }
  out.legacy_heart = 1
  return out
}

function localDayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
