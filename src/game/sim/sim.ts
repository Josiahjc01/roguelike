import economyJson from '../data/json/economy.json'
import {
  MAX_TAPS_PER_SECOND,
  clamp,
  crownsFor,
  slowMultiplier,
} from '../balance'
import { Big } from '../num/Big'
import { CONTACT_X, GROUND_Y, SPAWN_X } from '../data/layout'
import { enemyById, type EliteRole, type EnemyDef } from '../data/enemies'
import { META_NODES } from '../data/meta'
import { upgradeById, upgradeNodeCost, upgradeRequirementsMet, UPGRADES } from '../data/upgrades'
import { EventBus } from '../events/bus'
import type { BossSpecialKind, GameEventMap, HitSource } from '../events/types'
import {
  relicById,
  rollWaveRelic,
  type HeldRelic,
} from '../data/relics'
import {
  applyAscensionToStats,
  ascensionBossHpMult,
  ascensionBlocksDoctrines,
  ascensionBlocksEnv,
  ascensionBlocksHorn,
  ascensionRewardMult,
  sanitizeAscensionMods,
} from '../../modules/ascension'
import {
  waveClearBonusGold,
  waveDamage,
  waveHp,
  waveKillGold,
} from '../../modules/waveScaling'
import { sanitizePendingResearch, sanitizeResearchRanks, tickPendingResearch } from '../../modules/researchLab'
import {
  TAVERN_GARNISH_FRACTION,
  TAVERN_LOAN_CAP_MULT,
  TAVERN_DEFAULT_WAVES,
  TAVERN_LOAN_INTEREST,
  applyUnpaidLoanCrownCut,
  repayAmount,
  type TavernSpyState,
} from '../../modules/tavern'
import { scriptedEventForWave, spawnList, type ScriptedWaveEventDef } from '../data/waves'
import envEffectsJson from '../data/json/environmental_effects.json'
import { ENVIRONMENTAL_EFFECTS, envCost, envEffectById, type EnvironmentalEffectDef } from '../data/environment'
import { effectValue } from '../data/effects'
import { derive, type Derived, type Ranks, type StatOverrides } from './derive'
import {
  doctrineAvailableAtWave,
  doctrineById,
  doctrinesAvailableAtWave,
  isValidDoctrineId,
  type BuildDoctrineId,
} from '../../modules/buildIdentity'
import { bossOverlayForWave, type BossOverlayDef } from '../../modules/bossOverlays'
import { writById, type RoyalWritId } from '../../modules/royalWrits'
import { canClaimBounty, TAVERN_BOUNTIES, type BountyId } from '../../modules/bountyBoard'
import { mulberry32 } from './rng'
import { type WaveStat } from './csv'

export type RunResult = {
  reason: 'death' | 'forfeit'
  wave: number
  cleared: number
  crowns: Big
  kills: number
  bosses: number
  combatSeconds: number
  damageBreakdown?: { tap: number; crit: number; tower: number }
}

export type EnemyInst = {
  uid: number
  defId: string
  hp: Big
  maxHp: Big
  x: number
  y: number
  speed: number
  damage: Big
  gold: Big
  armor: number
  flying: boolean
  explodesOnContact: boolean
  attackInterval: number
  attackT: number
  stopX: number
  slowResist: number
  boss: boolean
  siegeStacks: number
  carryingRelicId: string | null
  carryingRelicFallbackGold: number
  abilityT?: number
  /** Fractional Bramble Moat damage accumulator (avoids max(1)/frame DPS inflation). */
  moatAcc?: number
  /** Temporary speed mult from Goblin King rally (expires at elapsed time). */
  buffSpeedMult?: number
  buffSpeedUntil?: number
  chillSlow?: number
  chillUntil?: number
  /** Multi-phase boss absorb shield (Dread Colossus). */
  shieldHp?: Big
  maxShieldHp?: Big
  bossPhase?: 1 | 2
  /** Remaining mid-wave adds a summoner enemy (Blight Nest) can inject. */
  summonsLeft?: number
  /** Elite behavioral flags (Aegis Warden regen, Frenzy Raider enrage). */
  eliteRole?: EliteRole
  enraged?: boolean
  /** Mirror Matriarch reflect fraction (Phase 1) & shared-HP mirror clone link (Phase 2). */
  reflectFrac?: number
  sharedHpUid?: number
  /** Siege Hydra remaining HP fraction split thresholds (e.g. [0.65, 0.35]). */
  headSplitsLeft?: number[]
  /** Clockwork Bailiff warrant countdown seconds. */
  warrantT?: number
  /** Gate Leech lifesteal fraction on wall hits. */
  lifestealOnHit?: number
  /** Sky Raft flier armor aura bonus. */
  flierArmorAura?: number
  /** Briar Mite thrives inside moat/briar zones. */
  moatThrives?: boolean
  isSummonedAdd?: boolean
  state: 'walk' | 'attack' | 'dead'
}

export type ActiveRunSnapshot = {
  seed: number
  wave: number
  phase: 'combat' | 'recap' | 'intermission'
  gold: string | number
  goldEarnedThisRun: string | number
  castleHp: string | number
  levels: Record<string, number>
  castleLevel: number
  researchRanks: Record<string, number>
  pendingResearch?: { id: string; wavesLeft: number; cost: string } | null
  envRanks: Record<string, number>
  tavernDebt: string | number
  tavernLoanPrincipal?: string | number
  tavernLoanCap?: string | number
  tavernLoanInterest: number
  tavernLoanGraceWaves: number
  tavernLoanWavesOverdue: number
  tavernLoanDefaulted: boolean
  tavernSpyState: TavernSpyState | null
  tavernGamblesThisVisit: number
  relics: HeldRelic[]
  kills: number
  bossKills: number
  highestCleared: number
  revivesLeft?: number
  gems?: number
  warHornCd?: number
  damageBySource?: { tap: number; crit: number; tower: number }
  relicDryWaves?: number
  envRerollSalt?: number
  ascensionMods?: string[]
  doctrine?: BuildDoctrineId | null
  writs?: string[]
}

export type RunOptions = {
  bus: EventBus<GameEventMap>
  metaRanks?: Ranks
  rng?: () => number
  seed?: number
  /** Best wave cleared across runs; Royal Waymark/Charter start new runs at a fraction of it. */
  bestWave?: number
  /** Post-Legacy soft-land start wave (free Waymark while crowns are wiped). */
  softLandWave?: number
  /** Optional Ascension/challenge modifiers applied for this run. */
  ascensionMods?: string[]
  /** Optional pre-selected build doctrine (harnesses / resumes). */
  doctrine?: BuildDoctrineId | null
}

/** cr_kp_second_wind: survive a fatal blow at this fraction of max HP (crown_prestige_tree.json description). */
const REVIVE_HP_FRAC = 0.4
/** cr_tr_waymark/charter: skipped waves pay this share of their gold (crown_prestige_tree.json description). */
const SKIPPED_WAVE_GOLD_SHARE = 0.6
/** Clamp Big -> finite JS number for UI damage-split / telemetry without overflowing to Infinity/NaN. */
function safeBigToNum(v: Big): number {
  const n = v.toNumber()
  if (!Number.isFinite(n)) return Number.MAX_SAFE_INTEGER
  return Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, n))
}

type QueuedSpawn = {
  id: string
  delay: number
  relicId: string | null
  relicFallbackGold: number
}

function hashSeed(seed: number, salt: string): number {
  let h = (seed ^ 0x811c9dc5) >>> 0
  for (let i = 0; i < salt.length; i++) {
    h ^= salt.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h || 1
}

export class RunSim {
  readonly bus: EventBus<GameEventMap>
  readonly metaRanks: Ranks
  readonly seed: number
  private rng: () => number
  private relicRng: () => number
  private uid = 1
  private levels: Ranks = {}
  private overrides: StatOverrides = {}
  private spawnQueue: QueuedSpawn[] = []
  private waveTotalQueued = 0
  private pendingWaveEvent: ScriptedWaveEventDef | null = null
  private waveEventTriggered = false
  warrantActive = false
  writs: string[] = []
  claimedBounties: string[] = []
  bountyLuckBonus = 0
  activeBossOverlay: BossOverlayDef | null = null
  private spawnWait = 0
  private waveEnding = false
  private clearDelay = 0
  private lightningT = 0
  private towerT = 0
  warHornCd = 0
  warHornActive = 0
  /** Wraith Queen silence: blocks War Horn until this elapsed time. */
  hornSilenceUntil = 0
  /** Base War Horn cooldown before crown/shop ranks. */
  readonly warHornBaseCd = 28
  /** Base War Horn duration before crown/shop ranks. */
  readonly warHornBaseDuration = 5.5
  damageBySource = { tap: 0, crit: 0, tower: 0 }
  private tapTimestamps: number[] = []
  private forcedDropNext = false
  /** Eligible waves since last relic drop (soft pity). */
  relicDryWaves = 0
  /** Extra entropy for environment offer rerolls this block. */
  envRerollSalt = 0

  phase: 'combat' | 'recap' | 'intermission' | 'ended' = 'combat'
  wave = 1
  gold = Big.zero
  goldEarnedThisRun = Big.zero
  kills = 0
  bossKills = 0
  highestCleared = 0
  elapsed = 0
  waveElapsed = 0
  godMode = false
  timeScale = 1
  luckMult = 1

  castleLevel = 0
  researchRanks: Record<string, number> = {}
  /** Lab study in progress — rank applies when wavesLeft reaches 0. */
  pendingResearch: { id: string; wavesLeft: number; cost: string } | null = null
  envRanks: Record<string, number> = {}
  tavernDebt = Big.zero
  tavernLoanPrincipal = Big.zero
  tavernLoanCap = Big.zero
  tavernLoanInterest = TAVERN_LOAN_INTEREST
  tavernLoanGraceWaves = TAVERN_DEFAULT_WAVES
  tavernLoanWavesOverdue = 0
  tavernLoanDefaulted = false
  tavernSpyState: TavernSpyState | null = null
  /** Dice bets placed during the current shop visit (resets when the shop opens). */
  tavernGamblesThisVisit = 0

  relics: HeldRelic[] = []
  /** Run currency for environmental effects (economy.json gems: 1 per 5th wave + 1 per boss). */
  gems = 0
  pendingRelicSplashes: string[] = []
  enemies: EnemyInst[] = []
  waveStats: WaveStat[] = []
  stats: Derived
  castleHp: Big
  result: RunResult | null = null
  paused = false
  hitstopMs = 0

  constructor(options: RunOptions) {
    this.bus = options.bus
    this.metaRanks = { ...(options.metaRanks ?? {}) }
    this.seed = options.seed ?? 1
    this.rng = options.rng ?? mulberry32(this.seed)
    this.relicRng = mulberry32(hashSeed(this.seed, 'relics'))
    this.stats = derive(this.metaRanks, this.levels, this.overrides, this.relics, this.runMods())
    this.castleHp = this.stats.maxHp
    if (this.stats.startGold > 0) {
      this.gold = Big.from(this.stats.startGold)
    }
    this.revivesLeft = this.stats.revive
    this.gems = this.stats.startGems
    this.ascensionMods = [...(options.ascensionMods ?? [])]
    this.applyAscensionMods()
    const waymark = Math.floor((options.bestWave ?? 0) * this.stats.startWaveFrac)
    const startAt = Math.max(waymark, options.softLandWave ?? 0)
    if (startAt > 1) {
      let skippedGold = Big.zero
      for (let w = 1; w < startAt; w++) skippedGold = skippedGold.plus(waveClearBonusGold(w))
      skippedGold = skippedGold.times(SKIPPED_WAVE_GOLD_SHARE).round()
      this.gold = this.gold.plus(skippedGold)
      this.goldEarnedThisRun = this.goldEarnedThisRun.plus(skippedGold)
      this.wave = startAt
      this.highestCleared = startAt - 1
    }
    this.startWave()
  }

  /** Active Ascension challenge ids for this run. */
  ascensionMods: string[] = []
  doctrine: BuildDoctrineId | null = null
  /** Crown/essence multiplier from Ascension challenges. */
  ascensionRewardMult = 1

  private applyAscensionMods(previousMaxHp?: Big): void {
    this.ascensionMods = sanitizeAscensionMods(this.ascensionMods)
    this.ascensionRewardMult = ascensionRewardMult(this.ascensionMods)
    const before = previousMaxHp ?? this.stats.maxHp
    this.stats = applyAscensionToStats(this.stats, this.ascensionMods)
    const gained = this.stats.maxHp.minus(before)
    if (gained.gt(0)) this.castleHp = this.castleHp.plus(gained)
    this.castleHp = this.castleHp.min(this.stats.maxHp)
  }

  /** Remaining Second Wind revives this run. */
  revivesLeft = 0

  get luck(): number {
    return this.stats.luck
  }

  level(id: string): number {
    return this.levels[id] ?? 0
  }

  get tapOverride(): number | null {
    return this.overrides.tap ?? null
  }

  get critOverride(): number | null {
    return this.overrides.crit ?? null
  }

  liveTapsPerSecond(): number {
    const cutoff = this.elapsed - 1
    this.tapTimestamps = this.tapTimestamps.filter((t) => t > cutoff)
    return this.tapTimestamps.length
  }

  cost(id: string): Big | null {
    const def = upgradeById(id)
    const level = this.level(id)
    if (level >= def.maxLevel) return null
    return upgradeNodeCost(def, level, this.stats.costReduction)
  }

  requestHitstop(ms: number): void {
    if (ms > this.hitstopMs) this.hitstopMs = ms
  }

  setTimeScale(scale: number): void {
    this.timeScale = clamp(scale, 0.25, 4)
  }

  setGodMode(on: boolean): void {
    this.godMode = on
  }

  setTapOverride(value: number | null): void {
    this.overrides.tap = value
    this.recompute(this.stats.maxHp)
  }

  setCritOverride(value: number | null): void {
    this.overrides.crit = value
    this.recompute(this.stats.maxHp)
  }

  forceNextRelicDrop(): void {
    this.forcedDropNext = true
  }

  grantRelic(id: string): boolean {
    const def = relicById(id)
    if (!def) return false
    this.collectRelic(def.id)
    return true
  }

  collectRelic(id: string): { stacks: number; isNew: boolean } {
    const def = relicById(id)
    if (!def || this.phase === 'ended') return { stacks: 0, isNew: false }
    const existing = this.relics.find((r) => r.id === id)
    let stacks = 1
    let isNew = false
    if (existing) {
      if (existing.stacks < def.maxStacks) {
        existing.stacks += 1
      }
      stacks = existing.stacks
    } else {
      this.relics.push({ id, stacks: 1 })
      isNew = true
    }
    this.pendingRelicSplashes.push(id)
    this.recompute(this.stats.maxHp)
    this.bus.emit('onRelicPickedUp', { relicId: id, stacks, isNew })
    return { stacks, isNew }
  }

  consumePendingRelicSplashes(): string[] {
    const out = [...this.pendingRelicSplashes]
    this.pendingRelicSplashes = []
    return out
  }

  addGold(amount: number | Big): void {
    const val = Big.from(amount)
    this.gold = this.gold.plus(val)
    if (val.gt(0)) this.goldEarnedThisRun = this.goldEarnedThisRun.plus(val)
  }

  update(ms: number): void {
    if (this.paused || this.phase !== 'combat') return
    if (this.hitstopMs > 0) {
      this.hitstopMs -= ms
      if (this.hitstopMs > 0) return
      ms = -this.hitstopMs
      this.hitstopMs = 0
      if (ms <= 0) return
    }
    const dt = (ms / 1000) * this.timeScale
    if (dt <= 0) return
    this.elapsed += dt
    this.waveElapsed += dt
    if (this.warHornActive > 0) this.warHornActive = Math.max(0, this.warHornActive - dt)
    if (this.warHornCd > 0) this.warHornCd = Math.max(0, this.warHornCd - dt)
    this.tickRegen(dt)
    this.tickSpawns(dt)
    this.tickLightning(dt)
    this.tickTower(dt)
    this.tickEnemies(dt)
    this.compactEnemies()
    if (this.phase !== 'combat') return
    this.tickClear(dt)
  }

  /** Drop dead enemies in place (no per-tick array alloc). */
  private compactEnemies(): void {
    const list = this.enemies
    let write = 0
    for (let i = 0; i < list.length; i++) {
      const enemy = list[i]
      if (enemy.state === 'dead') continue
      if (write !== i) list[write] = enemy
      write += 1
    }
    if (write < list.length) list.length = write
  }

  nextRandom(): number {
    return this.rng()
  }

  spendGold(amount: Big): boolean {
    if (this.gold.lt(amount)) return false
    this.gold = this.gold.minus(amount)
    return true
  }

  recomputePublic(): void {
    this.recompute(this.stats.maxHp)
  }

  private runMods() {
    return {
      castleLevel: this.castleLevel,
      researchRanks: this.researchRanks,
      tavernSpy: this.tavernSpyState,
      envRanks: this.envRanks,
      wave: this.wave,
      doctrine: this.doctrine,
      tavernHasLoan: this.tavernDebt.gt(0),
      tavernGambles: this.tavernGamblesThisVisit,
      writs: this.writs,
    }
  }

  /** Sign a run-only Royal Writ intermission card (#10). */
  chooseWrit(id: RoyalWritId): boolean {
    if (this.writs.includes(id)) return false
    const def = writById(id)
    if (!def) return false
    if (def.goldCostFrac && def.goldCostFrac > 0) {
      const cost = this.gold.times(def.goldCostFrac).floor()
      this.gold = this.gold.minus(cost).max(0)
    }
    const prevMax = this.stats.maxHp
    this.writs.push(id)
    this.recompute(prevMax)
    return true
  }

  /** Commit to an exclusive mid-run build doctrine in the shop before its unlock wave. */
  chooseDoctrine(id: BuildDoctrineId): boolean {
    if (ascensionBlocksDoctrines(this.ascensionMods)) return false
    if (this.doctrine !== null || !isValidDoctrineId(id)) return false
    const def = doctrineById(id)
    if (!def || !doctrineAvailableAtWave(this.wave, def.unlockWave)) return false
    const previousMax = this.stats.maxHp
    this.doctrine = id
    this.recompute(previousMax)
    return true
  }

  exportRunState(): ActiveRunSnapshot {
    return {
      seed: this.seed,
      wave: this.wave,
      phase: this.phase === 'ended' ? 'intermission' : this.phase,
      gold: this.gold.toJSON(),
      goldEarnedThisRun: this.goldEarnedThisRun.toJSON(),
      castleHp: this.castleHp.toJSON(),
      levels: { ...this.levels },
      castleLevel: this.castleLevel,
      researchRanks: { ...this.researchRanks },
      pendingResearch: this.pendingResearch ? { ...this.pendingResearch } : null,
      envRanks: { ...this.envRanks },
      tavernDebt: this.tavernDebt.toJSON(),
      tavernLoanPrincipal: this.tavernLoanPrincipal.toJSON(),
      tavernLoanCap: this.tavernLoanCap.toJSON(),
      tavernLoanInterest: this.tavernLoanInterest,
      tavernLoanGraceWaves: this.tavernLoanGraceWaves,
      tavernLoanWavesOverdue: this.tavernLoanWavesOverdue,
      tavernLoanDefaulted: this.tavernLoanDefaulted,
      tavernSpyState: this.tavernSpyState,
      tavernGamblesThisVisit: this.tavernGamblesThisVisit,
      relics: this.relics.map((r) => ({ ...r })),
      kills: this.kills,
      bossKills: this.bossKills,
      highestCleared: this.highestCleared,
      revivesLeft: this.revivesLeft,
      gems: this.gems,
      warHornCd: round2(this.warHornCd),
      damageBySource: { ...this.damageBySource },
      relicDryWaves: this.relicDryWaves,
      envRerollSalt: this.envRerollSalt,
      ascensionMods: [...this.ascensionMods],
      doctrine: this.doctrine,
      writs: [...this.writs],
    }
  }

  static fromSnapshot(snapshot: ActiveRunSnapshot, options: RunOptions): RunSim {
    const sim = new RunSim({
      ...options,
      seed: snapshot.seed ?? options.seed ?? 1,
      ascensionMods: snapshot.ascensionMods ?? options.ascensionMods,
    })
    // Drop the constructor's fresh wave start — we rebuild from the snapshot below.
    sim.enemies = []
    sim.spawnQueue = []
    sim.waveStats = []
    sim.waveEnding = false
    sim.wave = Math.max(1, snapshot.wave)
    sim.gold = Big.fromJSON(snapshot.gold)
    sim.goldEarnedThisRun = Big.fromJSON(snapshot.goldEarnedThisRun ?? snapshot.gold)
    sim.levels = { ...snapshot.levels }
    sim.castleLevel = Math.max(0, snapshot.castleLevel)
    sim.researchRanks = sanitizeResearchRanks(snapshot.researchRanks)
    sim.pendingResearch = sanitizePendingResearch(snapshot.pendingResearch)
    sim.envRanks = { ...(snapshot.envRanks ?? {}) }
    sim.tavernDebt = Big.fromJSON(snapshot.tavernDebt)
    sim.tavernLoanPrincipal = snapshot.tavernLoanPrincipal !== undefined ? Big.fromJSON(snapshot.tavernLoanPrincipal) : sim.tavernDebt
    sim.tavernLoanCap = snapshot.tavernLoanCap !== undefined ? Big.fromJSON(snapshot.tavernLoanCap) : sim.tavernLoanPrincipal.times(TAVERN_LOAN_CAP_MULT).round()
    sim.tavernLoanInterest = snapshot.tavernLoanInterest ?? TAVERN_LOAN_INTEREST
    sim.tavernLoanGraceWaves = snapshot.tavernLoanGraceWaves ?? TAVERN_DEFAULT_WAVES
    sim.tavernLoanWavesOverdue = snapshot.tavernLoanWavesOverdue ?? 0
    sim.tavernLoanDefaulted = Boolean(snapshot.tavernLoanDefaulted)
    sim.tavernSpyState = snapshot.tavernSpyState ?? null
    sim.tavernGamblesThisVisit = Math.max(0, Math.floor(snapshot.tavernGamblesThisVisit ?? 0))
    sim.relics = Array.isArray(snapshot.relics) ? snapshot.relics.map((r) => ({ ...r })) : []
    sim.kills = snapshot.kills ?? 0
    sim.bossKills = snapshot.bossKills ?? 0
    sim.highestCleared = snapshot.highestCleared ?? Math.max(0, sim.wave - 1)
    sim.revivesLeft = snapshot.revivesLeft ?? sim.stats.revive
    sim.gems = Math.max(0, Math.floor(snapshot.gems ?? sim.gems))
    sim.warHornCd = Math.max(0, Number(snapshot.warHornCd) || 0)
    if (snapshot.damageBySource) {
      sim.damageBySource = {
        tap: Math.max(0, Number(snapshot.damageBySource.tap) || 0),
        crit: Math.max(0, Number(snapshot.damageBySource.crit) || 0),
        tower: Math.max(0, Number(snapshot.damageBySource.tower) || 0),
      }
    }
    sim.relicDryWaves = Math.max(0, Math.floor(snapshot.relicDryWaves ?? 0))
    sim.envRerollSalt = Math.max(0, Math.floor(snapshot.envRerollSalt ?? 0))
    sim.recompute(Big.fromJSON(snapshot.castleHp))
    // Quit copy promises "saved at the start of this wave" — restart combat, never gift a free shop.
    if (snapshot.phase === 'combat') {
      sim.startWave()
    } else if (snapshot.phase === 'recap') {
      sim.phase = 'recap'
    } else {
      sim.phase = 'intermission'
    }
    return sim
  }

  /** Effective War Horn duration (base + crown/shop ranks). */
  get warHornDuration(): number {
    return this.warHornBaseDuration + this.stats.hornDuration
  }

  /** Effective War Horn cooldown (base minus ranks, floor 12s). */
  get warHornMaxCd(): number {
    return Math.max(12, this.warHornBaseCd - this.stats.hornCooldown)
  }

  /** Rhythm Drum uptime from recent tap rate (60% at 5 tps → 100% at 20 tps). */
  comboUptime(): number {
    const tps = this.tapTimestamps.length
    if (tps <= 0 || this.stats.comboMax <= 0) return 0
    if (tps <= 5) return clamp((tps / 5) * 0.6, 0, 0.6)
    return clamp(0.6 + 0.4 * ((tps - 5) / 15), 0, 1)
  }

  private acceptPlayerTap(): boolean {
    const cutoff = this.elapsed - 1
    this.tapTimestamps = this.tapTimestamps.filter((t) => t > cutoff)
    if (this.tapTimestamps.length >= MAX_TAPS_PER_SECOND) return false
    this.tapTimestamps.push(this.elapsed)
    return true
  }

  noteTap(hit: boolean): void {
    if (this.phase !== 'combat') return
    if (!hit && !this.acceptPlayerTap()) return
    const stat = this.currentStat()
    if (!stat) return
    stat.taps += 1
    if (hit) stat.hits += 1
  }

  tap(uid: number): boolean {
    if (this.paused || this.phase !== 'combat') return false
    const enemy = this.enemies.find((candidate) => candidate.uid === uid && candidate.state !== 'dead')
    if (!enemy) return false
    if (!this.acceptPlayerTap()) return false
    const stat = this.currentStat()
    if (stat) {
      stat.taps += 1
      stat.hits += 1
    }

    const hexCount = this.enemies.filter((e) => e.state !== 'dead' && e.eliteRole === 'hex_curse').length
    const hexTapMult = Math.max(0.64, 1 - Math.min(3, hexCount) * 0.12)
    const hexCritSub = Math.min(0.18, hexCount * 0.06)
    const hornOn = this.warHornActive > 0
    const effCrit = Math.max(0, hornOn ? Math.min(1, this.stats.critChance + 0.5 - hexCritSub) : this.stats.critChance - hexCritSub)
    const crit = this.rng() < effCrit
    const hornMult = hornOn ? 2 * (1 + this.stats.hornPower) : 1
    let base = this.stats.tapDamage.times(hornMult * hexTapMult)
    const comboBonus = 1 + this.stats.comboMax * this.comboUptime()
    if (comboBonus > 1) base = base.times(comboBonus)
    if (enemy.boss) {
      base = base.plus(this.stats.bossTapFlat).times(this.stats.bossTapMult)
    }
    if (this.stats.executeShatter > 0 && enemy.hp.lte(enemy.maxHp.times(0.25))) {
      base = base.times(1 + this.stats.executeShatter)
    }
    if (this.stats.nestBurnAura > 0 && enemyById(enemy.defId).summoner) {
      base = base.times(1 + this.stats.nestBurnAura)
    }
    const mult = crit ? this.stats.critMult : 1
    const rawDamage = base.times(mult).max(1).round()
    let rawArmor = enemy.armor
    if (enemy.flying) {
      const raftBonus = this.enemies
        .filter((e) => e.state !== 'dead' && e.uid !== enemy.uid && e.flierArmorAura && Math.abs(e.x - enemy.x) <= 110)
        .reduce((m, e) => Math.max(m, e.flierArmorAura ?? 0), 0)
      rawArmor = Math.min(0.75, rawArmor + raftBonus)
    }
    if (enemy.moatThrives && this.stats.slowRadius > 0 && enemy.x <= CONTACT_X + this.stats.slowRadius) {
      rawArmor = Math.min(0.75, rawArmor + 0.25)
    }
    const effectiveArmor = rawArmor * (1 - this.stats.armorPierce)
    const damage = rawDamage.times(1 - effectiveArmor).max(1).round()
    this.applyHit(enemy, damage, crit, 'tap')
    if (enemy.defId === 'mirror_matriarch' && enemy.bossPhase === 1 && enemy.reflectFrac && !this.godMode && enemy.state !== 'dead') {
      const cap = this.stats.maxHp.times(0.04).max(1).round()
      const refl = damage.times(enemy.reflectFrac).max(1).round()
      const tick = refl.gt(cap) ? cap : refl
      this.castleHp = this.castleHp.minus(tick)
      const stat = this.currentStat()
      if (stat) stat.castleDamageTaken = stat.castleDamageTaken.plus(tick)
      this.bus.emit('onCastleDamaged', {
        damage: tick,
        hp: this.castleHp.max(0),
        maxHp: this.stats.maxHp,
        x: enemy.x,
        y: enemy.y,
        sourceId: enemy.defId,
      })
      if (this.castleHp.lte(0) && !this.tryRevive(enemy.x, enemy.y)) {
        this.castleHp = Big.zero
        this.endRun('death')
        return true
      }
    }

    // Multi-tap chance
    if (this.stats.multiTapChance > 0 && enemy.state !== 'dead' && this.rng() < this.stats.multiTapChance) {
      this.applyHit(enemy, damage, false, 'tap')
    }
    // Splash % to nearby living enemies
    if (this.stats.splashPct > 0) {
      const splashDmg = damage.times(this.stats.splashPct * economyJson.player.splash_crowd_factor).max(1).round()
      for (const other of this.enemies) {
        if (other.uid !== enemy.uid && other.state !== 'dead' && Math.abs(other.x - enemy.x) <= 56) {
          this.applyHit(other, splashDmg, false, 'tap')
        }
      }
    }
    return true
  }

  /** Auto-tap deals flat base tap damage only: no crits, no multi-tap. */
  autoTapFront(): boolean {
    if (this.paused || this.phase !== 'combat') return false
    let best: EnemyInst | null = null
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue
      if (!best || enemy.x < best.x) best = enemy
    }
    if (!best) return false
    const damage = this.stats.baseTapDamage.max(1).round()
    this.applyHit(best, damage, false, 'autoTap')
    return true
  }

  activateWarHorn(): boolean {
    if (this.paused || this.phase !== 'combat' || this.warHornCd > 0) return false
    if (this.bossKills < 1) return false
    if (ascensionBlocksHorn(this.ascensionMods)) return false
    if (this.elapsed < this.hornSilenceUntil) return false
    const duration = this.warHornDuration
    if (duration <= 0) return false
    this.warHornActive = duration
    this.warHornCd = this.warHornMaxCd
    this.bus.emit('onWarHorn', { duration })
    if (this.stats.hornEchoDmg > 0) {
      const echoDmg = this.stats.tapDamage.times(this.stats.hornEchoDmg).max(1).round()
      for (const enemy of [...this.enemies]) {
        if (enemy.state !== 'dead') this.applyHit(enemy, echoDmg, false, 'tap')
      }
    }
    if (this.stats.towerHornVolley > 0 && this.stats.towerDps > 0) {
      const front = this.enemies.filter((e) => e.state !== 'dead').sort((a, b) => a.x - b.x)[0]
      if (front) {
        const vDmg = Big.from(this.stats.towerDps * this.stats.towerHornVolley).max(1).round()
        this.applyHit(front, vDmg, false, 'tower')
      }
    }
    return true
  }

  get hornSilenced(): boolean {
    return this.elapsed < this.hornSilenceUntil
  }

  tapFront(): boolean {
    let best: EnemyInst | null = null
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue
      if (!best || enemy.x < best.x) best = enemy
    }
    return best ? this.tap(best.uid) : false
  }

  /** Shop opens only from the post-wave recap. Mid-wave buys stay refused. */
  openShop(): void {
    if (this.phase !== 'recap') return
    this.phase = 'intermission'
    this.tavernGamblesThisVisit = 0
  }

  buy(id: string, x = 0, y = 0): boolean {
    if (this.phase !== 'intermission') return false
    const def = upgradeById(id)
    if (!upgradeRequirementsMet(def, this.levels)) {
      this.bus.emit('onPurchaseDenied', { id, x, y })
      return false
    }
    const level = this.level(id)
    if (level >= def.maxLevel) {
      this.bus.emit('onPurchaseDenied', { id, x, y })
      return false
    }
    const cost = this.cost(id)
    if (!cost || this.gold.lt(cost)) {
      this.bus.emit('onPurchaseDenied', { id, x, y })
      return false
    }
    const previousMax = this.stats.maxHp
    this.gold = this.gold.minus(cost)
    this.levels[id] = level + 1
    this.recompute(previousMax)
    this.bus.emit('onPurchase', { kind: 'upgrade', id, cost, level: level + 1, x, y })
    return true
  }

  /** True when the shop is waiting on an exclusive Build Doctrine pick before the next wave. */
  needsDoctrinePick(): boolean {
    if (ascensionBlocksDoctrines(this.ascensionMods)) return false
    if (this.doctrine !== null) return false
    if (!doctrineAvailableAtWave(this.wave)) return false
    return doctrinesAvailableAtWave(this.wave).length > 0
  }

  beginNextWave(): void {
    if (this.phase !== 'intermission') return
    this.wave += 1
    this.startWave()
  }

  private settleTavernOnWaveEnd(): void {
    if (this.tavernSpyState) {
      this.tavernSpyState = null
      this.recompute(this.castleHp)
    }
    if (this.tavernDebt.gt(0)) {
      const cap = this.tavernLoanCap.gt(0)
        ? this.tavernLoanCap
        : (this.tavernLoanPrincipal.gt(0) ? this.tavernLoanPrincipal : this.tavernDebt).times(TAVERN_LOAN_CAP_MULT).round()
      this.tavernLoanCap = cap

      // Once debt reaches 250% of principal, garnish wave gold each wave until paid in full.
      if (this.tavernLoanDefaulted || this.tavernDebt.gte(cap)) {
        this.tavernLoanDefaulted = true
        const garnishBudget = this.gold.times(TAVERN_GARNISH_FRACTION).floor()
        const garnish = repayAmount(garnishBudget, this.tavernDebt)
        if (garnish.gt(0) && this.spendGold(garnish)) {
          this.tavernDebt = this.tavernDebt.minus(garnish)
        }
        if (this.tavernDebt.lte(0)) {
          this.tavernDebt = Big.zero
          this.tavernLoanPrincipal = Big.zero
          this.tavernLoanCap = Big.zero
          this.tavernLoanWavesOverdue = 0
          this.tavernLoanDefaulted = false
        }
      } else {
        // Otherwise loans are repaid manually by the player; interest accrues after grace up to the 250% cap.
        this.tavernLoanWavesOverdue += 1
        if (this.tavernLoanWavesOverdue > this.tavernLoanGraceWaves) {
          const nextDebt = this.tavernDebt.times(1 + this.tavernLoanInterest).round()
          this.tavernDebt = nextDebt.gte(cap) ? cap : nextDebt
          if (this.tavernDebt.gte(cap)) {
            this.tavernLoanDefaulted = true
          }
        }
      }
    }
  }

  /** Extra gems per 5th wave from Gem Mine / crown Weather Purse (gemBonus). */
  private gemMineBonus(): number {
    let bonus = 0
    for (const upgrade of UPGRADES) {
      const level = this.level(upgrade.id)
      if (level <= 0) continue
      for (const e of upgrade.effects) {
        if (e.kind === 'gemBonus') bonus += effectValue(e, level)
      }
    }
    for (const [id, rank] of Object.entries(this.metaRanks)) {
      if (!rank) continue
      const node = META_NODES.find((n) => n.id === id)
      if (!node) continue
      for (const e of node.effects) {
        if (e.kind === 'gemBonus') bonus += effectValue(e, rank)
      }
    }
    return Math.floor(bonus)
  }

  envLevel(id: string): number {
    return this.envRanks[id] ?? 0
  }

  envCost(id: string): number | null {
    const def = envEffectById(id)
    if (!def) return null
    const level = this.envLevel(id)
    return level >= def.maxLevel ? null : envCost(def, level)
  }

  /** Every 5 cleared waves, 3 seeded environmental effects are on offer (environmental_effects.json offer). Owned ones stay listed. */
  envOffer(): { block: number; offered: EnvironmentalEffectDef[]; nextAt: number; rerollCost: number } {
    const every = 5
    const block = Math.floor(this.highestCleared / every)
    const rng = mulberry32(hashSeed(this.seed, `env:${block}:${this.envRerollSalt}`))
    const pool = [...ENVIRONMENTAL_EFFECTS]
    const offered: EnvironmentalEffectDef[] = []
    while (offered.length < 3 && pool.length > 0) offered.push(pool.splice(Math.floor(rng() * pool.length), 1)[0])
    const rerollCost = Math.max(1, Math.floor(envEffectsJson.offer?.rerolls?.cost ?? 1))
    return {
      block,
      offered,
      nextAt: (block + 1) * every,
      rerollCost,
    }
  }

  /** Spend gems to reshuffle the current environment 3-pack (environmental_effects.json offer.rerolls). */
  rerollEnvOffer(): boolean {
    if (this.phase !== 'intermission') return false
    const offer = this.envOffer()
    if (offer.block <= 0) return false
    const cost = offer.rerollCost
    if (this.gems < cost) return false
    this.gems -= cost
    this.envRerollSalt += 1
    return true
  }

  /** Claim a completed Tavern Bounty for run-only gems & relic luck (#46, fails closed). */
  claimBounty(id: BountyId): boolean {
    const def = TAVERN_BOUNTIES.find((b) => b.id === id)
    if (!def) return false
    const runKills: Record<string, number> = {}
    for (const st of this.waveStats) {
      for (const [k, v] of Object.entries(st.killsByType)) runKills[k] = (runKills[k] ?? 0) + v
    }
    if (!canClaimBounty(def, runKills, this.claimedBounties)) return false
    this.claimedBounties.push(id)
    this.gems += def.rewardGems
    this.bountyLuckBonus += def.rewardLuck
    return true
  }

  buyEnv(id: string, x = 0, y = 0): boolean {
    if (ascensionBlocksEnv(this.ascensionMods)) return false
    if (this.phase !== 'intermission') return false
    const def = envEffectById(id)
    const cost = this.envCost(id)
    const offer = this.envOffer()
    const available = offer.block > 0 && (offer.offered.some((o) => o.id === id) || this.envLevel(id) > 0)
    if (!def || cost === null || !available || this.gems < cost) {
      this.bus.emit('onPurchaseDenied', { id, x, y })
      return false
    }
    const previousMax = this.stats.maxHp
    this.gems -= cost
    this.envRanks[id] = this.envLevel(id) + 1
    this.recompute(previousMax)
    this.bus.emit('onPurchase', { kind: 'upgrade', id, cost: Big.from(cost), level: this.envRanks[id], x, y })
    return true
  }

  /** Stats as they would be without one held relic (Relic Chamber live comparison). */
  statsWithout(relicId: string): Derived {
    const relics = this.relics.filter((r) => r.id !== relicId)
    return derive(this.metaRanks, this.levels, this.overrides, relics, this.runMods())
  }

  /** Castle art tier 0-9 from Stone Walls level (castle_tiers.png). */
  castleTier(): number {
    const def = UPGRADES.find((u) => u.id === 'cas_stone_walls')
    if (!def) return 0
    return Math.max(0, Math.min(9, Math.floor((this.level(def.id) / def.maxLevel) * 10)))
  }

  forfeit(): void {
    if (this.phase === 'ended') return
    this.endRun('forfeit')
  }

  /** QA: close the current wave without clear credit and open the shop. */
  skipWave(): void {
    if (this.phase !== 'combat') return
    this.markCurrent('skipped')
    this.enemies = []
    this.spawnQueue = []
    this.waveEnding = false
    this.settleTavernOnWaveEnd()
    this.phase = 'intermission'
    this.bus.emit('onWaveEnd', { wave: this.wave, skipped: true })
  }

  /** QA: start combat at wave n with a full gate. In-run upgrades stay. */
  jumpToWave(wave: number): void {
    if (this.phase === 'ended') return
    if (this.phase === 'combat') {
      this.markCurrent('skipped')
      this.settleTavernOnWaveEnd()
    }
    this.enemies = []
    this.spawnQueue = []
    this.waveEnding = false
    this.wave = Math.max(1, Math.floor(wave))
    this.castleHp = this.stats.maxHp
    this.phase = 'combat'
    this.startWave()
  }

  spawn(defId: string): void {
    if (this.phase === 'ended') return
    if (this.phase === 'intermission') this.phase = 'combat'
    const def = enemyById(defId)
    this.spawnEnemy(def, def.boss)
  }

  instakill(): void {
    for (const enemy of [...this.enemies]) {
      if (enemy.state !== 'dead') this.applyHit(enemy, enemy.hp.max(1).ceil(), false, 'tap')
    }
  }

  unlockUpgrades(): void {
    const previousMax = this.stats.maxHp
    for (const upgrade of UPGRADES) this.levels[upgrade.id] = upgrade.maxLevel
    this.recompute(previousMax)
  }

  resetUpgrades(): void {
    const previousMax = this.stats.maxHp
    this.levels = {}
    this.recompute(previousMax)
  }

  private recompute(previousMaxHp: Big): void {
    this.stats = derive(this.metaRanks, this.levels, this.overrides, this.relics, this.runMods())
    this.applyAscensionMods(previousMaxHp)
  }

  private startWave(): void {
    this.phase = 'combat'
    this.waveElapsed = 0
    this.waveEnding = false
    this.clearDelay = 0
    this.lightningT = this.stats.lightningInterval
    this.towerT = 1

    this.recompute(this.stats.maxHp)
    const waveRng = mulberry32(hashSeed(this.seed, `wave:${this.wave}`))
    const rawList = spawnList(this.wave, waveRng, {
      enemyCountMult: this.stats.enemyCountMult,
      shamanWeightMult: this.stats.shamanWeightMult,
      batWeightMult: this.stats.batWeightMult,
      moleWeightMult: this.stats.moleWeightMult,
      wardenWeightMult: this.stats.wardenWeightMult,
    })

    // Single wave-start relic roll (wave >= 10), plus guaranteed first-boss Relic on Wave 10
    const firstBossRelic = this.wave === 10 && this.relics.length === 0
    const force = this.forcedDropNext || firstBossRelic
    this.forcedDropNext = false
    const roll = rollWaveRelic(
      this.wave,
      this.stats.luck,
      this.relicRng,
      this.relics,
      this.luckMult,
      force,
      this.relicDryWaves,
    )
    const bossIndex = rawList.findIndex((entry) => enemyById(entry.id).boss)
    const priorityIndices =
      this.wave >= 25
        ? rawList
            .map((entry, i) => ({ i, d: enemyById(entry.id) }))
            .filter(({ d }) => d.elite || d.summoner)
            .map(({ i }) => i)
        : []
    const carrierIndex =
      (roll.relic || roll.fallbackGoldMult > 0) && rawList.length > 0
        ? firstBossRelic && bossIndex >= 0
          ? bossIndex
          : priorityIndices.length > 0
            ? priorityIndices[Math.floor(this.relicRng() * priorityIndices.length)]!
            : Math.floor(this.relicRng() * rawList.length)
        : -1

    if (this.wave >= 10) {
      if (roll.relic || roll.fallbackGoldMult > 0) this.relicDryWaves = 0
      else this.relicDryWaves += 1
    }

    this.activeBossOverlay = bossOverlayForWave(this.wave, this.seed)
    this.spawnQueue = rawList.map((entry, idx) => ({
      ...entry,
      relicId: idx === carrierIndex ? (roll.relic?.id ?? null) : null,
      relicFallbackGold: idx === carrierIndex ? roll.fallbackGoldMult : 0,
    }))
    if (this.activeBossOverlay?.escortIds?.length) {
      for (const eid of this.activeBossOverlay.escortIds) {
        this.spawnQueue.push({ id: eid, delay: 0.35, relicId: null, relicFallbackGold: 0 })
      }
    }
    this.waveTotalQueued = this.spawnQueue.length
    this.pendingWaveEvent = scriptedEventForWave(this.wave)
    this.waveEventTriggered = false
    this.warrantActive = false
    this.spawnWait = this.spawnQueue[0]?.delay ?? 0.5

    this.waveStats.push({
      wave: this.wave,
      outcome: 'in_progress',
      durationS: 0,
      killTimeS: 0,
      taps: 0,
      hits: 0,
      kills: 0,
      goldEarned: Big.zero,
      castleDamageTaken: Big.zero,
      killsByType: {},
    })
    this.bus.emit('onWaveStart', { wave: this.wave })
  }

  private currentStat(): WaveStat | null {
    return this.waveStats[this.waveStats.length - 1] ?? null
  }

  private markCurrent(outcome: WaveStat['outcome']): void {
    const stat = this.currentStat()
    if (!stat || stat.outcome !== 'in_progress') return
    stat.outcome = outcome
    stat.durationS = round2(this.waveElapsed)
  }

  private tickRegen(dt: number): void {
    if (this.stats.regen <= 0 || this.castleHp.lte(0) || this.castleHp.gte(this.stats.maxHp)) return
    this.castleHp = this.castleHp.plus(this.stats.regen * dt).min(this.stats.maxHp)
  }

  private tickSpawns(dt: number): void {
    this.spawnWait -= dt
    while (this.spawnQueue.length > 0 && this.spawnWait <= 0) {
      const next = this.spawnQueue.shift()!
      const def = enemyById(next.id)
      this.spawnEnemy(def, def.boss, next.relicId, next.relicFallbackGold)
      this.spawnWait += next.delay
    }
    if (
      !this.waveEventTriggered &&
      this.pendingWaveEvent &&
      this.waveTotalQueued > 0 &&
      this.spawnQueue.length / this.waveTotalQueued <= this.pendingWaveEvent.trigger_remaining_frac
    ) {
      const ev = this.pendingWaveEvent
      this.waveEventTriggered = true
      const injected: QueuedSpawn[] = ev.spawns.map((id: string, i: number) => ({
        id,
        delay: i === 0 ? 0.12 : 0.22,
        relicId: null,
        relicFallbackGold: 0,
      }))
      this.spawnQueue = [...injected, ...this.spawnQueue]
      this.spawnWait = Math.min(this.spawnWait, 0.12)
      this.bus.emit('onWaveEvent', { id: ev.id, label: ev.label, wave: this.wave, count: ev.spawns.length })
    }
  }

  private spawnEnemy(
    def: EnemyDef,
    boss: boolean,
    carryingRelicId: string | null = null,
    carryingRelicFallbackGold = 0,
  ): EnemyInst {
    const extra = def.size === 'boss' ? 20 : def.size === 'elite' ? 8 : 0
    const lane = (this.uid % 5) - 2
    const enemy: EnemyInst = {
      uid: this.uid++,
      defId: def.id,
      maxHp: waveHp(def.hp, this.wave).times(this.stats.enemyHpMult * (boss ? ascensionBossHpMult(this.ascensionMods) : 1)).max(1).round(),
      hp: Big.zero,
      x: SPAWN_X + (this.uid % 3) * 6,
      y: GROUND_Y - def.hover + (def.hover > 0 ? lane : Math.max(-2, lane)),
      speed: Math.round(def.speed * this.stats.enemySpeedMult),
      damage: waveDamage(def.damage, this.wave),
      gold: waveKillGold(def.gold, this.wave),
      armor: def.armor,
      flying: def.flying,
      explodesOnContact: def.explodesOnContact,
      attackInterval: def.attackInterval,
      attackT: 0.45,
      stopX: CONTACT_X + extra,
      slowResist: def.slowResist,
      boss,
      siegeStacks: 0,
      carryingRelicId,
      carryingRelicFallbackGold,
      abilityT:
        def.id === 'mushroom_shaman'
          ? 4.2
          : def.summoner
            ? 4.8
            : def.eliteRole === 'regen_shield'
              ? 4.5
              : boss
                ? def.id === 'dread_colossus'
                  ? 7.5
                  : 7.0
                : undefined,
      bossPhase: def.id === 'dread_colossus' || def.id === 'mirror_matriarch' ? 1 : undefined,
      reflectFrac: def.reflectFrac,
      headSplitsLeft: def.headSplitThresholds ? [...def.headSplitThresholds] : undefined,
      warrantT: def.warrantSec,
      lifestealOnHit: def.lifestealOnHit,
      flierArmorAura: def.flierArmorAura,
      moatThrives: def.moatThrives,
      summonsLeft: def.summoner ? 3 : undefined,
      eliteRole: def.eliteRole,
      state: 'walk',
    }
    enemy.hp = enemy.maxHp
    if (def.shieldFrac && def.shieldFrac > 0) {
      const sh = enemy.maxHp.times(def.shieldFrac).max(1).round()
      enemy.shieldHp = sh
      enemy.maxShieldHp = sh
    }
    this.enemies.push(enemy)
    return enemy
  }

  /** Inject a live mid-wave add without disturbing wave-clear accounting or relic carriers. */
  private spawnMidWaveAdd(defId: string, x: number, y: number, hpMult = 0.72, goldMult = 0.25): EnemyInst {
    const def = enemyById(defId)
    const add = this.spawnEnemy(def, false, null, 0)
    add.x = Math.max(CONTACT_X + 52, Math.min(SPAWN_X, x))
    add.y = y
    add.maxHp = add.maxHp.times(hpMult).max(1).round()
    add.hp = add.maxHp
    add.gold = add.gold.times(goldMult).max(1).round()
    add.isSummonedAdd = true
    return add
  }

  private tickLightning(dt: number): void {
    if (this.stats.lightningInterval <= 0 || this.stats.lightningDamage.lte(0)) return
    this.lightningT -= dt
    if (this.lightningT > 0) return
    this.lightningT = this.stats.lightningInterval
    let living = 0
    for (const enemy of this.enemies) {
      if (enemy.state !== 'dead') living += 1
    }
    if (living === 0) return
    let pick = Math.floor(this.rng() * living)
    let target: EnemyInst | null = null
    for (const enemy of this.enemies) {
      if (enemy.state === 'dead') continue
      if (pick === 0) {
        target = enemy
        break
      }
      pick -= 1
    }
    if (!target) return
    const damage = this.stats.lightningDamage.max(1).round()
    this.applyHit(target, damage, false, 'lightning')
  }

  private tickTower(dt: number): void {
    if (this.stats.towerDps <= 0) return
    this.towerT -= dt
    if (this.towerT > 0) return
    this.towerT = 1
    let front: EnemyInst | null = null
    for (const e of this.enemies) {
      if (e.state !== 'dead' && (!front || e.x < front.x)) front = e
    }
    if (!front) return
    const mult = front.flying ? this.stats.flyingMult : 1
    const dmg = Big.from(this.stats.towerDps * mult).max(1).round()
    this.applyHit(front, dmg, false, 'tower')
  }

  private tickEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      if (this.phase !== 'combat') return
      if (enemy.state === 'dead') continue
      if (enemy.abilityT !== undefined) {
        enemy.abilityT -= dt
        if (enemy.abilityT <= 0) {
          if (enemy.defId === 'mushroom_shaman') {
            enemy.abilityT = 4.5
            let healed = 0
            for (const ally of this.enemies) {
              if (ally.state === 'dead' || ally.uid === enemy.uid) continue
              if (ally.x > CONTACT_X + 180 && Math.abs(ally.x - enemy.x) <= 85 && ally.hp.lt(ally.maxHp)) {
                const amt = ally.maxHp.times(0.015).max(1).round()
                ally.hp = ally.hp.plus(amt).min(ally.maxHp)
                healed += 1
              }
            }
            if (healed > 0) this.bus.emit('onShamanHeal', { x: enemy.x, y: enemy.y, healed })
          } else if (enemy.summonsLeft !== undefined && enemy.summonsLeft > 0) {
            const def = enemyById(enemy.defId)
            if (def.summoner) {
              enemy.abilityT = 4.8
              if (enemy.x < SPAWN_X - 8) {
                enemy.summonsLeft -= 1
                const dy = (enemy.summonsLeft % 2 === 0 ? 1 : -1) * 4
                const addId = def.summonAddId ?? 'goblin_sprinter'
                this.spawnMidWaveAdd(addId, enemy.x - 10, enemy.y + dy)
                this.bus.emit('onEnemySummon', {
                  defId: enemy.defId,
                  addId,
                  x: enemy.x,
                  y: enemy.y,
                  count: 1,
                })
              }
            }
          } else if (enemy.eliteRole === 'regen_shield') {
            enemy.abilityT = 4.5
            if (enemy.hp.lt(enemy.maxHp)) {
              const healAmt = enemy.maxHp.times(0.045).max(1).round()
              enemy.hp = enemy.hp.plus(healAmt).min(enemy.maxHp)
              this.bus.emit('onEliteRegen', { defId: enemy.defId, x: enemy.x, y: enemy.y, amount: healAmt })
            }
          } else if (enemy.defId === 'dread_colossus') {
            const lateScale = this.wave > 60 ? 0.78 : 1
            if (enemy.bossPhase === 2) {
              enemy.abilityT = Number((7.5 * lateScale).toFixed(2))
              if (ascensionBlocksHorn(this.ascensionMods)) {
                enemy.buffSpeedMult = 1.15
                enemy.buffSpeedUntil = this.elapsed + 2.2
              } else {
                this.warHornActive = 0
                this.hornSilenceUntil = Math.max(this.hornSilenceUntil, this.elapsed + 2.5)
              }
              this.bus.emit('onBossSpecial', {
                defId: enemy.defId,
                x: enemy.x,
                y: enemy.y,
                kind: 'colossus_slam',
              })
              if (!this.godMode) {
                const slam = enemy.damage.times(1.45).times(1 - this.stats.armor).max(1).round()
                this.castleHp = this.castleHp.minus(slam)
                const stat = this.currentStat()
                if (stat) stat.castleDamageTaken = stat.castleDamageTaken.plus(slam)
                this.bus.emit('onCastleDamaged', {
                  damage: slam,
                  hp: this.castleHp.max(0),
                  maxHp: this.stats.maxHp,
                  x: enemy.x,
                  y: enemy.y,
                  sourceId: enemy.defId,
                })
                if (this.castleHp.lte(0) && !this.tryRevive(enemy.x, enemy.y)) {
                  this.castleHp = Big.zero
                  this.endRun('death')
                  return
                }
              }
            } else {
              enemy.abilityT = 8.0
              if (enemy.maxShieldHp && enemy.shieldHp && enemy.shieldHp.gt(0)) {
                const recharge = enemy.maxShieldHp.times(0.15).max(1).round()
                enemy.shieldHp = enemy.shieldHp.plus(recharge).min(enemy.maxShieldHp)
              }
              this.bus.emit('onBossSpecial', {
                defId: enemy.defId,
                x: enemy.x,
                y: enemy.y,
                kind: 'slam',
              })
            }
          } else if (enemy.boss) {
            enemy.abilityT = this.wave > 60 ? 6.6 : 8.5
            const kind: BossSpecialKind =
              enemy.defId === 'goblin_king' ? 'rally' : enemy.defId === 'wraith_queen' ? 'silence' : 'slam'
            if (kind === 'rally') {
              // Goblin King: whip nearby allies into a speed spike for a few seconds.
              for (const ally of this.enemies) {
                if (ally.state === 'dead' || ally.uid === enemy.uid || ally.boss) continue
                if (Math.abs(ally.x - enemy.x) <= 140) {
                  ally.buffSpeedMult = 1.45
                  ally.buffSpeedUntil = this.elapsed + 3.2
                }
              }
            } else if (kind === 'silence') {
              // Wraith Queen: snuff War Horn & mute Q (if Horn is already muted by Ascension, convert into a brief haste pulse).
              if (ascensionBlocksHorn(this.ascensionMods)) {
                enemy.buffSpeedMult = 1.15
                enemy.buffSpeedUntil = this.elapsed + 2.4
              } else {
                this.warHornActive = 0
                this.hornSilenceUntil = this.elapsed + 4.5
                this.warHornCd = Math.max(this.warHornCd, 3)
              }
            } else {
              // Siege Troll slam: gate smash + brief charge toward the wall.
              enemy.buffSpeedMult = 2.2
              enemy.buffSpeedUntil = this.elapsed + 1.4
              if (!this.godMode) {
                const slam = enemy.damage.times(1.6).times(1 - this.stats.armor).max(1).round()
                this.castleHp = this.castleHp.minus(slam)
                const stat = this.currentStat()
                if (stat) stat.castleDamageTaken = stat.castleDamageTaken.plus(slam)
                this.bus.emit('onCastleDamaged', {
                  damage: slam,
                  hp: this.castleHp.max(0),
                  maxHp: this.stats.maxHp,
                  x: enemy.x,
                  y: enemy.y,
                  sourceId: enemy.defId,
                })
                if (this.castleHp.lte(0) && !this.tryRevive(enemy.x, enemy.y)) {
                  this.castleHp = Big.zero
                  this.endRun('death')
                  return
                }
              }
            }
            this.bus.emit('onBossSpecial', {
              defId: enemy.defId,
              x: enemy.x,
              y: enemy.y,
              kind,
            })
          }
        }
      }
      if (enemy.buffSpeedUntil !== undefined && this.elapsed >= enemy.buffSpeedUntil) {
        enemy.buffSpeedMult = undefined
        enemy.buffSpeedUntil = undefined
      }
      if (enemy.warrantT !== undefined && enemy.warrantT > 0) {
        enemy.warrantT -= dt
        if (enemy.warrantT <= 0) {
          enemy.warrantT = 0
          this.warrantActive = true
          this.bus.emit('onBossSpecial', {
            defId: enemy.defId,
            x: enemy.x,
            y: enemy.y,
            kind: 'warrant_expired',
          })
        }
      }
      if (enemy.x > enemy.stopX) {
        const inZone = this.stats.slowRadius > 0 && enemy.x <= CONTACT_X + this.stats.slowRadius
        const mul =
          enemy.moatThrives && inZone
            ? 1.35
            : slowMultiplier(enemy.slowResist, this.stats.globalSlow, this.stats.zoneSlow, inZone)
        const haste =
          (enemy.buffSpeedMult && enemy.buffSpeedUntil && this.elapsed < enemy.buffSpeedUntil ? enemy.buffSpeedMult : 1) *
          (this.warrantActive ? 1.2 : 1)
        const chill = enemy.chillSlow && enemy.chillUntil && this.elapsed < enemy.chillUntil ? Math.max(0.25, 1 - enemy.chillSlow * (1 - enemy.slowResist)) : 1
        enemy.x -= enemy.speed * mul * haste * chill * dt
        if (!enemy.flying && this.stats.moatDps > 0 && inZone) {
          enemy.moatAcc = (enemy.moatAcc ?? 0) + this.stats.moatDps * dt
          if (enemy.moatAcc >= 1) {
            const dealt = Math.floor(enemy.moatAcc)
            enemy.moatAcc -= dealt
            const moatDmg = Big.from(dealt)
            if (enemy.hp.lte(moatDmg)) {
              this.applyHit(enemy, moatDmg, false, 'tower')
              continue
            }
            enemy.hp = enemy.hp.minus(moatDmg)
            this.damageBySource.tower += dealt
          }
        }
        if (enemy.x <= enemy.stopX) {
          enemy.x = enemy.stopX
          enemy.state = 'attack'
          enemy.attackT = 0.42
        }
      } else {
        enemy.attackT -= dt
        if (enemy.attackT <= 0) {
          enemy.attackT = enemy.attackInterval
          this.damageCastle(enemy)
          if (enemy.explodesOnContact) {
            // Sacrifice without kill rewards (intentional — don't farm gold from gate detonations).
            enemy.hp = Big.zero
            enemy.state = 'dead'
            enemy.siegeStacks = 0
          }
        }
      }
    }
  }

  private tickClear(dt: number): void {
    const living = this.enemies.some((enemy) => enemy.state !== 'dead')
    if (!this.waveEnding && this.spawnQueue.length === 0 && !living) {
      this.waveEnding = true
      this.clearDelay = 0.4
    }
    if (!this.waveEnding) return
    this.clearDelay -= dt
    if (this.clearDelay <= 0) this.completeWave()
  }

  private completeWave(): void {
    if (this.phase !== 'combat') return
    this.markCurrent('cleared')
    this.highestCleared = Math.max(this.highestCleared, this.wave)
    const bonus = waveClearBonusGold(this.wave)
      .plus(this.stats.waveGoldFlat)
      .times(this.stats.goldMult * (this.activeBossOverlay?.clearBonusMult ?? 1))
      .max(0)
      .round()
    if (bonus.gt(0)) this.addGold(bonus)
    // Royal Treasury: interest on banked gold, capped at the wave-clear bonus.
    if (this.stats.interest > 0 && this.gold.gt(0)) {
      const interestPay = this.gold.times(this.stats.interest).round()
      const capped = interestPay.gt(bonus) ? bonus : interestPay
      if (capped.gt(0)) this.addGold(capped)
    }
    if (this.wave % 5 === 0) {
      this.gems += economyJson.waves.gems.per_fifth_wave + this.gemMineBonus()
      this.envRerollSalt = 0
    }
    this.settleTavernOnWaveEnd()
    const priorStudy = this.pendingResearch
    const study = tickPendingResearch(this)
    if (study.completed) {
      const rank = this.researchRanks[study.completed.id] ?? 0
      this.bus.emit('onResearch', {
        id: study.completed.id,
        rank,
        cost: Big.fromJSON(priorStudy?.cost ?? 0),
        pending: false,
        wavesLeft: 0,
      })
    }
    this.phase = 'recap'
    this.bus.emit('onWaveEnd', { wave: this.wave })
  }

  /** 0–1 clear progress for the in-wave HUD bar (queue + living enemies). */
  waveClearProgress(): number {
    const living = this.enemies.reduce((n, e) => (e.state === 'dead' ? n : n + 1), 0)
    const left = this.spawnQueue.length + living
    const total = Math.max(this.waveTotalQueued, left, 1)
    return Math.max(0, Math.min(1, 1 - left / total))
  }

  private damageCastle(enemy: EnemyInst): void {
    if (this.godMode || this.phase !== 'combat') return
    const rage = economyJson.waves.siegeRage
    const stackMult = 1 + rage.perHit * Math.min(enemy.siegeStacks, rage.maxStacks)
    enemy.siegeStacks = Math.min(rage.maxStacks, enemy.siegeStacks + 1)

    let raw = enemy.damage.times(stackMult)
    if (enemy.explodesOnContact) {
      raw = raw.times(1 - this.stats.bombResist)
    }
    const dealt = raw.times(1 - this.stats.armor).max(1).round()
    this.castleHp = this.castleHp.minus(dealt)
    const stat = this.currentStat()
    if (stat) stat.castleDamageTaken = stat.castleDamageTaken.plus(dealt)
    if (enemy.lifestealOnHit && enemy.lifestealOnHit > 0) {
      let healed = 0
      for (const ally of this.enemies) {
        if (ally.state === 'dead') continue
        if (ally.uid === enemy.uid || Math.abs(ally.x - enemy.x) <= 75) {
          if (ally.hp.lt(ally.maxHp)) {
            const amt = ally.maxHp.times(enemy.lifestealOnHit).max(1).round()
            ally.hp = ally.hp.plus(amt).min(ally.maxHp)
            healed += 1
          }
        }
      }
      if (healed > 0) this.bus.emit('onShamanHeal', { x: enemy.x, y: enemy.y, healed })
    }
    this.bus.emit('onCastleDamaged', {
      damage: dealt,
      hp: this.castleHp.max(0),
      maxHp: this.stats.maxHp,
      x: enemy.x,
      y: enemy.y,
      sourceId: enemy.defId,
    })
    if (this.castleHp.lte(0)) {
      if (this.tryRevive(enemy.x, enemy.y)) return
      this.castleHp = Big.zero
      this.endRun('death')
    }
  }

  /** Second Wind / Aegis: refill a fraction of HP, knock enemies back a step, emit ceremony. */
  private tryRevive(x: number, y: number): boolean {
    if (this.revivesLeft <= 0) return false
    this.revivesLeft -= 1
    this.castleHp = this.stats.maxHp.times(REVIVE_HP_FRAC).max(1).round()
    for (const e of this.enemies) {
      if (e.state === 'dead') continue
      e.x = Math.min(SPAWN_X - 8, e.x + 28)
      if (e.state === 'attack') {
        e.state = 'walk'
        e.attackT = 0.42
      }
    }
    this.bus.emit('onRevive', {
      x,
      y,
      hp: this.castleHp,
      maxHp: this.stats.maxHp,
      revivesLeft: this.revivesLeft,
    })
    return true
  }

  private applyHit(enemy: EnemyInst, damage: Big, crit: boolean, source: HitSource): void {
    if (enemy.state === 'dead' || this.phase === 'ended') return
    const dNum = safeBigToNum(damage)
    if (source === 'tower' || source === 'lightning') this.damageBySource.tower += dNum
    else if (crit) this.damageBySource.crit += dNum
    else this.damageBySource.tap += dNum
    const payload = {
      uid: enemy.uid,
      defId: enemy.defId,
      x: enemy.x,
      y: enemy.y,
      damage,
      crit,
      source,
      isBoss: enemy.boss,
    }

    if (enemy.shieldHp && enemy.shieldHp.gt(0)) {
      const shieldMult = 1 + this.stats.armorPierce * 0.75
      const shieldDmg = damage.times(shieldMult).max(1).round()
      if (enemy.shieldHp.gt(shieldDmg)) {
        enemy.shieldHp = enemy.shieldHp.minus(shieldDmg)
        this.bus.emit('onHit', payload)
        if (crit) this.bus.emit('onCrit', payload)
        return
      }
      // Shield shatters -> Phase 2 split: spawn 2 escorts and carry overflow into HP.
      const overflow = damage.minus(enemy.shieldHp.div(shieldMult)).max(0).round()
      enemy.shieldHp = Big.zero
      enemy.bossPhase = 2
      enemy.abilityT = Math.min(enemy.abilityT ?? 7.5, 4.5)
      this.spawnMidWaveAdd('goblin_shieldbearer', enemy.x - 18, enemy.y - 3, 0.85, 0.3)
      this.spawnMidWaveAdd('goblin_sprinter', enemy.x + 14, enemy.y + 3, 0.85, 0.3)
      this.bus.emit('onBossSpecial', {
        defId: enemy.defId,
        x: enemy.x,
        y: enemy.y,
        kind: 'shield_break',
      })
      if (overflow.gt(0)) enemy.hp = enemy.hp.minus(overflow)
      if (this.stats.bossPhaseShatter > 0 && enemy.hp.gt(0)) {
        enemy.hp = enemy.hp.minus(this.stats.tapDamage.times(this.stats.bossPhaseShatter).max(1).round()).max(1)
      }
    } else {
      enemy.hp = enemy.hp.minus(damage)
    }

    // Mirror Matriarch shared-HP clone propagation
    if (enemy.sharedHpUid !== undefined) {
      const parent = this.enemies.find((e) => e.uid === enemy.sharedHpUid && e.state !== 'dead')
      if (parent) {
        parent.hp = parent.hp.minus(damage.times(0.5).max(1).round()).max(1)
      }
    }

    // Mirror Matriarch Phase 1 -> Phase 2 clone split at <= 50% HP
    if (
      enemy.defId === 'mirror_matriarch' &&
      enemy.bossPhase === 1 &&
      enemy.hp.gt(0) &&
      enemy.hp.lte(enemy.maxHp.times(0.5))
    ) {
      enemy.bossPhase = 2
      enemy.reflectFrac = 0
      const clone = this.spawnMidWaveAdd('mirror_matriarch', enemy.x - 22, enemy.y + 4, 0.32, 0.2)
      clone.boss = false
      clone.bossPhase = 2
      clone.reflectFrac = 0
      clone.sharedHpUid = enemy.uid
      this.bus.emit('onBossSpecial', {
        defId: enemy.defId,
        x: enemy.x,
        y: enemy.y,
        kind: 'mirror_clone',
      })
    }

    // Siege Hydra head-split at HP thresholds (65%, 35%)
    if (enemy.headSplitsLeft && enemy.headSplitsLeft.length > 0 && enemy.hp.gt(0)) {
      const ratio = enemy.maxHp.gt(0) ? enemy.hp.div(enemy.maxHp).toNumber() : 0
      while (enemy.headSplitsLeft.length > 0 && ratio <= enemy.headSplitsLeft[0]!) {
        enemy.headSplitsLeft.shift()
        this.spawnMidWaveAdd('ogre_brute', enemy.x - 16, enemy.y + (enemy.headSplitsLeft.length % 2 === 0 ? -4 : 4), 0.75, 0.35)
        this.bus.emit('onBossSpecial', {
          defId: enemy.defId,
          x: enemy.x,
          y: enemy.y,
          kind: 'hydra_split',
        })
      }
    }

    // Frenzy Raider enrage below 50% HP, and Post-W60 boss enrage below 40% HP
    if (
      enemy.eliteRole === 'enrage' &&
      !enemy.enraged &&
      enemy.hp.gt(0) &&
      enemy.hp.lte(enemy.maxHp.times(0.5))
    ) {
      enemy.enraged = true
      enemy.speed = Math.round(enemy.speed * 1.55)
      enemy.attackInterval = Math.max(0.45, Number((enemy.attackInterval * 0.72).toFixed(2)))
    } else if (
      enemy.boss &&
      this.wave > 60 &&
      !enemy.enraged &&
      enemy.hp.gt(0) &&
      enemy.hp.lte(enemy.maxHp.times(0.4))
    ) {
      enemy.enraged = true
      enemy.speed = Math.round(enemy.speed * 1.25)
      enemy.damage = enemy.damage.times(1.2).max(1).round()
    }

    this.bus.emit('onHit', payload)
    if (crit) {
      this.bus.emit('onCrit', payload)
      if (this.stats.critSlowAura > 0) {
        for (const other of this.enemies) {
          if (other.state !== 'dead' && Math.abs(other.x - enemy.x) <= 90) {
            other.chillSlow = this.stats.critSlowAura
            other.chillUntil = this.elapsed + 2.2
          }
        }
      }
    }
    if (enemy.hp.gt(0)) return
    enemy.hp = Big.zero
    enemy.siegeStacks = 0
    enemy.state = 'dead'

    const overlayGold = this.activeBossOverlay?.killGoldMult ?? 1
    let gold = enemy.gold.plus(this.stats.goldFlat).times(this.stats.goldMult * (this.warrantActive ? 0.7 : 1) * overlayGold).max(1).round()
    if (enemy.carryingRelicFallbackGold > 0) {
      gold = gold.times(enemy.carryingRelicFallbackGold)
    }
    if (this.stats.onKillGoldPulse > 0 && this.rng() < 0.25) {
      gold = gold.plus(gold.times(this.stats.onKillGoldPulse).max(1).round())
    }
    this.addGold(gold)
    this.kills += 1
    if (enemy.boss) {
      this.bossKills += 1
      this.gems += economyJson.waves.gems.per_boss
    }

    const stat = this.currentStat()
    if (stat) {
      stat.goldEarned = stat.goldEarned.plus(gold)
      stat.kills += 1
      stat.killsByType[enemy.defId] = (stat.killsByType[enemy.defId] ?? 0) + 1
      stat.killTimeS = round2(this.waveElapsed)
    }
    this.bus.emit('onKill', { ...payload, gold })

    if (enemy.carryingRelicId) {
      this.bus.emit('onRelicDropped', {
        relicId: enemy.carryingRelicId,
        x: enemy.x,
        y: enemy.y,
      })
    }
  }

  private endRun(reason: 'death' | 'forfeit'): void {
    if (this.phase === 'ended') return
    if (this.phase === 'combat') this.markCurrent('failed')
    this.settleTavernOnWaveEnd()
    let crowns = crownsFor({
      clearedWaves: this.highestCleared,
      bosses: this.bossKills,
      crownMult: this.stats.crownMult * this.ascensionRewardMult,
    })
    crowns = applyUnpaidLoanCrownCut(crowns, this.tavernDebt, this.goldEarnedThisRun)

    // Held relics dissolve on loss/forfeit
    this.relics = []
    this.pendingRelicSplashes = []
    this.researchRanks = {}
    this.pendingResearch = null
    this.tavernDebt = Big.zero
    this.tavernLoanPrincipal = Big.zero
    this.tavernLoanCap = Big.zero
    this.tavernLoanDefaulted = false
    this.tavernSpyState = null

    this.phase = 'ended'
    this.result = {
      reason,
      wave: this.wave,
      cleared: this.highestCleared,
      crowns,
      kills: this.kills,
      bosses: this.bossKills,
      combatSeconds: round2(this.elapsed),
      damageBreakdown: {
        tap: Math.round(this.damageBySource.tap),
        crit: Math.round(this.damageBySource.crit),
        tower: Math.round(this.damageBySource.tower),
      },
    }
    this.bus.emit('onRunEnd', this.result)
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}
