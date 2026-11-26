import {
  GOLD_GROWTH,
  clamp,
  crownsFor,
  scaled,
  slowMultiplier,
  upgradeCost,
} from '../balance'
import { Big } from '../num/Big'
import { CONTACT_X, GROUND_Y, SPAWN_X } from '../data/layout'
import { enemyById, type EnemyDef } from '../data/enemies'
import { upgradeById, UPGRADES } from '../data/upgrades'
import { EventBus } from '../events/bus'
import type { GameEventMap, HitSource } from '../events/types'
import { rollRelicDrop, type HeldRelic } from '../data/relics'
import { damageMultiplier, hpMultiplier } from '../../modules/waveScaling'
import { spawnList } from '../data/waves'
import { derive, type Derived, type Ranks, type StatOverrides } from './derive'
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
  attackInterval: number
  attackT: number
  stopX: number
  slowResist: number
  boss: boolean
  state: 'walk' | 'attack' | 'dead'
}

export type RunOptions = {
  bus: EventBus<GameEventMap>
  metaRanks?: Ranks
  rng?: () => number
}

export class RunSim {
  readonly bus: EventBus<GameEventMap>
  readonly metaRanks: Ranks
  private rng: () => number
  private uid = 1
  private levels: Ranks = {}
  private overrides: StatOverrides = {}
  private spawnQueue: { id: string; delay: number }[] = []
  private spawnWait = 0
  private waveEnding = false
  private clearDelay = 0
  private lightningT = 0

  phase: 'combat' | 'recap' | 'intermission' | 'ended' = 'combat'
  wave = 1
  gold = Big.zero
  kills = 0
  bossKills = 0
  highestCleared = 0
  elapsed = 0
  waveElapsed = 0
  castleHp = Big.zero
  stats: Derived
  enemies: EnemyInst[] = []
  waveStats: WaveStat[] = []
  result: RunResult | null = null
  /** Run-only relics. Phase 2 fills the catalog and this luck roll. */
  relics: HeldRelic[] = []
  luck = 0
  castleLevel = 0
  researchRanks: Record<string, number> = {}
  tavernDebt = Big.zero
  godMode = false
  timeScale = 1
  paused = false
  hitstopMs = 0

  constructor(options: RunOptions) {
    this.bus = options.bus
    this.metaRanks = { ...(options.metaRanks ?? {}) }
    this.rng = options.rng ?? mulberry32(1)
    this.stats = derive(this.metaRanks, this.levels, this.overrides, this.relics, this.runMods())
    this.castleHp = this.stats.maxHp
    this.startWave()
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

  cost(id: string): Big | null {
    const def = upgradeById(id)
    const level = this.level(id)
    if (level >= def.maxLevel) return null
    return upgradeCost(def.baseCost, def.growth, level)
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

  addGold(amount: number | Big): void {
    this.gold = this.gold.plus(amount)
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
    this.tickRegen(dt)
    this.tickSpawns(dt)
    this.tickLightning(dt)
    this.tickEnemies(dt)
    this.enemies = this.enemies.filter((enemy) => enemy.state !== 'dead')
    if (this.phase !== 'combat') return
    this.tickClear(dt)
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

  private runMods(): { castleLevel: number; researchRanks: Record<string, number> } {
    return { castleLevel: this.castleLevel, researchRanks: this.researchRanks }
  }

  noteTap(hit: boolean): void {
    if (this.phase !== 'combat') return
    const stat = this.currentStat()
    if (!stat) return
    stat.taps += 1
    if (hit) stat.hits += 1
  }

  tap(uid: number): boolean {
    if (this.paused || this.phase !== 'combat') return false
    const enemy = this.enemies.find((candidate) => candidate.uid === uid && candidate.state !== 'dead')
    if (!enemy) return false
    this.noteTap(true)
    const crit = this.rng() < this.stats.critChance
    const damage = this.stats.tapDamage.times(crit ? this.stats.critMult : 1).max(1).round()
    this.applyHit(enemy, damage, crit, 'tap')
    return true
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
  }

  buy(id: string): boolean {
    if (this.phase !== 'intermission') return false
    const def = upgradeById(id)
    const level = this.level(id)
    if (level >= def.maxLevel) return false
    const cost = this.cost(id)
    if (!cost || this.gold.lt(cost)) return false
    const previousMax = this.stats.maxHp
    this.gold = this.gold.minus(cost)
    this.levels[id] = level + 1
    this.recompute(previousMax)
    this.bus.emit('onPurchase', { kind: 'upgrade', id, cost, level: level + 1, x: 0, y: 0 })
    return true
  }

  beginNextWave(): void {
    if (this.phase !== 'intermission') return
    this.wave += 1
    this.startWave()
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
    this.phase = 'intermission'
    this.bus.emit('onWaveEnd', { wave: this.wave, skipped: true })
  }

  /** QA: start combat at wave n with a full gate. In-run upgrades stay. */
  jumpToWave(wave: number): void {
    if (this.phase === 'ended') return
    if (this.phase === 'combat') this.markCurrent('skipped')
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
    for (const upgrade of UPGRADES) this.levels[upgrade.id] = upgrade.maxLevel
    this.recompute(this.stats.maxHp)
    this.castleHp = this.stats.maxHp
  }

  resetUpgrades(): void {
    const previousMax = this.stats.maxHp
    this.levels = {}
    this.overrides = {}
    this.recompute(previousMax)
    if (this.castleHp.gt(this.stats.maxHp)) this.castleHp = this.stats.maxHp
  }

  private recompute(previousMax: Big): void {
    this.stats = derive(this.metaRanks, this.levels, this.overrides, this.relics, this.runMods())
    const gain = this.stats.maxHp.minus(previousMax)
    if (gain.gt(0)) this.castleHp = this.castleHp.plus(gain)
    if (this.castleHp.gt(this.stats.maxHp)) this.castleHp = this.stats.maxHp
  }

  private startWave(): void {
    this.phase = 'combat'
    this.waveElapsed = 0
    this.waveEnding = false
    this.clearDelay = 0
    this.lightningT = this.stats.lightningInterval > 0 ? this.stats.lightningInterval : 0
    this.spawnQueue = spawnList(this.wave)
    this.spawnWait = 0.85
    this.enemies = []
    this.waveStats.push({
      wave: this.wave,
      killTimeS: null,
      goldEarned: Big.zero,
      castleDamageTaken: Big.zero,
      kills: 0,
      taps: 0,
      hits: 0,
      killsByType: {},
      outcome: 'in_progress',
      durationS: 0,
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
      this.spawnEnemy(def, def.boss)
      this.spawnWait += next.delay
    }
  }

  private spawnEnemy(def: EnemyDef, boss: boolean): EnemyInst {
    const extra = def.size === 'boss' ? 20 : def.size === 'elite' ? 8 : 0
    const lane = (this.uid % 5) - 2
    const enemy: EnemyInst = {
      uid: this.uid++,
      defId: def.id,
      maxHp: Big.from(def.hp).times(hpMultiplier(this.wave)).max(1).round(),
      hp: Big.zero,
      x: SPAWN_X + (this.uid % 3) * 6,
      y: GROUND_Y - def.hover + (def.hover > 0 ? lane : Math.max(-2, lane)),
      speed: def.speed,
      damage: Big.from(def.damage).times(damageMultiplier(this.wave)).max(1).round(),
      gold: scaled(def.gold, GOLD_GROWTH, this.wave),
      attackInterval: def.attackInterval,
      attackT: 0.45,
      stopX: CONTACT_X + extra,
      slowResist: def.slowResist,
      boss,
      state: 'walk',
    }
    enemy.hp = enemy.maxHp
    this.enemies.push(enemy)
    return enemy
  }

  private tickLightning(dt: number): void {
    if (this.stats.lightningInterval <= 0 || this.stats.lightningDamage.lte(0)) return
    this.lightningT -= dt
    if (this.lightningT > 0) return
    this.lightningT = this.stats.lightningInterval
    const living = this.enemies.filter((enemy) => enemy.state !== 'dead')
    if (living.length === 0) return
    const target = living[Math.floor(this.rng() * living.length)]
    const damage = this.stats.lightningDamage.max(1).round()
    this.applyHit(target, damage, false, 'lightning')
  }

  private tickEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      if (this.phase !== 'combat') return
      if (enemy.state === 'dead') continue
      if (enemy.x > enemy.stopX) {
        const inZone = enemy.x <= CONTACT_X + this.stats.slowRadius
        const mul = slowMultiplier(enemy.slowResist, this.stats.globalSlow, this.stats.zoneSlow, inZone)
        enemy.x -= enemy.speed * mul * dt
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
    this.tryRelicDrop()
    this.phase = 'recap'
    this.bus.emit('onWaveEnd', { wave: this.wave })
  }

  private tryRelicDrop(): void {
    const drop = rollRelicDrop(this.luck, this.rng, this.relics)
    if (!drop) return
    const held = this.relics.find((relic) => relic.id === drop.id)
    if (held) held.stacks += 1
    else this.relics.push({ id: drop.id, stacks: 1 })
    this.recompute(this.stats.maxHp)
  }

  private damageCastle(enemy: EnemyInst): void {
    if (this.godMode || this.phase !== 'combat') return
    const dealt = enemy.damage.minus(this.stats.armor).max(1).round()
    this.castleHp = this.castleHp.minus(dealt)
    const stat = this.currentStat()
    if (stat) stat.castleDamageTaken = stat.castleDamageTaken.plus(dealt)
    this.bus.emit('onCastleDamaged', {
      damage: dealt,
      hp: this.castleHp.max(0),
      maxHp: this.stats.maxHp,
      x: enemy.x,
      y: enemy.y,
      sourceId: enemy.defId,
    })
    if (this.castleHp.lte(0)) {
      this.castleHp = Big.zero
      this.endRun('death')
    }
  }

  private applyHit(enemy: EnemyInst, damage: Big, crit: boolean, source: HitSource): void {
    if (enemy.state === 'dead' || this.phase === 'ended') return
    enemy.hp = enemy.hp.minus(damage)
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
    this.bus.emit('onHit', payload)
    if (crit) this.bus.emit('onCrit', payload)
    if (enemy.hp.gt(0)) return
    enemy.hp = Big.zero
    enemy.state = 'dead'
    const gold = enemy.gold.times(this.stats.goldMult).max(1).round()
    this.gold = this.gold.plus(gold)
    this.kills += 1
    if (enemy.boss) this.bossKills += 1
    const stat = this.currentStat()
    if (stat) {
      stat.goldEarned = stat.goldEarned.plus(gold)
      stat.kills += 1
      stat.killsByType[enemy.defId] = (stat.killsByType[enemy.defId] ?? 0) + 1
      stat.killTimeS = round2(this.waveElapsed)
    }
    this.bus.emit('onKill', { ...payload, gold })
  }

  private endRun(reason: 'death' | 'forfeit'): void {
    if (this.phase === 'ended') return
    if (this.phase === 'combat') this.markCurrent('failed')
    const crowns = crownsFor({
      clearedWaves: this.highestCleared,
      kills: this.kills,
      bosses: this.bossKills,
    })
    this.phase = 'ended'
    this.result = {
      reason,
      wave: this.wave,
      cleared: this.highestCleared,
      crowns,
      kills: this.kills,
      bosses: this.bossKills,
      combatSeconds: round2(this.elapsed),
    }
    this.bus.emit('onRunEnd', this.result)
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}
