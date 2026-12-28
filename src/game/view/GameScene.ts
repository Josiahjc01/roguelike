import type { BossSpecialKind } from '../events/types'
import { evaluateAutoNextGate } from './game/autoNextPolicy'
import { drawEnemyBar } from './game/combatBars'
import { enemyVisualScale, ENEMY_SCALE_BASE } from './game/enemyScale'
import { formatDamageSplit, visibleKeepArcherCount } from './game/hudFormat'
import { resolveOverlayOnEscape, sanitizeOverlayForPhase } from './game/overlayNav'
import Phaser from 'phaser'
import juice from '../data/juice.json'
import { enemyById } from '../data/enemies'
import { resolveFactionAtlasKey } from '../data/factionTrims'
import { CASTLE_X, CONTACT_X, GROUND_Y } from '../data/layout'
import { RELICS, relicById } from '../data/relics'
import { upgradeById, upgradeRequirementsMet } from '../data/upgrades'
import type { RunEndPayload } from '../events/types'
import { session } from '../session'
import type { EnemyInst, RunSim } from '../sim/sim'
import { AUTO_TAP_CAP, crownsFor } from '../balance'
import { DEFAULT_QUICK_BUY } from '../save/save'
import { readSettings } from '../../modules/settings'
import { atlases, type AtlasDef } from './assets'
import { resolveEnvLook, type EnvLook } from './biome'
import { attachJuice, type Juice } from './juice'
import { Btn, C, I, nine, resetScroll, sqButton, txt, type HighResText } from './kit3'
import { iconForEffects } from './labels'
import { cloudDriftSpeed } from './motion'
import { addRelicFrame } from './relicFrames'
import { drawRelicChamber, drawRelicSplash } from './relicChamber'
import { startNewRun } from './runLauncher'
import type { ScreenCtx } from './screens/common'
import { drawControls } from './screens/controls'
import { drawGameOver } from './screens/gameOver'
import { drawLab } from './screens/lab'
import { drawPause } from './screens/pause'
import { drawRecap } from './screens/recap'
import { drawConfirm, drawSettings } from './screens/settings'
import { diceWagerFocused, drawDice, handleDiceWagerKey, type DiceUiResult } from './screens/dice'
import { drawShop, type ShopTab } from './screens/shop'
import { drawStats } from './screens/stats'
import { beginTavernVisit, drawTavern, type TavernTab } from './screens/tavern'
import { unlockSplashesFor, type UnlockSplash, hornUnlocked } from '../../modules/featureUnlocks'
import { bindPlayfieldInput } from './sceneInput'
import { PointerUi } from './ui'
import { ACHIEVEMENTS } from '../../modules/achievements'
import { COPY } from '../../modules/copy'
import { ascensionBlocksAutoNext } from '../../modules/ascension'
import { powerSourcePercents, powerSourceSplit } from '../../modules/powerSources'
import { DICE_BET_OPTIONS, maxAllowedBet, type DiceDenyReason } from '../../modules/dice'
import { requestLeaveGamble } from '../../modules/tavern'

type Actor = {
  sprite: Phaser.GameObjects.Sprite
  art: AtlasDef
  flash: number
  squash: number
  dying: boolean
  recoil?: number
  carrierMark?: Phaser.GameObjects.Image
  /** Blocks walk/idle overwrite while a boss special wind-up plays. */
  specialLockMs?: number
  /** Jab phase for gate-bite pose (0..1 loop while attacking). */
  attackPhase?: number
  /** Mole dig telegraph: surface → diving → under → rising. */
  burrow?: 'surface' | 'diving' | 'under' | 'rising'
  burrowMs?: number
}

type Overlay =
  | 'none'
  | 'pause'
  | 'controls'
  | 'settings'
  | 'stats'
  | 'retreat'
  | 'tavern'
  | 'dice'
  | 'lab'
  | 'chamber'
  | 'quit'

type QuickSlot = {
  id: string
  bg: Phaser.GameObjects.Image
  icon: Phaser.GameObjects.Image
  cost: HighResText
  coin: Phaser.GameObjects.Image
  state: string
  down: boolean
}

/** Held-relic strip in the bottom wood bar (Gemini still 03: five visible slots). */
const RELIC_BAR_X = 468
const RELIC_BAR_Y = 334
const RELIC_STEP = 24
const RELIC_SLOTS = 5 // LAYOUT.relicSlots — keep literal for const narrowing; Design token is 5
const TOP_H = 24
const BOTTOM_Y = 330
const CASTLE_TIERS = [
  'tier_01_palisade',
  'tier_02_stone_base',
  'tier_03_timber_keep',
  'tier_04_banner_keep',
  'tier_05_iron_keep',
  'tier_06_twin_turret',
  'tier_07_tiled_bastion',
  'tier_08_grand_fortress',
  'tier_09_gilded_fortress',
  'tier_10_royal_citadel',
]
const HP_X = 236
const HP_W = 168
const QUICK_SLOT_W = 88
const QUICK_SLOT_STEP = 92

export class GameScene extends Phaser.Scene {
  private world!: Phaser.GameObjects.Container
  private ui = new PointerUi()
  private actors = new Map<number, Actor>()
  private castle!: Phaser.GameObjects.Sprite
  private clouds: Phaser.GameObjects.Image[] = []
  private bars!: Phaser.GameObjects.Graphics
  private boxes!: Phaser.GameObjects.Graphics
  private briar!: Phaser.GameObjects.Image
  private shopRoot!: Phaser.GameObjects.Container
  private hudRoot!: Phaser.GameObjects.Container
  private topHud!: Phaser.GameObjects.Container
  private playfieldFrame!: Phaser.GameObjects.Image
  private goldText!: HighResText
  private hpText!: HighResText
  private hpFill!: Phaser.GameObjects.Image
  private hpFillW = -1
  private killText!: HighResText
  private crownText!: HighResText
  private waveText!: HighResText
  private gemText!: HighResText
  private gemIcon!: Phaser.GameObjects.Image
  private hintText!: HighResText
  private comboText!: HighResText
  private comboCount = 0
  private comboTimerMs = 0
  private waveHintWave = 0
  private waveHintTimerMs = 0
  private qaText!: HighResText
  private shown = ''
  private fieldBg?: Phaser.GameObjects.Image
  private lastBiome = 'field'
  private lastEnvSig = ''
  private envLook: EnvLook | null = null
  private fogOverlay?: Phaser.GameObjects.Rectangle
  private rainDrops: Phaser.GameObjects.Rectangle[] = []
  private thunderCooldownMs = 0
  private animsPaused = false
  private overlay: Overlay = 'none'
  private quickSlots: QuickSlot[] = []
  private combatStatIcons: Phaser.GameObjects.Image[] = []
  private combatStatTags: Phaser.GameObjects.GameObject[] = []
  private enemyBarkRoot?: Phaser.GameObjects.Container
  private enemyBarkText?: HighResText
  private enemyBarkTimer?: Phaser.Time.TimerEvent
  private lastEnemyBarkAt = 0
  private hintOverride = ''
  private hintTimer: Phaser.Time.TimerEvent | null = null
  private resetConfirm = false
  private autoAcc = 0
  private castleFlash = 0
  private off: Array<() => void> = []
  private juiceRig: Juice | null = null
  private relicBar!: Phaser.GameObjects.Container
  private shopTab: ShopTab = 'tap'
  private tavernTab: TavernTab = 'bar'
  private diceBet = DICE_BET_OPTIONS[0] ?? 10
  private lastDice: DiceUiResult | null = null
  private diceDeny: DiceDenyReason | null = null
  private diceTumbleKey = ''
  private splashQueue: string[] = []
  private unlockSplashQueue: UnlockSplash[] = []
  private unlockSplashSeen = new Set<string>()
  private waveProgressFill?: Phaser.GameObjects.Rectangle
  private waveProgressTrack?: Phaser.GameObjects.Rectangle
  private sunSprite?: Phaser.GameObjects.Image
  private sunPulse?: Phaser.GameObjects.Arc
  private bottomDetailText?: HighResText
  private redrawTick = 0
  private bestAtStart = 0
  private pendingScreen: string | null = null
  /** Finishers for relics mid-flight to the bar (so a wave end collects them synchronously). */
  private worldRelicsInFlight: Array<() => void> = []
  private featLabel!: HighResText
  private featToastRoot?: Phaser.GameObjects.Container
  private featToastTimer?: Phaser.Time.TimerEvent
  private combatStatTexts: HighResText[] = []
  private damageSplitText?: HighResText
  private damageSplitBar?: Phaser.GameObjects.Rectangle
  private damageSplitTap?: Phaser.GameObjects.Rectangle
  private damageSplitCrit?: Phaser.GameObjects.Rectangle
  private damageSplitTower?: Phaser.GameObjects.Rectangle
  private powerStripText?: HighResText
  private powerStripBar?: Phaser.GameObjects.Rectangle
  private powerStripLegacy?: Phaser.GameObjects.Rectangle
  private powerStripCrowns?: Phaser.GameObjects.Rectangle
  private powerStripShop?: Phaser.GameObjects.Rectangle
  private powerStripSig = ''
  private nibRoot?: Phaser.GameObjects.Container
  private nibText?: HighResText
  private nibTimer?: Phaser.Time.TimerEvent
  private lowHpBarkedWave = 0
  private comboBarkedWave = 0
  private moatShimmer?: Phaser.GameObjects.Rectangle
  private keepArchers: Phaser.GameObjects.Image[] = []
  private ambientMotes: Array<{ rect: Phaser.GameObjects.Rectangle; vx: number; vy: number; phase: number }> = []
  private hornRoot?: Phaser.GameObjects.Container
  private hornBg?: Phaser.GameObjects.Image
  private hornIcon?: Phaser.GameObjects.Image
  private hornLabel?: HighResText
  private warHornPulseMs = 0
  private reviveGoldFlash = 0
  private comboCelebrated = 0
  private autoNextWave = false
  private autoNextTimerMs = 0
  private autoNextAckWave = 0
  private slotRoot!: Phaser.GameObjects.Container
  private ambientStop: Array<() => void> = []
  private readonly liveActorUids = new Set<number>()
  private hudSig = ''
  private hornPressEnabled = false

  constructor() {
    super('game')
  }

  init(data?: { screen?: string }): void {
    this.pendingScreen = data?.screen ?? null
    this.overlay = 'none'
    this.shown = ''
    this.splashQueue = []
    this.unlockSplashQueue = []
    this.unlockSplashSeen = new Set()
    this.actors = new Map()
    this.keepArchers = []
    this.worldRelics = []
    this.worldRelicsInFlight = []
    this.hpFillW = -1
    this.resetConfirm = false
    this.tavernTab = 'bar'
    this.diceBet = DICE_BET_OPTIONS[0] ?? 10
    this.lastDice = null
    this.diceDeny = null
    this.diceTumbleKey = ''
  }

  create(): void {
    if (!session.sim) {
      // Phaser keeps prior Scene.settings.data when start() omits data — always pin main.
      this.scene.start('meta', { screen: 'main' })
      return
    }
    this.bestAtStart = session.save?.data.bestWave ?? 0
    this.cameras.main.setRoundPixels(true)
    this.world = this.add.container(0, 0)
    this.fieldBg = this.add.image(0, 0, 'field').setOrigin(0, 0)
    this.world.add(this.fieldBg)
    this.clouds = [70, 240, 430].map((x, index) => {
      const cloud = this.add.image(x, 30 + index * 10, 'cloud').setOrigin(0, 0)
      this.world.add(cloud)
      return cloud
    })
    if (this.textures.exists('sun')) {
      this.sunSprite = this.add.image(582, 42, 'sun').setOrigin(0.5, 0.5)
      this.world.add(this.sunSprite)
    }
    this.sunPulse = this.add.circle(582, 42, 20, C.sky, 0.22).setOrigin(0.5, 0.5)
    this.world.add(this.sunPulse)
    if (!readSettings().reducedMotion) {
      this.tweens.add({
        targets: this.sunPulse,
        scale: 1.25,
        alpha: 0.1,
        duration: 2400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      })
      if (this.sunSprite) {
        this.tweens.add({
          targets: this.sunSprite,
          angle: 8,
          duration: 5000,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.InOut',
        })
      }
    }
    this.castle = this.add.sprite(CASTLE_X, GROUND_Y, 'castle_tiers', 'tier_01_palisade_pristine').setOrigin(0.5, 1)
    this.world.add(this.castle)
    const archerSlots = [
      { x: CASTLE_X + 12, y: GROUND_Y - 58 },
      { x: CASTLE_X - 6, y: GROUND_Y - 68 },
      { x: CASTLE_X + 24, y: GROUND_Y - 46 },
    ]
    this.keepArchers = archerSlots.map((slot) => {
      const img = this.add.image(slot.x, slot.y, 'keep_archer').setOrigin(0.5, 1).setDepth(175).setVisible(false)
      this.world.add(img)
      return img
    })
    this.moatShimmer = this.add.rectangle(CONTACT_X + 36, GROUND_Y - 2, 76, 6, 0x4ca8d8, 0.55).setOrigin(0.5, 1).setVisible(false)
    this.world.add(this.moatShimmer)
    this.briar = this.add.image(CONTACT_X + 36, GROUND_Y, 'briar').setOrigin(0.5, 1)
    this.world.add(this.briar)
    this.initAmbientMotes()
    this.initNibBubble()
    this.initEnemyBark()
    this.fogOverlay = this.add.rectangle(320, 180, 640, 360, 0xb8c8a0, 0).setDepth(130).setVisible(false)
    this.world.add(this.fogOverlay)
    this.rainDrops = []
    for (let i = 0; i < 28; i++) {
      const drop = this.add.rectangle(20 + ((i * 97) % 600), 40 + ((i * 53) % 220), 1, 6 + (i % 3), 0xa8c8e0, 0.55).setDepth(135).setVisible(false)
      this.world.add(drop)
      this.rainDrops.push(drop)
    }
    this.bars = this.add.graphics()
    this.boxes = this.add.graphics()
    this.world.add(this.bars)
    this.world.add(this.boxes)
    this.hudRoot = this.add.container(0, 0).setDepth(850)
    this.buildHud()
    this.juiceRig = attachJuice(
      this,
      this.world,
      this.actors,
      () => session.sim,
      () => this.castle,
      () => this.goldText,
    )
    this.off.push(() => this.juiceRig?.destroy())
    this.relicBar = this.add.container(RELIC_BAR_X, RELIC_BAR_Y).setDepth(852)
    this.refreshRelicBar()
    this.shopRoot = this.add.container(0, 0).setDepth(900)
    // Soft-land / first-wave coaching + resume beat
    if (session.sim.phase === 'combat' && session.sim.enemies.length > 0 && session.sim.kills > 0) {
      session.sim.paused = true
      this.flashHint(`Resuming wave ${session.sim.wave}…`)
      this.time.delayedCall(900, () => {
        if (session.sim && session.sim.phase === 'combat' && this.overlay === 'none') {
          session.sim.paused = false
          this.flashHint('Fight!')
        }
      })
    } else if (session.sim.wave > 1 && session.sim.kills === 0) {
      this.flashHint(`Soft-land: starting at wave ${session.sim.wave}`)
      this.time.delayedCall(200, () => this.showNibBark('Back in the fray — tap the front rank!'))
    } else if (session.sim.wave === 1 && session.sim.kills === 0) {
      this.time.delayedCall(350, () => {
        if (session.sim?.wave === 1 && (session.sim?.kills ?? 0) < 3) {
          this.flashHint('TAP the goblins before they reach the gate!')
          this.showNibBark('Tap the green ones! Protect the gate!')
        }
      })
      this.time.delayedCall(3200, () => {
        if (session.sim?.wave === 1 && (session.sim?.kills ?? 0) < 2 && session.sim?.phase === 'combat') {
          this.flashHint('Esc → Controls · Q = War Horn')
        }
      })
    }
    session.pointer = (pointer, phase) => {
      if (phase === 'down') this.onDown(pointer)
      if (phase === 'move') this.ui.move(pointer.id, pointer.x, pointer.y)
      if (phase === 'up') this.ui.up(pointer.id)
    }
    session.openScreen = (id) => this.openScreen(id)
    bindPlayfieldInput(this)
    this.off.push(
      session.bus.on('onHit', (event) => {
        if (event.source === 'tower') {
          this.spawnTowerVolley(event.x, event.y - 14)
          return
        }
        this.maybeEnemyBark(event.defId, event.x, event.y, event.crit)
        if (event.source !== 'tap') return
        const actor = this.actors.get(event.uid)
        if (actor) actor.recoil = event.isBoss ? 2 : event.crit ? 9 : 5
        this.comboCount += 1
        this.comboTimerMs = 1150
        if (this.comboText && this.comboCount >= 5 && this.comboCount % 5 === 0) {
          this.tweens.killTweensOf(this.comboText)
          this.comboText.setScale(1.22)
          this.tweens.add({ targets: this.comboText, scale: 1, duration: 150, ease: 'Back.easeOut' })
        }
        const onFireAt = juice.comboFx?.onFireAt ?? 15
        const unstoppableAt = juice.comboFx?.unstoppableAt ?? 30
        if (this.comboCount === onFireAt || this.comboCount === unstoppableAt) {
          this.spawnComboCelebration(this.comboCount >= unstoppableAt ? 'unstoppable' : 'onFire')
        } else if (this.comboCount > onFireAt && this.comboCount % 5 === 0 && this.comboCount !== this.comboCelebrated) {
          this.comboCelebrated = this.comboCount
          this.juiceRig?.burst(320, 90, juice.comboFx?.sparkles ?? 8, this.comboCount >= unstoppableAt ? 0xff6a3d : 0xffb830)
        }
        if (event.crit && this.comboCount >= onFireAt) {
          this.juiceRig?.burst(event.x, event.y - 14, 6, 0xffd35a)
        }
        if (this.comboCount === 25 && session.sim && this.comboBarkedWave !== session.sim.wave) {
          this.comboBarkedWave = session.sim.wave
          this.showNibBark("Now THAT'S a royal finger!")
        }
      }),
      session.bus.on('onKill', (event) => {
        if (event.isBoss) this.showNibBark('Huzzah! Grab that shiny loot!')
      }),
      session.bus.on('onPurchase', (event) => {
        if (event.id === 'cas_archer_tower' && event.level === 1) {
          this.showNibBark('Archers on the wall! Jolly good!')
        }
      }),
      session.bus.on('onShamanHeal', (event) => {
        this.spawnShamanHealFx(event.x, event.y - 12)
      }),
      session.bus.on('onBossSpecial', (event) => {
        this.spawnBossSpecialFx(event.x, event.y - 10, event.kind)
        this.playBossSpecialAnim(event.defId, event.x, event.y, event.kind)
        if (event.kind === 'shield_break') this.showNibBark('Shield shattered! Watch the escorts!')
        else if (event.kind === 'colossus_slam') this.showNibBark('Colossus slam — Horn silenced!')
        const def = enemyById(event.defId)
        if (def?.barks?.length) this.showEnemyBark(def.barks[Math.floor(Math.random() * def.barks.length)]!, event.x, event.y)
      }),
      session.bus.on('onEnemySummon', (event) => {
        this.juiceRig?.burst(event.x, event.y - 12, readSettings().reducedMotion ? 2 : 7, 0x7be06b)
      }),
      session.bus.on('onEliteRegen', (event) => {
        const ring = this.add.circle(event.x, event.y - 12, 8, 0x5be7ff, 0.2).setStrokeStyle(1, 0x5be7ff, 0.9).setDepth(455)
        this.world.add(ring)
        this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 360, onComplete: () => ring.destroy() })
      }),
      session.bus.on('onWaveEvent', (event) => {
        this.showNibBark(`Alert: ${event.label}!`)
        if (!readSettings().reducedMotion) this.juiceRig?.nudge(1.4, 140)
      }),
      session.bus.on('onWarHorn', () => {
        this.spawnWarHornFx()
        this.warHornPulseMs = 0
        this.showNibBark('SOUND THE HORN! CHARGE!')
      }),
      session.bus.on('onRevive', () => {
        this.reviveGoldFlash = 280
        this.castleFlash = 280
        this.showNibBark('Second Wind!')
        for (const actor of this.actors.values()) {
          if (!actor.dying) actor.recoil = Math.max(actor.recoil ?? 0, 12)
        }
      }),
      session.bus.on('onWaveStart', (event) => {
        this.comboCount = 0
        this.comboTimerMs = 0
        this.comboCelebrated = 0
        this.waveHintWave = event.wave
        this.waveHintTimerMs =
          event.wave === 21 ||
          event.wave === 16 ||
          event.wave === 22 ||
          event.wave === 36 ||
          this.bestAtStart < 12 ||
          [3, 5, 7, 10, 11, 20, 30].includes(event.wave)
            ? 4800
            : 0
        if (event.wave % 10 === 0) this.showNibBark("Eyes up! The big ugly's here!")
        else if (event.wave === 11) this.showNibBark('Spooky woods! Watch the sky!')
        else if (event.wave === 16) this.showNibBark('Swamp ahead — boots get sticky!')
        else if (event.wave === 21) this.showNibBark('Night Keep! Watch the shadows!')
        else if (event.wave === 22) this.showNibBark('Moles under the moat!')
        else if (event.wave === 36) this.showNibBark('Iron Wardens in the sky!')
      }),
      session.bus.on('onCastleDamaged', (event) => {
        this.castleFlash = juice.flash.durationMs
        if (session.sim && this.lowHpBarkedWave !== session.sim.wave) {
          const ratio = event.hp.div(event.maxHp.max(1)).toNumber()
          if (ratio > 0 && ratio <= 0.25) {
            this.lowHpBarkedWave = session.sim.wave
            this.showNibBark('Hold the gate! Tap like mad!')
          }
        }
      }),
      session.bus.on('onWaveEnd', () => {
        if (session.sim) session.save?.saveActiveRun(session.sim.exportRunState())
      }),
      session.bus.on('onRelicDropped', (event) => {
        this.spawnWorldRelic(event.relicId, event.x, event.y)
      }),
      session.bus.on('onRelicPickedUp', (event) => {
        session.save?.discoverRelic(event.relicId)
        this.refreshRelicBar()
      }),
      session.bus.on('onRunEnd', (event) => {
        session.save?.commitRun(event)
      }),
      session.bus.on('onEnterGamble', () => {
        this.lastDice = null
        this.diceDeny = null
        this.setOverlay('dice')
      }),
      session.bus.on('onAchievement', (event) => {
        if (!this.featToastRoot || !this.featLabel) return
        const def = ACHIEVEMENTS.find((f) => f.id === event.id)
        this.featLabel.setText(COPY.featToast(def?.name ?? event.id))
        this.featToastRoot.setVisible(true).setAlpha(1)
        this.featToastTimer?.remove(false)
        this.featToastTimer = this.time.delayedCall(5000, () => {
          if (this.featToastRoot?.scene) this.featToastRoot.setVisible(false)
        })
      }),
      session.bus.on('onLeaveGamble', () => {
        this.tavernTab = 'bar'
        this.setOverlay('tavern')
      }),
      session.bus.on('onDiceResult', (event) => {
        this.lastDice = {
          bet: event.bet,
          outcome: event.outcome,
          payout: event.payout,
          net: event.net,
          player: event.player,
          house: event.house,
        }
        this.diceDeny = null
        this.diceTumbleKey = `${event.player.join('-')}:${event.house.join('-')}:${event.outcome}:${Date.now()}`
        this.redrawTick += 1
      }),
      session.bus.on('onDiceDenied', (event) => {
        this.diceDeny = event.reason
        this.redrawTick += 1
      }),
    )
    const onKey = (event: KeyboardEvent) => {
      if (session.devOpen) return
      const sim = session.sim
      if (!sim) return
      if (this.overlay === 'dice' && diceWagerFocused()) {
        const maxBet = maxAllowedBet(sim.gold).toNumber()
        if (
          handleDiceWagerKey(event, maxBet, (n) => {
            this.diceBet = n
            this.diceDeny = null
          }, () => {
            this.redrawTick += 1
          })
        ) {
          return
        }
      }
      if (event.key === 'Escape') {
        if (event.defaultPrevented) return
        event.preventDefault()
        if (sim.phase === 'ended') return
        const tr = resolveOverlayOnEscape(this.overlay, sim.phase)
        if (tr.leaveGamble) requestLeaveGamble()
        else this.setOverlay(tr.next)
        return
      }
      const k = event.key.toLowerCase()
      const speedUnlocked = (session.save?.data.runs ?? 0) >= 1 || (session.save?.data.bestWave ?? 0) >= 10 || sim.wave >= 10
      if (k === 'q' && this.overlay === 'none' && sim.phase === 'combat' && hornUnlocked(sim.bossKills)) {
        event.preventDefault()
        sim.activateWarHorn()
        return
      }
      if (k === 'f' && speedUnlocked && this.overlay === 'none' && sim.phase === 'combat') {
        event.preventDefault()
        sim.timeScale = sim.timeScale >= 2 ? 1 : 2
        this.redrawTick += 1
        return
      }
      if (k === 'a' && speedUnlocked && this.overlay === 'none' && (sim.phase === 'combat' || sim.phase === 'recap')) {
        event.preventDefault()
        if (ascensionBlocksAutoNext(sim.ascensionMods)) {
          this.autoNextWave = false
          this.autoNextTimerMs = 0
        } else {
          this.autoNextWave = !this.autoNextWave
          this.autoNextTimerMs = this.autoNextWave && sim.phase === 'recap' ? 1400 : 0
        }
        this.redrawTick += 1
        return
      }
      if (this.overlay === 'none' && sim.phase === 'intermission') {
        if (k === '1') { this.shopTab = 'tap'; this.redrawTick += 1; return }
        if (k === '2') { this.shopTab = 'castle'; this.redrawTick += 1; return }
        if (k === '3') { this.shopTab = 'env'; this.redrawTick += 1; return }
        if (k === '4') { this.shopTab = 'stats'; this.redrawTick += 1; return }
        if (k === 't') { this.tavernTab = 'bar'; this.setOverlay('tavern'); return }
        if (k === 'l') { this.setOverlay('lab'); return }
        if (k === 'r') { this.setOverlay('chamber'); return }
      }
      if ((event.key === ' ' || event.key === 'Enter') && this.overlay === 'none') {
        event.preventDefault()
        if (sim.phase === 'recap' && this.splashQueue.length === 0) this.continueFromRecap()
        else if (sim.phase === 'intermission') {
          if (sim.needsDoctrinePick()) {
            this.shopTab = 'tap'
            this.showNibBark('Pick a Build Doctrine before the next wave!')
            this.redrawTick += 1
            return
          }
          sim.beginNextWave()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', onKey)
      for (const stop of this.ambientStop) stop()
      this.ambientStop = []
      for (const unsub of this.off) unsub()
      this.off = []
      if (session.pointer) session.pointer = null
      session.openScreen = null
      session.wheel = null
      if (session.sim) session.sim.paused = false
    })
    if (this.pendingScreen) {
      const id = this.pendingScreen
      this.pendingScreen = null
      this.openScreen(id)
    }
  }

  update(_time: number, delta: number): void {
    const sim = session.sim
    if (!sim) return
    if (sim.paused !== this.animsPaused) {
      this.animsPaused = sim.paused
      if (sim.paused) this.anims.pauseAll()
      else this.anims.resumeAll()
    }
    const effectiveAuto = Math.min(AUTO_TAP_CAP, Math.max(session.autoTapRate, sim.stats.autoTapRate))
    if (effectiveAuto > 0 && sim.phase === 'combat' && !sim.paused && !session.devOpen) {
      this.autoAcc += delta
      const step = 1000 / effectiveAuto
      while (this.autoAcc >= step) {
        this.autoAcc -= step
        sim.autoTapFront()
      }
    }
    sim.update(delta)
    this.juiceRig?.update(delta)
    this.syncActors(delta)
    this.syncCastle(delta)
    if (!sim.paused) this.driftClouds(delta)
    const money = sim.phase === 'intermission' ? `${sim.gold.toJSON()}:${sim.gems}:${sim.tavernDebt.toJSON()}:${session.save?.data.crowns.toJSON()}:${sim.tavernGamblesThisVisit}` : ''
    const signature = `${sim.phase}:${this.overlay}:${this.resetConfirm}:${this.shopTab}:${this.tavernTab}:${this.diceBet}:${this.lastDice?.outcome ?? ''}:${this.diceDeny ?? ''}:${this.splashQueue.length}:${sim.wave}:${this.redrawTick}:${money}`
    if (signature !== this.shown) {
      this.shown = signature
      this.layout(sim)
    }
    this.applyEnvLook(sim, delta)
    this.refreshHud(sim)
  }

  private applyEnvLook(sim: RunSim, delta: number): void {
    const look = resolveEnvLook(sim, (key) => this.textures.exists(key))
    this.envLook = look
    const sig = `${look.biome}|${look.tint}|${look.rain}|${look.fog}|${look.thunder}|${look.moteColor}`
    if (this.fieldBg && look.biome !== this.lastBiome) {
      this.lastBiome = look.biome
      this.fieldBg.setTexture(look.biome)
    }
    if (this.fieldBg) {
      if (look.tint != null) this.fieldBg.setTint(look.tint)
      else this.fieldBg.clearTint()
    }
    if (sig !== this.lastEnvSig) {
      this.lastEnvSig = sig
      if (this.fogOverlay) {
        this.fogOverlay.setVisible(look.fog)
        this.fogOverlay.setAlpha(look.fog ? 0.22 : 0)
      }
      for (const drop of this.rainDrops) drop.setVisible(look.rain)
    }
    if (look.rain) {
      const dt = delta / 1000
      for (let i = 0; i < this.rainDrops.length; i++) {
        const d = this.rainDrops[i]!
        d.y += (140 + (i % 5) * 30) * dt
        d.x -= 25 * dt
        if (d.y > 280) {
          d.y = 40 + ((i * 37) % 80)
          d.x = 20 + ((i * 97 + Math.floor(this.time.now / 16)) % 600)
        }
      }
    }
    if (look.thunder && !sim.paused && sim.phase === 'combat') {
      this.thunderCooldownMs -= delta
      if (this.thunderCooldownMs <= 0) {
        this.thunderCooldownMs = 4200 + Math.floor(Math.random() * 3800)
        const flash = this.add.rectangle(320, 180, 640, 360, 0xfff6dc, 0.28).setDepth(900)
        this.tweens.add({ targets: flash, alpha: 0, duration: 180, onComplete: () => flash.destroy() })
      }
    }
  }

  // ------------------------------------------------------------------ HUD

  private buildHud(): void {
    const h = this.hudRoot
    this.topHud = this.add.container(0, 0)
    h.add(this.topHud)
    const top = this.topHud
    // Wood frame around the playfield, then the top + bottom bars over it.
    this.playfieldFrame = this.add.image(0, TOP_H - 4, nine(this, 'wood_frame', 640, BOTTOM_Y - TOP_H + 8)).setOrigin(0, 0)
    h.add(this.playfieldFrame)
    top.add(this.add.image(0, 0, nine(this, 'wood_bar', 640, TOP_H)).setOrigin(0, 0))
    h.add(this.add.image(0, BOTTOM_Y, nine(this, 'wood_bar', 640, 360 - BOTTOM_Y)).setOrigin(0, 0))
    const icon = (x: number, ref: { key: string; frame: string }) => top.add(this.add.image(x, 4, ref.key, ref.frame).setOrigin(0, 0))
    icon(8, I.gold)
    this.goldText = txt(this, 27, 7, '0', 'light')
    icon(92, I.crown)
    this.crownText = txt(this, 111, 7, '0', 'light')
    this.gemIcon = this.add.image(160, 4, 'ui_kit3', 'icon_gem').setOrigin(0, 0)
    this.gemText = txt(this, 178, 7, '0', 'light')
    icon(HP_X - 20, I.heart)
    top.add(this.add.image(HP_X, 6, nine(this, 'bar_track', HP_W, 12)).setOrigin(0, 0))
    this.hpFill = this.add.image(HP_X + 2, 8, nine(this, 'bar_fill_red', HP_W - 4, 8)).setOrigin(0, 0)
    this.hpText = txt(this, HP_X + HP_W / 2, 12, '0', 'light').setOrigin(0.5, 0.5)
    const flag = this.add.image(424, 4, I.flag.key, I.flag.frame).setOrigin(0, 0)
    top.add(flag)
    this.waveText = txt(this, 443, 7, 'Wave 1', 'light')
    icon(524, I.skull)
    this.killText = txt(this, 543, 7, '0', 'light')
    top.add([this.goldText, this.crownText, this.gemIcon, this.gemText, this.hpFill, this.hpText, this.waveText, this.killText])
    // Hints sit below the top HUD + damage-split strip so banners stay readable.
    this.hintText = txt(this, 320, 56, '', 'light').setOrigin(0.5, 0)
    this.comboText = txt(this, 14, 34, '', 'bold', C.gold).setOrigin(0, 0)
    this.qaText = txt(this, 12, 312, '', 'light', C.gold)
    // Live damage-split strip (tap / crit / tower) during combat
    this.damageSplitText = txt(this, 470, 34, '', 'body', C.gold).setOrigin(1, 0)
    this.damageSplitBar = this.add.rectangle(470, 48, 90, 5, 0x2a1a14, 0.9).setOrigin(1, 0)
    this.damageSplitTap = this.add.rectangle(381, 49, 0, 3, 0xeab544, 1).setOrigin(0, 0)
    this.damageSplitCrit = this.add.rectangle(381, 49, 0, 3, 0xe05a47, 1).setOrigin(0, 0)
    this.damageSplitTower = this.add.rectangle(381, 49, 0, 3, C.sky, 1).setOrigin(0, 0)
    this.powerStripText = txt(this, 470, 54, '', 'body', C.sky).setOrigin(1, 0)
    this.powerStripBar = this.add.rectangle(470, 68, 90, 5, 0x2a1a14, 0.9).setOrigin(1, 0)
    this.powerStripLegacy = this.add.rectangle(381, 69, 0, 3, C.sky, 1).setOrigin(0, 0)
    this.powerStripCrowns = this.add.rectangle(381, 69, 0, 3, 0xeab544, 1).setOrigin(0, 0)
    this.powerStripShop = this.add.rectangle(381, 69, 0, 3, 0x6fbf45, 1).setOrigin(0, 0)
    top.add([
      this.hintText,
      this.comboText,
      this.qaText,
      this.damageSplitText,
      this.damageSplitBar,
      this.damageSplitTap,
      this.damageSplitCrit,
      this.damageSplitTower,
      this.powerStripText,
      this.powerStripBar,
      this.powerStripLegacy,
      this.powerStripCrowns,
      this.powerStripShop,
    ])
    // Bottom strip: combat readout (wave) / quick-buy favorites (shop) + FEAT/horn + relic slots.
    this.slotRoot = this.add.container(0, 0)
    h.add(this.slotRoot)
    // Bottom wood strip: values on row 1, tips on row 2.
    const by = BOTTOM_Y + 2
    const combat: Array<{ icon: typeof I.sword; x: number; tag: string }> = [
      { icon: I.sword, x: 8, tag: 'Tap' },
      { icon: I.crit, x: 68, tag: 'Crit' },
      { icon: I.heart, x: 128, tag: 'HP' },
    ]
    this.combatStatTexts = []
    this.combatStatIcons = []
    this.combatStatTags = []
    for (const row of combat) {
      const ic = this.add.image(row.x, by, row.icon.key, row.icon.frame).setOrigin(0, 0)
      this.slotRoot.add(ic)
      this.combatStatIcons.push(ic)
      const label = txt(this, row.x + 18, by + 2, '0', 'light')
      this.slotRoot.add(label)
      this.combatStatTexts.push(label)
      const tag = txt(this, row.x + 18, by + 12, row.tag, 'bold', C.cream).setOrigin(0, 0).setVisible(false)
      this.slotRoot.add(tag)
      this.combatStatTags.push(tag)
    }
    this.bottomDetailText = txt(this, 8, BOTTOM_Y + 17, '', 'body', C.cream).setMaxWidth(180)
    this.slotRoot.add(this.bottomDetailText)
    // In-wave clear progress (top of bottom wood strip).
    this.waveProgressTrack = this.add.rectangle(8, BOTTOM_Y - 4, 196, 3, 0x2a1a14, 0.85).setOrigin(0, 0)
    this.waveProgressFill = this.add.rectangle(8, BOTTOM_Y - 4, 0, 3, C.sky, 1).setOrigin(0, 0)
    this.slotRoot.add([this.waveProgressTrack, this.waveProgressFill])
    this.quickSlots = []
    const favorites = session.save?.data.quickBuySlots ?? DEFAULT_QUICK_BUY
    favorites.slice(0, 4).forEach((id, i) => {
      const x = 8 + i * QUICK_SLOT_STEP
      const y = BOTTOM_Y + 3
      const def = upgradeById(id)
      const bg = this.add.image(x, y, nine(this, 'slot_normal', QUICK_SLOT_W, 24)).setOrigin(0, 0).setVisible(false)
      const ic = iconForEffects(def.effects)
      const iconImg = this.add.image(x + 5, y + 4, ic.key, ic.frame).setOrigin(0, 0).setVisible(false)
      const coin = this.add.image(x + 25, y + 4, 'icons', 'icon_gold').setOrigin(0, 0).setScale(0.75).setVisible(false)
      const cost = txt(this, x + 39, y + 6, '', 'light').setVisible(false)
      this.slotRoot.add([bg, iconImg, coin, cost])
      this.quickSlots.push({ id, bg, icon: iconImg, cost, coin, state: '', down: false })
    })
    // Feat toast floats under the top HUD — never covers the War Horn chip.
    const toastBox = this.add.container(220, TOP_H + 4).setVisible(false)
    toastBox.add(this.add.image(0, 0, nine(this, 'slot_normal', 200, 22)).setOrigin(0, 0))
    toastBox.add(this.add.image(6, 3, 'icons', 'icon_crown').setOrigin(0, 0))
    this.featLabel = txt(this, 26, 11, '', 'light').setOrigin(0, 0.5)
    toastBox.add(this.featLabel)
    this.featToastRoot = toastBox
    this.topHud.add(toastBox)
    // Royal War Horn chip uses kit wood chrome, with a gap before speed/auto.
    const hornBox = this.add.container(196, BOTTOM_Y + 4).setVisible(false)
    const hornBg = this.add.image(0, 0, nine(this, 'slot_normal', 90, 22)).setOrigin(0, 0)
    hornBox.add(hornBg)
    if (this.textures.exists('war_horn')) {
      const shadow = this.add.image(13, 12, 'war_horn').setOrigin(0.5, 0.5).setTint(0x1a100c).setAlpha(0.55).setScale(1.35)
      const icon = this.add.image(12, 11, 'war_horn').setOrigin(0.5, 0.5).setScale(1.35)
      hornBox.add(shadow)
      hornBox.add(icon)
      this.hornIcon = icon
    }
    const hornLabel = txt(this, 54, 11, 'HORN [Q]', 'bold', C.gold).setOrigin(0.5, 0.5)
    hornBox.add(hornLabel)
    this.hornRoot = hornBox
    this.hornBg = hornBg
    this.hornLabel = hornLabel
    this.slotRoot.add(hornBox)
  }

  /** HUD controls (pause + relic strip) go first so modals stack above them. */
  private addHudControls(sim: RunSim): void {
    if (sim.phase === 'ended') return
    const pause = this.add.container(0, 0)
    this.shopRoot.add(pause)
    const speedUnlocked = (session.save?.data.runs ?? 0) >= 1 || (session.save?.data.bestWave ?? 0) >= 10 || sim.wave >= 10
    if (speedUnlocked && this.overlay === 'none' && (sim.phase === 'combat' || sim.phase === 'recap')) {
      const fast = sim.timeScale >= 2
      new Btn(this, pause, this.ui, 294, BOTTOM_Y + 4, 46, 22, {
        label: fast ? '2×[F]' : '1×[F]',
        variant: fast ? 'gold' : 'brown',
        a11y: 'Toggle double speed',
        onPress: () => {
          sim.timeScale = sim.timeScale >= 2 ? 1 : 2
          this.redrawTick += 1
        },
      })
      const manualOnly = ascensionBlocksAutoNext(sim.ascensionMods)
      if (manualOnly) this.autoNextWave = false
      new Btn(this, pause, this.ui, 344, BOTTOM_Y + 4, 60, 22, {
        label: manualOnly ? 'Manual' : this.autoNextWave ? 'Auto[A]' : 'Shop[A]',
        variant: this.autoNextWave ? 'gold' : 'brown',
        a11y: this.autoNextWave ? 'Auto-Next on: skips shop' : 'Toggle Auto-Next (skips shop when on)',
        onPress: () => {
          if (manualOnly) return
          this.autoNextWave = !this.autoNextWave
          this.autoNextTimerMs = this.autoNextWave && sim.phase === 'recap' ? 1400 : 0
          if (this.autoNextWave) this.flashHint('Auto-Next on — shop will be skipped')
          this.redrawTick += 1
        },
      })
    }
    if (this.overlay === 'none' && sim.phase === 'combat') {
      this.ui.add({
        x: 196,
        y: BOTTOM_Y + 4,
        w: 90,
        h: 22,
        label: 'Royal War Horn',
        onPress: () => {
          if (!this.hornPressEnabled) return
          sim.activateWarHorn()
        },
      })
    }
    if (this.overlay === 'none' && sim.phase === 'intermission') {
      this.quickSlots.forEach((slot, i) => {
        this.ui.add({
          x: 8 + i * QUICK_SLOT_STEP,
          y: BOTTOM_Y + 3,
          w: QUICK_SLOT_W,
          h: 24,
          label: `Quick-buy ${upgradeById(slot.id).name}`,
          onPress: () => this.quickBuy(slot),
          setDown: (d) => {
            slot.down = d
            slot.state = ''
          },
        })
      })
    }
    if (this.overlay === 'none' && sim.phase === 'combat') {
      sqButton(this, pause, this.ui, 600, 3, 18, I.pause, () => this.setOverlay(this.overlay === 'pause' ? 'none' : 'pause'))
    }
    if (this.overlay === 'tavern' || this.overlay === 'dice') return
    // Relic strip opens the chamber between waves.
    this.ui.add({
      x: RELIC_BAR_X - 8,
      y: BOTTOM_Y + 3,
      w: 8 + RELIC_SLOTS * RELIC_STEP,
      h: 24,
      label: 'Relic chamber',
      onPress: () => {
        if (sim.phase === 'intermission' && this.overlay === 'none') this.setOverlay('chamber')
      },
    })
  }

  private quickBuy(slot: QuickSlot): void {
    const sim = session.sim
    if (!sim) return
    const x = 8 + this.quickSlots.indexOf(slot) * QUICK_SLOT_STEP + 44
    if (sim.phase !== 'intermission') {
      session.bus.emit('onPurchaseDenied', { id: slot.id, x, y: BOTTOM_Y })
      this.flashHint('Spend gold between waves')
      return
    }
    if (sim.buy(slot.id, x, BOTTOM_Y)) this.redrawTick += 1
  }

  private flashHint(text: string): void {
    this.hintOverride = text
    this.hintTimer?.remove()
    this.hintTimer = this.time.delayedCall(1400, () => {
      this.hintOverride = ''
    })
  }

  private setTxt(obj: HighResText, next: string): void {
    if (obj.text !== next) obj.setText(next)
  }

  private refreshHud(sim: RunSim): void {
    const gems = sim.gems ?? 0
    const maxHpJson = sim.stats.maxHp.toJSON()
    const hpJson = sim.castleHp.toJSON()
    const goldJson = sim.gold.toJSON()
    const crownsJson = session.save?.data.crowns.toJSON() ?? '0'
    const tapJson = sim.stats.tapDamage.toJSON()
    const critPct = Math.round(sim.stats.critChance * 100)
    const hornState =
      sim.warHornActive > 0 ? `a${sim.warHornActive.toFixed(1)}` : sim.warHornCd > 0 ? `c${Math.ceil(sim.warHornCd)}` : 'r'
    const showCombo = sim.phase === 'combat' && this.overlay === 'none' && this.comboCount >= 5
    let waveCallout = ''
    if (this.hintOverride) {
      waveCallout = this.hintOverride
    } else if (sim.phase === 'combat' && this.overlay === 'none') {
      if (sim.wave === 1 && sim.kills < 3) {
        waveCallout = 'Tap the goblins to defend the gate!'
      } else if (this.waveHintTimerMs > 0 && this.waveHintWave === sim.wave) {
        if (sim.wave === 3) waveCallout = 'Sprinters! Tap fast before they reach the gate!'
        else if (sim.wave === 5) waveCallout = 'Shieldbearers block damage — grab Shield Cracker in the shop!'
        else if (sim.wave === 7) waveCallout = 'Goblin Sappers explode on the gate — tap them first!'
        else if (sim.wave === 10) waveCallout = 'BOSS WAVE: Defeat the Goblin King for a Relic & Twilight Woods!'
        else if (sim.wave === 11) waveCallout = 'Welcome to Twilight Woods! Watch out for Cave Bats!'
        else if (sim.wave === 16) waveCallout = 'Swamp stretch — murky ground between twilight and night.'
        else if (sim.wave === 20) waveCallout = 'BOSS WAVE: Mossy Siege Troll — slam hits the gate hard!'
        else if (sim.wave === 21) waveCallout = 'Night Keep! The meadow has gone dark...'
        else if (sim.wave === 22) waveCallout = 'Mole Burrowers dig under moats — retarget pierce/crit!'
        else if (sim.wave === 30) waveCallout = 'BOSS WAVE: Wraith Queen silences the War Horn!'
        else if (sim.wave === 36) waveCallout = 'Iron Wardens — armored fliers over the moat!'
      }
    }
    const qa =
      (session.autoTapRate > 0 ? `QA auto ${session.autoTapRate}/s` : '') +
      (sim.timeScale !== 1 && sim.timeScale !== 2 ? ` QA ${sim.timeScale}x` : '') +
      (sim.godMode ? ' QA god' : '')
    const featVisible = Boolean(this.featToastRoot?.visible)
    const favoritesSig = (session.save?.data.quickBuySlots ?? DEFAULT_QUICK_BUY).join(',')
    const bdSummary = formatDamageSplit(sim.damageBySource)
    const bd = sim.damageBySource
    const bdTotal = bdSummary.total
    const splitSig =
      bdTotal > 0
        ? `${Math.round((bd.tap / bdTotal) * 100)}-${Math.round((bd.crit / bdTotal) * 100)}-${Math.round((bd.tower / bdTotal) * 100)}`
        : '0'
    const showPower =
      (session.save?.data.legacyPrestiges ?? 0) > 0 ||
      Object.keys(session.save?.data.legacyStages ?? {}).some((id) => id !== 'legacy_heart')
    const powerSig = showPower ? this.powerStripSig || 'p' : '0'
    const sig = `${goldJson}|${crownsJson}|${gems}|${hpJson}|${maxHpJson}|${sim.wave}|${sim.kills}|${waveCallout}|${showCombo ? this.comboCount : 0}|${qa}|${tapJson}|${critPct}|${hornState}|${sim.phase}|${this.overlay}|${featVisible}|${sim.stats.zoneSlow}|${session.save?.rank('longGrass') ?? 0}|${favoritesSig}|${splitSig}|${powerSig}`
    const liveCombat = sim.phase === 'combat' && this.overlay === 'none'
    const shopFloor = sim.phase === 'intermission' && this.overlay === 'none'
    if (sig === this.hudSig) {
      this.applyHudVisibility(liveCombat, shopFloor)
      return
    }
    this.hudSig = sig

    this.setTxt(this.goldText, sim.gold.format())
    this.setTxt(this.crownText, session.save?.data.crowns.format() ?? '0')
    this.gemIcon.setVisible(gems > 0)
    this.gemText.setVisible(gems > 0)
    if (gems > 0) this.setTxt(this.gemText, String(gems))
    const maxN = Math.max(1, sim.stats.maxHp.toNumber())
    const ratio = Math.max(0, Math.min(1, sim.castleHp.toNumber() / maxN))
    const fw = Math.round((HP_W - 4) * ratio)
    if (fw !== this.hpFillW) {
      this.hpFillW = fw
      this.hpFill.setVisible(fw >= 3)
      if (fw >= 3) this.hpFill.setTexture(nine(this, 'bar_fill_red', fw, 8))
    }
    this.setTxt(this.hpText, `${sim.castleHp.format()}/${sim.stats.maxHp.format()}`)
    this.setTxt(this.waveText, `Wave ${sim.wave}`)
    this.setTxt(this.killText, String(sim.kills))
    this.setTxt(this.hintText, waveCallout)
    const comboLabel = !showCombo
      ? ''
      : this.comboCount >= 30
        ? `${this.comboCount}x UNSTOPPABLE!`
        : this.comboCount >= 15
          ? `${this.comboCount}x ON FIRE!`
          : `${this.comboCount}x COMBO`
    this.setTxt(this.comboText, comboLabel)
    if (showCombo) {
      const col = this.comboCount >= 30 ? '#ff6a3d' : this.comboCount >= 15 ? '#ffb830' : '#f4cf52'
      if (this.comboText.style.color !== col) this.comboText.setColor(col)
    }
    this.setTxt(this.qaText, qa.trim())
    this.briar.setVisible(sim.stats.zoneSlow > 0 || (session.save?.rank('longGrass') ?? 0) > 0)
    if (this.moatShimmer) this.moatShimmer.setVisible(sim.stats.zoneSlow > 0)
    const shopOpen = shopFloor
    const showCombatStats = liveCombat
    for (const ic of this.combatStatIcons) ic.setVisible(showCombatStats)
    for (const t of this.combatStatTexts) t.setVisible(showCombatStats)
    for (const t of this.combatStatTags) {
      if ('setVisible' in t) (t as Phaser.GameObjects.Image).setVisible(false)
    }
    if (showCombatStats && this.combatStatTexts.length >= 3) {
      this.setTxt(this.combatStatTexts[0]!, sim.stats.tapDamage.format())
      this.setTxt(this.combatStatTexts[1]!, `${critPct}%`)
      this.setTxt(this.combatStatTexts[2]!, sim.castleHp.format())
    }
    const favorites = session.save?.data.quickBuySlots ?? DEFAULT_QUICK_BUY
    for (let i = 0; i < this.quickSlots.length; i++) {
      const slot = this.quickSlots[i]!
      const nextId = favorites[i] ?? DEFAULT_QUICK_BUY[i]!
      if (slot.id !== nextId) {
        slot.id = nextId
        const def = upgradeById(nextId)
        const ic = iconForEffects(def.effects)
        slot.icon.setTexture(ic.key, ic.frame)
        slot.state = ''
      }
      slot.bg.setVisible(shopOpen)
      slot.icon.setVisible(shopOpen)
      slot.coin.setVisible(shopOpen)
      slot.cost.setVisible(shopOpen)
      if (!shopOpen) continue
      const def = upgradeById(slot.id)
      const level = sim.level(slot.id)
      const cost = sim.cost(slot.id)
      const maxed = level >= def.maxLevel || !cost
      const levels: Record<string, number> = {}
      for (const p of def.prereqs) levels[p.id] = sim.level(p.id)
      const locked = !upgradeRequirementsMet(def, levels)
      const can = !maxed && !locked && Boolean(cost && sim.gold.gte(cost))
      const label = maxed ? 'MAX' : cost!.format()
      const state = `${slot.down}:${can}:${label}:${slot.id}`
      if (state === slot.state) continue
      slot.state = state
      slot.bg.setTexture(nine(this, slot.down ? 'slot_press' : can ? 'slot_ready' : 'slot_normal', QUICK_SLOT_W, 24))
      this.setTxt(slot.cost, label)
      slot.cost.setTint(can ? C.gold : 0xffffff)
      const a = can || maxed ? 1 : 0.7
      slot.icon.setAlpha(a)
      slot.coin.setAlpha(a).setVisible(!maxed)
      slot.cost.setAlpha(a)
    }
    if (this.damageSplitText && this.damageSplitBar && this.damageSplitTap && this.damageSplitCrit && this.damageSplitTower) {
      const showSplit = sim.phase === 'combat' && this.overlay === 'none' && bdTotal > 0
      this.damageSplitText.setVisible(showSplit)
      this.damageSplitBar.setVisible(showSplit)
      this.damageSplitTap.setVisible(showSplit)
      this.damageSplitCrit.setVisible(showSplit)
      this.damageSplitTower.setVisible(showSplit)
      if (showSplit) {
        const tapPct = Math.round((bd.tap / bdTotal) * 100)
        const critShare = Math.round((bd.crit / bdTotal) * 100)
        const towerPct = Math.max(0, 100 - tapPct - critShare)
        this.setTxt(this.damageSplitText, `T${tapPct} C${critShare} W${towerPct}`)
        const barW = 88
        const wTap = Math.round((barW * tapPct) / 100)
        const wCrit = Math.round((barW * critShare) / 100)
        const wTwr = Math.max(0, barW - wTap - wCrit)
        const x0 = 381
        this.damageSplitTap.setPosition(x0, 49).setSize(Math.max(0, wTap), 3)
        this.damageSplitCrit.setPosition(x0 + wTap, 49).setSize(Math.max(0, wCrit), 3)
        this.damageSplitTower.setPosition(x0 + wTap + wCrit, 49).setSize(Math.max(0, wTwr), 3)
      }
    }
    if (
      this.powerStripText &&
      this.powerStripBar &&
      this.powerStripLegacy &&
      this.powerStripCrowns &&
      this.powerStripShop
    ) {
      const showPowerStrip =
        ((session.save?.data.legacyPrestiges ?? 0) > 0 ||
          Object.keys(session.save?.data.legacyStages ?? {}).some((id) => id !== 'legacy_heart')) &&
        this.overlay === 'none' &&
        (sim.phase === 'combat' || sim.phase === 'intermission')
      this.powerStripText.setVisible(showPowerStrip)
      this.powerStripBar.setVisible(showPowerStrip)
      this.powerStripLegacy.setVisible(showPowerStrip)
      this.powerStripCrowns.setVisible(showPowerStrip)
      this.powerStripShop.setVisible(showPowerStrip)
      if (showPowerStrip) {
        const levels = sim.exportRunState().levels
        const pct = powerSourcePercents(powerSourceSplit(sim.metaRanks, levels))
        this.powerStripSig = `${pct.L}-${pct.C}-${pct.S}`
        this.setTxt(this.powerStripText, `L${pct.L} C${pct.C} S${pct.S}`)
        const barW = 88
        const wL = Math.round((barW * pct.L) / 100)
        const wC = Math.round((barW * pct.C) / 100)
        const wS = Math.max(0, barW - wL - wC)
        const x0 = 381
        this.powerStripLegacy.setPosition(x0, 69).setSize(Math.max(0, wL), 3)
        this.powerStripCrowns.setPosition(x0 + wL, 69).setSize(Math.max(0, wC), 3)
        this.powerStripShop.setPosition(x0 + wL + wC, 69).setSize(Math.max(0, wS), 3)
      }
    }
    if (this.hornRoot && this.hornLabel && this.hornBg) {
      const unlocked = hornUnlocked(sim.bossKills)
      const showHorn = sim.phase === 'combat' && this.overlay === 'none' && unlocked
      this.hornPressEnabled = showHorn
      this.hornRoot.setVisible(showHorn)
      if (showHorn) {
        if (sim.hornSilenced) {
          const left = Math.max(0, sim.hornSilenceUntil - sim.elapsed)
          this.setTxt(this.hornLabel, `MUTE ${left.toFixed(1)}s`)
          this.hornBg.setTexture(nine(this, 'slot_press', 90, 22)).setTint(0xb48cff)
          this.hornIcon?.setTint(0xb48cff).setScale(1.25)
        } else if (sim.warHornActive > 0) {
          this.setTxt(this.hornLabel, `ROAR ${sim.warHornActive.toFixed(1)}s`)
          this.hornBg.setTexture(nine(this, 'slot_ready', 90, 22)).clearTint()
          const pulse = 1.35 + Math.sin(this.time.now / 120) * 0.08
          this.hornIcon?.clearTint().setScale(pulse)
        } else if (sim.warHornCd > 0) {
          this.setTxt(this.hornLabel, `CD ${Math.ceil(sim.warHornCd)}s`)
          this.hornBg.setTexture(nine(this, 'slot_normal', 90, 22)).setTint(0x8a8078)
          this.hornIcon?.setTint(0x6b5a4e).setScale(1.25)
        } else {
          this.setTxt(this.hornLabel, 'HORN [Q]')
          this.hornBg.setTexture(nine(this, 'slot_ready', 90, 22)).clearTint()
          this.hornIcon?.clearTint().setScale(1.35)
        }
      }
    } else {
      this.hornPressEnabled = false
    }
    if (this.waveProgressTrack && this.waveProgressFill) {
      const showProg = sim.phase === 'combat' && this.overlay === 'none'
      this.waveProgressTrack.setVisible(showProg)
      this.waveProgressFill.setVisible(showProg)
      if (showProg) {
        const ratio = sim.waveClearProgress()
        this.waveProgressFill.width = Math.max(0, Math.round(196 * ratio))
      }
    }
    if (this.bottomDetailText) {
      if (sim.phase === 'combat' && this.overlay === 'none') {
        const left = Math.max(0, Math.round((1 - sim.waveClearProgress()) * 100))
        const alive = sim.enemies.filter((e) => e.state !== 'dead').length
        const tip =
          sim.warHornActive > 0
            ? `Roaring · ${alive} alive`
            : hornUnlocked(sim.bossKills)
              ? `${left}% remaining · ${alive} alive`
              : `${left}% remaining · Horn locked until first boss`
        this.setTxt(this.bottomDetailText, tip)
        this.bottomDetailText.setMaxWidth(hornUnlocked(sim.bossKills) ? 180 : 280)
        this.bottomDetailText.setVisible(true)
      } else if (sim.phase === 'intermission' && this.overlay === 'none') {
        this.setTxt(this.bottomDetailText, 'Quick-buy favorites · pin upgrades in the shop')
        this.bottomDetailText.setMaxWidth(280)
        this.bottomDetailText.setVisible(true)
      } else {
        this.bottomDetailText.setVisible(false)
      }
    }
    this.applyHudVisibility(liveCombat, shopFloor)
  }

  private applyHudVisibility(liveCombat: boolean, shopFloor: boolean): void {
    const showFloor = liveCombat || shopFloor
    this.hudRoot?.setVisible(showFloor)
    this.topHud?.setVisible(liveCombat)
    this.playfieldFrame?.setVisible(liveCombat)
    this.relicBar?.setVisible(showFloor)
    if (this.slotRoot) this.slotRoot.setVisible(showFloor)
    if (!liveCombat) {
      this.nibRoot?.setVisible(false)
      this.enemyBarkRoot?.setVisible(false)
      this.hintText?.setVisible(false)
    } else {
      this.hintText?.setVisible(true)
    }
  }

  private refreshRelicBar(): void {
    if (!this.relicBar) return
    this.relicBar.removeAll(true)
    const held = session.sim?.relics ?? []
    if (held.length === 0) {
      // Inside the wood strip (not above it) so the caption is not clipped.
      this.relicBar.add(txt(this, 2, 6, 'Relics', 'body', C.cream).setOrigin(0, 0))
    }
    for (let i = 0; i < RELIC_SLOTS; i++) {
      const h = held[i]
      const x = i * RELIC_STEP
      this.relicBar.add(this.add.image(x, 0, 'relic_frames', h ? 'hud_slot' : 'hud_slot_empty').setOrigin(0, 0))
      if (!h) continue
      const def = relicById(h.id)
      if (!def) continue
      addRelicFrame(this, this.relicBar, x + 12, 12, def.tier)
      this.relicBar.add(this.add.image(x + 12, 12, 'relics', def.iconKey).setOrigin(0.5, 0.5))
      if (h.stacks > 1) this.relicBar.add(txt(this, x + 16, 12, `${h.stacks}`, 'light'))
    }
    if (held.length > RELIC_SLOTS) this.relicBar.add(txt(this, RELIC_SLOTS * RELIC_STEP + 2, 6, `+${held.length - RELIC_SLOTS}`, 'light'))
  }

  private syncCastle(delta: number): void {
    const sim = session.sim
    if (!sim) return
    const ratio = sim.castleHp.toNumber() / Math.max(1, sim.stats.maxHp.toNumber())
    const state = ratio <= 0 ? 'rubble' : ratio < 0.4 ? 'damaged' : ratio < 0.75 ? 'cracked' : 'pristine'
    const tier = CASTLE_TIERS[Math.max(0, Math.min(CASTLE_TIERS.length - 1, sim.castleTier()))]
    const frame = `${tier}_${state}`
    if (this.comboTimerMs > 0) {
      this.comboTimerMs = Math.max(0, this.comboTimerMs - delta)
      if (this.comboTimerMs === 0) this.comboCount = 0
    }
    if (this.waveHintTimerMs > 0) this.waveHintTimerMs = Math.max(0, this.waveHintTimerMs - delta)
    if (this.reviveGoldFlash > 0) this.reviveGoldFlash = Math.max(0, this.reviveGoldFlash - delta)
    if (this.castleFlash > 0) {
      this.castleFlash -= delta
      this.castle.setTintFill(this.reviveGoldFlash > 0 ? 0xffd35a : 0xfff6dc)
    } else {
      this.castle.clearTint()
      if (this.castle.frame.name !== frame) this.castle.setFrame(frame)
    }
    if (sim.warHornActive > 0 && !readSettings().reducedMotion) {
      this.warHornPulseMs -= delta
      if (this.warHornPulseMs <= 0) {
        this.warHornPulseMs = 400
        this.spawnWarHornSpeedLines()
      }
    } else {
      this.warHornPulseMs = 0
    }
    this.tickAmbientMotes(delta, this.envLook ?? resolveEnvLook(sim, (k) => this.textures.exists(k)))
    if (this.autoNextWave && sim.phase === 'recap' && this.overlay === 'none' && this.splashQueue.length === 0 && sim.pendingRelicSplashes.length === 0) {
      const gate = evaluateAutoNextGate(sim, this.autoNextAckWave)
      if (gate.shouldPause) {
        this.autoNextWave = false
        this.autoNextTimerMs = 0
        // Boss gates are one-shot; doctrine fork must keep pausing until a pick is made.
        if (gate.reason === 'boss_gate') this.autoNextAckWave = sim.wave + 1
        // Recap covers Nib — open shop for the doctrine fork and use the HUD hint for both gates.
        if (gate.reason === 'doctrine_fork') {
          this.shopTab = 'tap'
          this.continueFromRecap()
        }
        if (gate.message) this.flashHint(gate.message)
      } else if (this.autoNextTimerMs <= 0) {
        this.autoNextTimerMs = 1400
      } else {
        this.autoNextTimerMs -= delta
        if (this.autoNextTimerMs <= 0) {
          sim.openShop()
          sim.beginNextWave()
          session.save?.saveActiveRun(sim.exportRunState())
        }
      }
    } else if (sim.phase !== 'recap') {
      this.autoNextTimerMs = 0
    }
  }

  // ------------------------------------------------------------------ overlays

  private setOverlay(next: Overlay): void {
    if (next !== 'settings') this.resetConfirm = false
    if (next !== this.overlay) resetScroll()
    this.overlay = next
    this.shown = ''
  }

  private continueFromRecap(): void {
    const sim = session.sim
    if (!sim || sim.phase !== 'recap') return
    this.shopTab = 'tap'
    sim.openShop()
    session.save?.saveActiveRun(sim.exportRunState())
  }

  private ctx(sim: RunSim): ScreenCtx {
    return {
      scene: this,
      root: this.shopRoot,
      ui: this.ui,
      sim,
      redraw: () => {
        this.redrawTick += 1
      },
      close: () => this.setOverlay(sim.phase === 'combat' && this.overlay !== 'pause' && this.overlay !== 'none' ? 'pause' : 'none'),
    }
  }

  private layout(sim: RunSim): void {
    this.ui.clear()
    session.wheel = null
    this.shopRoot.removeAll(true)
    this.refreshRelicBar()
    this.overlay = sanitizeOverlayForPhase(this.overlay, sim.phase)
    sim.paused = sim.phase === 'combat' && this.overlay !== 'none'
    // With no overlay the HUD (pause, quick-buy, relic strip) stays live above the shop/recap modal.
    const hudOnTop = this.overlay === 'none'
    if (!hudOnTop) this.addHudControls(sim)
    const ctx = this.ctx(sim)
    try {
      this.drawScreens(ctx, sim)
    } finally {
      if (hudOnTop) this.addHudControls(sim)
    }
  }

  private drawScreens(ctx: ScreenCtx, sim: RunSim): void {
    if (sim.phase === 'ended' && sim.result) {
      this.splashQueue = []
      this.drawEnd(ctx, sim.result)
      return
    }
    if (sim.phase === 'recap' && this.overlay === 'none') {
      this.flushWorldRelics()
      this.queueUnlockSplashes(sim)
      this.splashQueue.push(...sim.consumePendingRelicSplashes())
      const next = this.splashQueue[0]
      const def = next ? relicById(next) : undefined
      if (def) {
        const stacks = sim.relics.find((r) => r.id === def.id)?.stacks ?? 1
        drawRelicSplash(this, this.shopRoot, this.ui, def, stacks, () => {
          this.splashQueue.shift()
          this.shown = ''
        }, sim.relics)
        return
      }
      this.splashQueue = []
      const unlock = this.unlockSplashQueue[0]
      if (unlock) {
        this.drawUnlockSplash(ctx, unlock)
        return
      }
      drawRecap(ctx, () => this.continueFromRecap())
      return
    }
    if (sim.phase === 'intermission') {
      this.queueUnlockSplashes(sim)
      if (this.overlay === 'none' && this.unlockSplashQueue[0]) {
        this.drawUnlockSplash(ctx, this.unlockSplashQueue[0])
        return
      }
      if (this.overlay === 'chamber') {
        drawRelicChamber(this, this.shopRoot, this.ui, {
          mode: 'run',
          held: sim.relics,
          discovered: session.save?.data.discoveredRelics ?? [],
          sim,
          onClose: () => this.setOverlay('none'),
        })
        return
      }
      if (this.overlay === 'tavern') {
        return drawTavern(ctx, {
          tab: this.tavernTab,
          setTab: (t) => {
            this.tavernTab = t
            this.shown = ''
          },
        })
      }
      if (this.overlay === 'dice') {
        return drawDice(ctx, {
          bet: this.diceBet,
          setBet: (n) => {
            this.diceBet = Math.max(1, Math.floor(n))
            this.diceDeny = null
            this.shown = ''
          },
          last: this.lastDice,
          deny: this.diceDeny,
          tumbleKey: this.diceTumbleKey,
        })
      }
      if (this.overlay === 'lab') return drawLab(ctx)
      if (
        this.overlay === 'none' ||
        this.overlay === 'pause' ||
        this.overlay === 'controls' ||
        this.overlay === 'settings' ||
        this.overlay === 'stats' ||
        this.overlay === 'retreat' ||
        this.overlay === 'quit'
      ) {
        drawShop(ctx, {
          tab: this.shopTab,
          setTab: (t) => {
            this.shopTab = t
            resetScroll()
            this.shown = ''
          },
          openTavern: () => {
            this.tavernTab = 'bar'
            beginTavernVisit()
            this.setOverlay('tavern')
          },
          openLab: () => this.setOverlay('lab'),
          openRelics: () => this.setOverlay('chamber'),
        })
      }
    }
    this.drawPauseFamily(ctx, sim)
  }

  private queueUnlockSplashes(sim: RunSim): void {
    for (const splash of unlockSplashesFor(sim.highestCleared, sim.bossKills, this.unlockSplashSeen)) {
      this.unlockSplashSeen.add(splash.id)
      this.unlockSplashQueue.push(splash)
    }
  }

  private drawUnlockSplash(ctx: ScreenCtx, splash: UnlockSplash): void {
    const { scene, root, ui } = ctx
    root.add(scene.add.rectangle(0, 0, 640, 360, C.night, 0.55).setOrigin(0, 0))
    ui.add({ x: 0, y: 0, w: 640, h: 360, silent: true })
    root.add(scene.add.image(170, 96, nine(scene, 'modal', 300, 150)).setOrigin(0, 0))
    root.add(txt(scene, 320, 118, splash.title, 'title').setOrigin(0.5, 0))
    root.add(txt(scene, 190, 150, splash.body, 'body').setMaxWidth(260))
    new Btn(scene, root, ui, 245, 210, 150, 26, {
      label: 'Got it',
      variant: 'gold',
      onPress: () => {
        this.unlockSplashQueue.shift()
        this.shown = ''
      },
    })
  }

  private drawPauseFamily(ctx: ScreenCtx, sim: RunSim): void {
    const back = () => this.setOverlay(sim.phase === 'combat' ? 'pause' : 'none')
    switch (this.overlay) {
      case 'pause':
        drawPause(
          { ...ctx, close: () => this.setOverlay('none') },
          {
            onResume: () => this.setOverlay('none'),
            onControls: () => this.setOverlay('controls'),
            onSettings: () => this.setOverlay('settings'),
            onStats: () => this.setOverlay('stats'),
            onRetreat: () => this.setOverlay('retreat'),
            onQuit: () => this.setOverlay('quit'),
          },
        )
        break
      case 'controls':
        drawControls({ ...ctx, close: () => this.setOverlay('pause') }, { onBack: () => this.setOverlay('pause') })
        break
      case 'settings':
        drawSettings(
          { ...ctx, close: back },
          {
            confirming: this.resetConfirm,
            setConfirming: (v) => {
              this.resetConfirm = v
              this.shown = ''
            },
            onReset: () => {
              const save = session.save
              session.sim = null
              void save?.wipe().then(() => this.scene.start('meta', { screen: 'main' }))
            },
            onControls: () => this.setOverlay('controls'),
          },
        )
        break
      case 'stats':
        drawStats({ ...ctx, close: back })
        break
      case 'retreat': {
        const pending = crownsFor({
          clearedWaves: sim.highestCleared,
          bosses: sim.bossKills,
          crownMult: sim.stats.crownMult,
        })
        const retreatBody =
          pending.toNumber() > 0
            ? `End this run and bank ${pending.format()} crowns earned so far.`
            : sim.highestCleared > 0
              ? `End this run. Cleared wave ${sim.highestCleared} — crowns start paying from wave 2.`
              : 'End this run now. No crowns yet — clear at least wave 2 to bank some.'
        drawConfirm(
          { ...ctx, close: back },
          {
            title: 'Retreat?',
            body: retreatBody,
            yes: 'Retreat',
            no: 'Stay',
            onYes: () => {
              this.overlay = 'none'
              sim.forfeit()
            },
            onNo: back,
          },
        )
        break
      }
      case 'quit':
        drawConfirm(
          { ...ctx, close: back },
          {
            title: 'Save & exit to menu?',
            body: 'Your run is saved at the start of this wave. Resume it from the main menu. Use Quit on the title screen to close the app.',
            yes: 'Exit to menu',
            no: 'Stay',
            danger: false,
            onYes: () => this.saveAndExit(),
            onNo: back,
          },
        )
        break
      default:
        break
    }
  }

  private saveAndExit(): void {
    const sim = session.sim
    if (sim && sim.phase !== 'ended') session.save?.saveActiveRun(sim.exportRunState())
    session.sim = null
    this.scene.start('meta', { screen: 'main' })
  }

  private drawEnd(ctx: ScreenCtx, result: RunEndPayload): void {
    drawGameOver(ctx, result, this.bestAtStart, {
      onMenu: () => {
        session.sim = null
        this.scene.start('meta', { screen: 'main' })
      },
      onCrownTree: () => {
        session.sim = null
        this.scene.start('meta', { screen: 'crown' })
      },
      onLegacy: () => {
        session.sim = null
        this.scene.start('meta', { screen: 'legacy' })
      },
      onRetry: () => startNewRun(this),
    })
  }

  // ------------------------------------------------------------------ dev screen router

  /** Dev/QA: jump straight to a screen. Returns a note on failure. */
  openScreen(id: string): string | null {
    const sim = session.sim
    if (!sim) return 'No run'
    if (id.startsWith('menu')) {
      if (sim.phase !== 'ended') session.save?.saveActiveRun(sim.exportRunState())
      this.scene.start('meta', { screen: id.split(':')[1] ?? 'main' })
      return null
    }
    if (id === 'gameover') {
      sim.forfeit()
      this.overlay = 'none'
      this.shown = ''
      return null
    }
    if (sim.phase === 'ended') return 'Run ended; start a new run'
    const toIntermission = () => {
      if (sim.phase === 'combat') sim.skipWave()
      if (sim.phase === 'recap') {
        this.splashQueue = []
        sim.consumePendingRelicSplashes()
        sim.openShop()
      }
    }
    const toRecap = () => {
      if (sim.phase === 'combat') sim.skipWave()
      sim.phase = 'recap'
    }
    switch (id) {
      case 'hud':
        if (sim.phase !== 'combat') {
          toIntermission()
          sim.beginNextWave()
        }
        this.setOverlay('none')
        break
      case 'shop':
      case 'shop:tap':
      case 'shop:castle':
      case 'shop:env':
      case 'shop:stats':
        toIntermission()
        this.shopTab = (id.split(':')[1] as ShopTab) ?? 'tap'
        this.setOverlay('none')
        break
      case 'recap':
        toRecap()
        this.setOverlay('none')
        break
      case 'splash': {
        toRecap()
        const unheld = RELICS.filter((r) => !sim.relics.some((h) => h.id === r.id))
        const pick = unheld[Math.floor(Math.random() * unheld.length)] ?? RELICS[0]
        sim.grantRelic(pick.id)
        this.setOverlay('none')
        break
      }
      case 'chamber':
      case 'tavern':
      case 'lab':
        toIntermission()
        if (id === 'tavern') this.tavernTab = 'bar'
        this.setOverlay(id)
        break
      case 'dice':
        toIntermission()
        this.tavernTab = 'bar'
        this.setOverlay('tavern')
        session.bus.emit('onRequestEnterGamble', {})
        break
      case 'pause':
      case 'controls':
      case 'settings':
      case 'stats':
      case 'retreat':
      case 'quit':
        this.setOverlay(id as Overlay)
        break
      default:
        return `Unknown screen ${id}`
    }
    this.shown = ''
    return null
  }

  /** A relic still lying on the field when the wave ends is picked up before the recap/splash. */
  private flushWorldRelics(): void {
    for (const r of [...this.worldRelics]) r.collect()
    for (const r of this.worldRelicsInFlight.splice(0)) r()
  }

  private syncActors(delta: number): void {
    const sim = session.sim
    if (!sim) return
    this.syncKeepArchers()
    const activeUids = this.liveActorUids
    activeUids.clear()
    for (const enemy of sim.enemies) activeUids.add(enemy.uid)
    for (const [uid, actor] of this.actors.entries()) {
      if (!activeUids.has(uid) && !actor.dying) {
        actor.carrierMark?.destroy()
        actor.sprite.destroy()
        this.actors.delete(uid)
      }
    }
    const arts = atlases(this)
    const pulse = 0.55 + Math.sin(this.time.now / 220) * 0.35
    for (const enemy of sim.enemies) {
      let actor = this.actors.get(enemy.uid)
      if (!actor) {
        const def = enemyById(enemy.defId)
        const atlasKey = resolveFactionAtlasKey(def.artKey, def.faction)
        const art = arts.get(atlasKey) ?? arts.get(def.artKey)
        if (!art) continue
        const sprite = this.add.sprite(enemy.x, enemy.y, art.key, `${art.key}_walk_0`).setOrigin(art.pivot.x, art.pivot.y)
        const spawnScale = enemyVisualScale(art.frameWidth, art.frameHeight)
        sprite.setScale(spawnScale, spawnScale)
        sprite.play(`${art.key}:walk`)
        this.world.add(sprite)
        actor = { sprite, art, flash: 0, squash: 0, dying: false }
        this.actors.set(enemy.uid, actor)
        session.save?.discover(def.id)
      }
      if (actor.recoil && actor.recoil > 0) {
        actor.recoil = Math.max(0, actor.recoil - delta * 0.065)
      }
      if (actor.specialLockMs && actor.specialLockMs > 0) {
        actor.specialLockMs = Math.max(0, actor.specialLockMs - delta)
      }
      this.tickMoleBurrow(actor, enemy, delta)
      const burrowY = actor.burrow === 'diving' || actor.burrow === 'under' || actor.burrow === 'rising'
        ? this.moleBurrowOffset(actor)
        : 0
      const jabX = enemy.state === 'attack' && !actor.specialLockMs ? this.gateBiteOffset(actor, delta) : 0
      if (enemy.state !== 'attack') actor.attackPhase = 0
      const sx = Math.round(enemy.x + (actor.recoil ?? 0) + jabX)
      const sy = Math.round(enemy.y + burrowY)
      actor.sprite.setPosition(sx, sy)
      actor.sprite.setDepth(180 + enemy.y)
      // Relic carrier telegraph: soft sparkle above the chosen enemy.
      if (enemy.carryingRelicId) {
        if (!actor.carrierMark) {
          actor.carrierMark = this.add
            .image(sx, sy - 28, 'ui_kit3', 'sparkle')
            .setDepth(400)
            .setTint(0xffd35a)
          this.world.add(actor.carrierMark)
        }
        actor.carrierMark.setPosition(sx, sy - (enemy.boss ? 48 : 30)).setAlpha(pulse).setVisible(true)
      } else if (actor.carrierMark) {
        actor.carrierMark.destroy()
        actor.carrierMark = undefined
      }
      if (actor.flash > 0) {
        actor.flash -= delta
        if (!actor.sprite.isTinted) actor.sprite.setTintFill(0xfff6dc)
        if (actor.flash <= 0) actor.sprite.clearTint()
      } else if (!actor.dying) {
        if (sim.warHornActive > 0) {
          if (!actor.sprite.isTinted) actor.sprite.setTint(0xffe08a)
        } else if (enemy.enraged) {
          actor.sprite.setTint(0xff8b7a)
        } else if (actor.sprite.isTinted) {
          actor.sprite.clearTint()
        }
        if (!(actor.specialLockMs && actor.specialLockMs > 0) && actor.burrow !== 'under' && actor.burrow !== 'diving') {
          const hasAttack = this.anims.exists(`${actor.art.key}:attack`)
          const preferAttack = enemy.state === 'attack' && hasAttack
          // Prefer attack strip on gate contact; idle is only a no-frames fallback (never walk loops).
          const animName = preferAttack ? 'attack' : enemy.state === 'attack' ? 'idle' : 'walk'
          const key = `${actor.art.key}:${animName}`
          const cur = actor.sprite.anims.currentAnim?.key
          // Don't clobber a one-shot hit/death mid-play; resume attack/idle next tick.
          if (cur !== key && cur !== `${actor.art.key}:hit` && cur !== `${actor.art.key}:death`) {
            actor.sprite.play(key)
          }
        }
      }
      if (actor.burrow === 'diving' || actor.burrow === 'under' || actor.burrow === 'rising') {
        const a = actor.burrow === 'under' ? 0.15 : actor.burrow === 'diving' ? 0.45 : 0.7
        actor.sprite.setAlpha(a)
      } else if (actor.sprite.alpha !== 1) {
        actor.sprite.setAlpha(1)
      }
      const baseScale = enemyVisualScale(actor.art.frameWidth, actor.art.frameHeight)
      const hasAttackStrip = this.anims.exists(`${actor.art.key}:attack`)
      if (actor.squash > 0) {
        actor.squash -= delta
        const k = Math.max(0, actor.squash / juice.squash.durationMs)
        actor.sprite.setScale(
          baseScale * (1 + (juice.squash.scaleX - 1) * k),
          baseScale * (1 + (juice.squash.scaleY - 1) * k),
        )
      } else if (
        enemy.state === 'attack' &&
        !hasAttackStrip &&
        !(actor.specialLockMs && actor.specialLockMs > 0)
      ) {
        // Gate bite fallback: punchy squash-forward jab when atlas has no attack frames.
        const phase = actor.attackPhase ?? 0
        const jab = Math.sin(phase * Math.PI * 2)
        actor.sprite.setScale(
          baseScale * (1.12 + jab * 0.14),
          baseScale * (0.82 - jab * 0.08),
        )
      } else if (actor.sprite.scaleX !== baseScale || actor.sprite.scaleY !== baseScale) {
        actor.sprite.setScale(baseScale, baseScale)
      }
    }
    this.bars.clear()
    for (const enemy of sim.enemies) this.drawBar(enemy)
    this.boxes.clear()
    if (session.showHitboxes) {
      this.boxes.lineStyle(1, 0xff44aa, 1)
      for (const enemy of sim.enemies) {
        const sizeKey = enemyById(enemy.defId).size
        const size = Math.round((sizeKey === 'boss' ? 44 : sizeKey === 'elite' ? 30 : 22) * ENEMY_SCALE_BASE)
        this.boxes.strokeRect(Math.round(enemy.x - size / 2), Math.round(enemy.y - size), size, size)
      }
    }
  }

  private drawBar(enemy: EnemyInst): void {
    drawEnemyBar(this.bars, enemy, this.time.now)
  }

  private initNibBubble(): void {
    const c = this.add.container(98, GROUND_Y - 102).setDepth(495).setVisible(false)
    const bg = this.add.rectangle(0, 0, 176, 20, 0xfff6dc, 0.94).setStrokeStyle(1, 0x2a1a14, 1).setOrigin(0.5, 0.5)
    const tail = this.add.rectangle(-16, 11, 5, 4, 0xfff6dc, 0.94).setStrokeStyle(1, 0x2a1a14, 1).setOrigin(0.5, 0.5)
    const label = txt(this, 0, 0, '', 'bold', C.woodDark).setOrigin(0.5, 0.5)
    c.add([tail, bg, label])
    this.world.add(c)
    this.nibRoot = c
    this.nibText = label
  }

  private initEnemyBark(): void {
    const c = this.add.container(0, 0).setDepth(496).setVisible(false)
    const bg = this.add.rectangle(0, 0, 72, 16, 0xfff6dc, 0.92).setStrokeStyle(1, 0x2a1a14, 1).setOrigin(0.5, 0.5)
    const label = txt(this, 0, 0, '', 'bold', C.woodDark).setOrigin(0.5, 0.5)
    c.add([bg, label])
    this.world.add(c)
    this.enemyBarkRoot = c
    this.enemyBarkText = label
  }

  private maybeEnemyBark(defId: string, x: number, y: number, crit: boolean): void {
    const now = this.time.now
    if (now - this.lastEnemyBarkAt < 1600) return
    const chance = crit ? 0.28 : 0.12
    if (Math.random() > chance) return
    const def = enemyById(defId)
    if (!def?.barks?.length) return
    this.lastEnemyBarkAt = now
    this.showEnemyBark(def.barks[Math.floor(Math.random() * def.barks.length)]!, x, y)
  }

  private showEnemyBark(line: string, x: number, y: number): void {
    if (!this.enemyBarkRoot || !this.enemyBarkText || this.overlay !== 'none') return
    this.enemyBarkText.setText(line)
    const bg = this.enemyBarkRoot.list[0] as Phaser.GameObjects.Rectangle | undefined
    if (bg) bg.setSize(Math.min(140, Math.max(48, Math.ceil(this.enemyBarkText.width) + 12)), 16)
    this.enemyBarkRoot.setPosition(Math.round(x), Math.round(y - 36)).setVisible(true).setAlpha(0).setScale(0.85)
    this.tweens.killTweensOf(this.enemyBarkRoot)
    this.tweens.add({ targets: this.enemyBarkRoot, alpha: 1, scale: 1, duration: 120, ease: 'Back.easeOut' })
    this.enemyBarkTimer?.remove(false)
    this.enemyBarkTimer = this.time.delayedCall(1100, () => {
      if (!this.enemyBarkRoot?.scene) return
      this.tweens.add({
        targets: this.enemyBarkRoot,
        alpha: 0,
        duration: 160,
        onComplete: () => this.enemyBarkRoot?.setVisible(false),
      })
    })
  }

  private showNibBark(line: string): void {
    if (!this.nibRoot || !this.nibText || this.overlay !== 'none') return
    if (session.sim?.phase !== 'combat') return
    this.nibText.setText(line)
    const bg = this.nibRoot.list[1] as Phaser.GameObjects.Rectangle | undefined
    if (bg) bg.setSize(Math.min(230, Math.max(120, Math.ceil(this.nibText.width) + 16)), 20)
    this.nibRoot.setVisible(true).setAlpha(0).setScale(0.9)
    this.tweens.killTweensOf(this.nibRoot)
    this.tweens.add({ targets: this.nibRoot, alpha: 1, scale: 1, duration: 160, ease: 'Back.easeOut' })
    this.nibTimer?.remove(false)
    this.nibTimer = this.time.delayedCall(3200, () => {
      if (!this.nibRoot?.scene) return
      this.tweens.add({
        targets: this.nibRoot,
        alpha: 0,
        duration: 240,
        onComplete: () => this.nibRoot?.setVisible(false),
      })
    })
  }

  private legacyTowerPillarRanks(): number {
    const ranks = session.sim?.metaRanks
    if (!ranks) return 0
    let sum = 0
    for (const [k, v] of Object.entries(ranks)) {
      if (k.startsWith('leg_tower_') || k.startsWith('leg_bastion_')) sum += Number(v) || 0
    }
    return sum
  }

  private syncKeepArchers(): void {
    const visible = visibleKeepArcherCount(session.sim?.stats.towerDps ?? 0, this.legacyTowerPillarRanks())
    for (let i = 0; i < this.keepArchers.length; i++) {
      this.keepArchers[i]?.setVisible(i < visible)
    }
  }

  private spawnTowerVolley(tx: number, ty: number): void {
    const dps = session.sim?.stats.towerDps ?? 0
    const legacyTower = this.legacyTowerPillarRanks()
    const reduced = readSettings().reducedMotion
    const count = reduced ? 1 : Math.max(1, Math.min(6, 1 + Math.floor(dps / 8) + Math.min(2, legacyTower)))
    const active = this.keepArchers.filter((a) => a.visible)
    for (let i = 0; i < count; i++) {
      const archer = active.length > 0 ? active[i % active.length] : undefined
      const ox = archer ? archer.x + 8 : CASTLE_X + 22
      const oy0 = archer ? archer.y - 12 : GROUND_Y - 62
      const oy = -4 + (i - count / 2) * 6
      const fire = () => {
        if (!this.scene) return
        this.spawnTowerArrow(tx, ty + oy, ox, oy0)
        if (archer && !reduced) {
          this.tweens.killTweensOf(archer)
          archer.setScale(0.92, 1.06)
          this.tweens.add({ targets: archer, scaleX: 1, scaleY: 1, duration: 90, ease: 'Quad.easeOut' })
        }
      }
      if (i === 0) fire()
      else this.time.delayedCall(i * (legacyTower > 0 ? 32 : 45), fire)
    }
    this.juiceRig?.burst(tx, ty, reduced ? 1 : 3, 0xf6e6c2)
  }

  private spawnTowerArrow(tx: number, ty: number, originX = CASTLE_X + 22, originY = GROUND_Y - 62): void {
    const sx = originX
    const sy = originY
    const reduced = readSettings().reducedMotion
    // Procedural bolt streak (no dedicated bolt atlas yet): dark core + bright shaft for keep-distance read.
    const shaft = this.add.rectangle(sx, sy, reduced ? 9 : 12, reduced ? 2 : 3, 0xfff6dc, 1).setStrokeStyle(1, 0x2a1a14, 0.95).setDepth(460)
    const tip = this.add.rectangle(sx, sy, 4, 4, 0xffd35a, 1).setDepth(461)
    this.world.add(shaft)
    this.world.add(tip)
    let trail: Phaser.GameObjects.Image | undefined
    if (!reduced && this.textures.exists('ui_kit3') && this.textures.get('ui_kit3').has('sparkle')) {
      trail = this.add.image(sx, sy, 'ui_kit3', 'sparkle').setTint(0xf6e6c2).setAlpha(0.85).setScale(0.9).setDepth(459)
      this.world.add(trail)
    }
    const state = { t: 0 }
    this.tweens.add({
      targets: state,
      t: 1,
      duration: reduced ? 160 : 240,
      ease: 'Linear',
      onUpdate: () => {
        if (!shaft.scene) return
        const u = state.t
        const arc = Math.sin(u * Math.PI) * (reduced ? 16 : 28)
        const x = sx + (tx - sx) * u
        const y = sy + (ty - sy) * u - arc
        const dx = tx - sx
        const dy = ty - sy - Math.cos(u * Math.PI) * (reduced ? 16 : 28) * Math.PI
        const rot = Math.atan2(dy, dx)
        shaft.setPosition(x, y).setRotation(rot)
        tip.setPosition(x + Math.cos(rot) * 5, y + Math.sin(rot) * 5).setRotation(rot)
        if (trail?.scene) {
          trail.setPosition(x - Math.cos(rot) * 8, y - Math.sin(rot) * 8).setAlpha(0.85 * (1 - u * 0.55))
        }
      },
      onComplete: () => {
        shaft.destroy()
        tip.destroy()
        trail?.destroy()
      },
    })
  }

  private spawnComboCelebration(tier: 'onFire' | 'unstoppable'): void {
    const col = tier === 'unstoppable' ? 0xff6a3d : 0xffb830
    const alpha = juice.comboFx?.edgeAlpha ?? 0.16
    const reduced = readSettings().reducedMotion
    const edge = this.add.graphics().setDepth(905)
    const inset = reduced ? 10 : 8
    const thick = reduced ? 10 : tier === 'unstoppable' ? 18 : 14
    edge.fillStyle(col, alpha)
    edge.fillRect(0, 0, 640, thick)
    edge.fillRect(0, 360 - thick, 640, thick)
    edge.fillRect(0, thick, thick, 360 - thick * 2)
    edge.fillRect(640 - thick, thick, thick, 360 - thick * 2)
    // Soft inner lip so the frame reads as field-edge, not a flat wash.
    edge.lineStyle(2, col, Math.min(0.55, alpha * 2.2))
    edge.strokeRect(inset, inset, 640 - inset * 2, 360 - inset * 2)

    const sparkles: Phaser.GameObjects.Image[] = []
    const canSparkle = this.textures.exists('ui_kit3') && this.textures.get('ui_kit3').has('sparkle')
    if (canSparkle) {
      const spots =
        tier === 'unstoppable'
          ? [
              [36, 28],
              [604, 28],
              [36, 332],
              [604, 332],
              [320, 22],
              [320, 338],
            ]
          : [
              [48, 30],
              [592, 30],
              [48, 330],
              [592, 330],
            ]
      for (const [sx, sy] of spots) {
        const s = this.add
          .image(sx!, sy!, 'ui_kit3', 'sparkle')
          .setTint(col)
          .setDepth(906)
          .setAlpha(reduced ? 0.9 : 1)
          .setScale(reduced ? 1 : 1.15)
        sparkles.push(s)
      }
    }

    if (reduced) {
      this.time.delayedCall(280, () => {
        edge.destroy()
        for (const s of sparkles) s.destroy()
      })
      return
    }

    this.tweens.add({
      targets: [edge, ...sparkles],
      alpha: 0,
      duration: tier === 'unstoppable' ? 520 : 420,
      ease: 'Quad.easeOut',
      onComplete: () => {
        edge.destroy()
        for (const s of sparkles) s.destroy()
      },
    })
    if (!reduced) {
      for (const s of sparkles) {
        this.tweens.add({
          targets: s,
          scale: 1.45,
          duration: 180,
          yoyo: true,
          ease: 'Sine.easeOut',
        })
      }
    }
    this.juiceRig?.burst(320, 100, tier === 'unstoppable' ? 16 : 10, col)
    this.juiceRig?.nudge(tier === 'unstoppable' ? 2 : 1.2, 140)
    if (this.comboText) {
      this.tweens.killTweensOf(this.comboText)
      this.comboText.setScale(1.35)
      this.tweens.add({ targets: this.comboText, scale: 1, duration: 220, ease: 'Back.easeOut' })
    }
  }

  private spawnShamanHealFx(x: number, y: number): void {
    const ring = this.add.circle(x, y, 10, 0x5fe87a, 0.22).setStrokeStyle(2, 0x7eff96, 0.9).setDepth(455)
    this.world.add(ring)
    this.tweens.add({
      targets: ring,
      scale: 4.5,
      alpha: 0,
      duration: 480,
      ease: 'Cubic.Out',
      onComplete: () => ring.destroy(),
    })
  }

  private spawnWarHornFx(): void {
    const mouthX = CASTLE_X + 24
    const mouthY = GROUND_Y - 54
    const reduced = readSettings().reducedMotion
    // Directional gold cone from the gate toward the field.
    const cone = this.add.triangle(mouthX + 16, mouthY, 0, -16, 0, 16, 130, 0, 0xffd35a, 0.32).setDepth(468)
    this.world.add(cone)
    this.tweens.add({
      targets: cone,
      alpha: 0,
      scaleX: reduced ? 1.1 : 1.45,
      scaleY: reduced ? 1.05 : 1.2,
      duration: reduced ? 280 : 420,
      ease: 'Cubic.Out',
      onComplete: () => cone.destroy(),
    })
    const rings = reduced ? 1 : 2
    for (let i = 0; i < rings; i++) {
      const ring = this.add.circle(mouthX, mouthY, 14, 0xffd35a, 0.22).setStrokeStyle(2, 0xffea94, 0.95).setDepth(470)
      this.world.add(ring)
      this.tweens.add({
        targets: ring,
        scale: 6.5,
        alpha: 0,
        delay: i * 130,
        duration: 520,
        ease: 'Cubic.Out',
        onComplete: () => ring.destroy(),
      })
    }
    if (!reduced) this.spawnWarHornSpeedLines()
    this.juiceRig?.nudge(juice.shake.warHornPx ?? 2.5, juice.shake.warHornMs ?? 180)
  }

  private spawnWarHornSpeedLines(): void {
    if (readSettings().reducedMotion) return
    for (let i = 0; i < 5; i++) {
      const line = this.add
        .rectangle(CASTLE_X + 50, GROUND_Y - 28 - i * 9, 36 + (i % 2) * 10, 1.5, 0xffea94, 0.7)
        .setDepth(469)
      this.world.add(line)
      this.tweens.add({
        targets: line,
        x: line.x + 150 + i * 12,
        alpha: 0,
        duration: 260 + i * 35,
        ease: 'Quad.easeOut',
        onComplete: () => line.destroy(),
      })
    }
  }

  private spawnBossSpecialFx(x: number, y: number, kind: BossSpecialKind): void {
    const col =
      kind === 'rally'
        ? 0xffd35a
        : kind === 'silence'
          ? 0xb48cff
          : kind === 'shield_break'
            ? 0x5be7ff
            : kind === 'colossus_slam'
              ? 0xff5a6a
              : 0xff7a45
    const ring = this.add.circle(x, y, 14, col, 0.25).setStrokeStyle(2, col, 0.95).setDepth(456)
    this.world.add(ring)
    this.tweens.add({
      targets: ring,
      scale: 4.2,
      alpha: 0,
      duration: 520,
      ease: 'Cubic.Out',
      onComplete: () => ring.destroy(),
    })
    if (kind === 'silence' && !readSettings().reducedMotion) {
      for (let i = 0; i < 3; i++) {
        const halo = this.add.circle(x, y - 8, 8 + i * 4, 0xb48cff, 0.12).setStrokeStyle(1, 0xd4b8ff, 0.8).setDepth(457)
        this.world.add(halo)
        this.tweens.add({
          targets: halo,
          scale: 3.2,
          alpha: 0,
          delay: i * 70,
          duration: 480,
          onComplete: () => halo.destroy(),
        })
      }
    }
    if (!readSettings().reducedMotion) {
      this.juiceRig?.nudge(kind === 'slam' ? 3 : kind === 'silence' ? 2.2 : 1.8, kind === 'slam' ? 200 : 140)
    }
  }

  /** Staged wind-up on the boss sprite so specials read as attacks, not only FX rings. */
  private playBossSpecialAnim(defId: string, x: number, y: number, kind: BossSpecialKind): void {
    let actor: Actor | undefined
    let best = 1e9
    for (const [uid, a] of this.actors) {
      const enemy = session.sim?.enemies.find((e) => e.uid === uid)
      if (!enemy || enemy.defId !== defId) continue
      const d = Math.abs(enemy.x - x) + Math.abs(enemy.y - y)
      if (d < best) {
        best = d
        actor = a
      }
    }
    if (!actor || actor.dying) return
    const reduced = readSettings().reducedMotion
    const baseScale = enemyVisualScale(actor.art.frameWidth, actor.art.frameHeight)
    actor.specialLockMs = reduced ? 280 : kind === 'slam' || kind === 'colossus_slam' ? 620 : 480
    if (this.anims.exists(`${actor.art.key}:special`)) {
      actor.sprite.play(`${actor.art.key}:special`)
    }
    this.tweens.killTweensOf(actor.sprite)
    if (kind === 'rally') {
      // King: rise + gold flash, then settle.
      actor.sprite.setTint(0xffd35a)
      this.tweens.add({
        targets: actor.sprite,
        scaleX: baseScale * 1.18,
        scaleY: baseScale * 1.22,
        duration: reduced ? 120 : 220,
        yoyo: true,
        ease: 'Back.easeOut',
        onComplete: () => {
          if (actor && !actor.dying) {
            actor.sprite.clearTint()
            actor.sprite.setScale(baseScale, baseScale)
          }
        },
      })
      this.juiceRig?.burst(x, y - 24, reduced ? 2 : 10, 0xffd35a)
    } else if (kind === 'silence') {
      actor.sprite.setTint(0xb48cff)
      this.tweens.add({
        targets: actor.sprite,
        scaleX: baseScale * 1.12,
        scaleY: baseScale * 1.16,
        alpha: 0.7,
        duration: reduced ? 120 : 260,
        yoyo: true,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          if (actor && !actor.dying) {
            actor.sprite.clearTint()
            actor.sprite.setAlpha(1)
            actor.sprite.setScale(baseScale, baseScale)
          }
        },
      })
      this.juiceRig?.burst(x, y - 24, reduced ? 2 : 12, 0xb48cff)
      this.showNibBark('The horn went quiet!')
    } else {
      // Troll: wind-up raise → slam squash.
      this.tweens.add({
        targets: actor.sprite,
        scaleX: baseScale * 0.92,
        scaleY: baseScale * 1.28,
        duration: reduced ? 100 : 240,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!actor || actor.dying) return
          this.tweens.add({
            targets: actor.sprite,
            scaleX: baseScale * 1.28,
            scaleY: baseScale * 0.72,
            duration: reduced ? 80 : 160,
            ease: 'Bounce.easeOut',
            yoyo: true,
            onComplete: () => {
              if (actor && !actor.dying) actor.sprite.setScale(baseScale, baseScale)
            },
          })
          this.juiceRig?.burst(x, y - 8, reduced ? 2 : 8, 0xff7a45)
        },
      })
    }
  }

  private gateBiteOffset(actor: Actor, delta: number): number {
    const hasAttack = this.anims.exists(`${actor.art.key}:attack`)
    // Slightly snappier jab when using the squash fallback (no attack strip).
    actor.attackPhase = ((actor.attackPhase ?? 0) + delta / (hasAttack ? 420 : 340)) % 1
    const amp = hasAttack ? 2 : 5
    return -Math.sin((actor.attackPhase ?? 0) * Math.PI * 2) * amp
  }

  private moleBurrowOffset(actor: Actor): number {
    const t = Math.max(0, Math.min(1, (actor.burrowMs ?? 0) / 480))
    if (actor.burrow === 'diving') return t * 10
    if (actor.burrow === 'under') return 12
    if (actor.burrow === 'rising') return (1 - t) * 10
    return 0
  }

  private tickMoleBurrow(actor: Actor, enemy: EnemyInst, delta: number): void {
    if (enemy.defId !== 'mole_burrower' || enemy.state === 'dead' || enemy.state === 'attack') {
      if (actor.burrow && actor.burrow !== 'surface') {
        actor.burrow = 'surface'
        actor.burrowMs = 0
        actor.sprite.setAlpha(1)
      }
      return
    }
    const inMoatBand = enemy.x <= CONTACT_X + 110 && enemy.x > enemy.stopX + 4
    if (!actor.burrow) actor.burrow = 'surface'
    if (actor.burrow === 'surface' && inMoatBand) {
      actor.burrow = 'diving'
      actor.burrowMs = 0
      this.spawnMoleDirtPuff(enemy.x, enemy.y)
    } else if (actor.burrow === 'diving') {
      actor.burrowMs = (actor.burrowMs ?? 0) + delta
      if ((actor.burrowMs ?? 0) >= 480) {
        actor.burrow = 'under'
        actor.burrowMs = 0
      }
    } else if (actor.burrow === 'under') {
      actor.burrowMs = (actor.burrowMs ?? 0) + delta
      if ((actor.burrowMs ?? 0) >= 700 || enemy.x <= enemy.stopX + 18) {
        actor.burrow = 'rising'
        actor.burrowMs = 0
        this.spawnMoleDirtPuff(enemy.x, enemy.y)
      }
    } else if (actor.burrow === 'rising') {
      actor.burrowMs = (actor.burrowMs ?? 0) + delta
      if ((actor.burrowMs ?? 0) >= 420) {
        actor.burrow = 'surface'
        actor.burrowMs = 0
      }
    }
  }

  private spawnMoleDirtPuff(x: number, y: number): void {
    if (readSettings().reducedMotion) return
    for (let i = 0; i < 5; i++) {
      const speck = this.add.rectangle(x + (i - 2) * 3, y - 2, 3, 3, 0x6b4a2e, 0.9).setDepth(450)
      this.world.add(speck)
      this.tweens.add({
        targets: speck,
        x: speck.x + (i - 2) * 8,
        y: speck.y - 10 - (i % 3) * 4,
        alpha: 0,
        duration: 280 + i * 30,
        onComplete: () => speck.destroy(),
      })
    }
  }

  private initAmbientMotes(): void {
    this.ambientMotes = []
    for (let i = 0; i < 10; i++) {
      const x = 40 + ((i * 61) % 560)
      const y = 70 + ((i * 37) % 190)
      const rect = this.add.rectangle(x, y, 2, 2, 0xfff5c0, 0.45).setDepth(140)
      this.world.add(rect)
      this.ambientMotes.push({ rect, vx: -6 - (i % 4) * 2.5, vy: (i % 2 === 0 ? 1 : -1) * 4, phase: i * 0.9 })
    }
  }

  private tickAmbientMotes(delta: number, look: EnvLook): void {
    const dt = delta / 1000
    const col = look.moteColor
    const baseA = look.moteAlpha
    for (const m of this.ambientMotes) {
      m.phase += dt * 2.2
      m.rect.x += m.vx * dt
      m.rect.y += Math.sin(m.phase) * m.vy * dt
      if (m.rect.x < 10) m.rect.x = 630
      if (m.rect.y < 52) m.rect.y = 240
      if (m.rect.y > 250) m.rect.y = 60
      if (m.rect.fillColor !== col) m.rect.setFillStyle(col, baseA)
      m.rect.setAlpha(Math.max(0.12, baseA * 0.7) + Math.sin(m.phase * 1.4) * 0.2)
    }
  }

  private spawnWorldRelic(relicId: string, x: number, y: number): void {
    const def = relicById(relicId)
    if (!def) return
    const spinKey = `${def.iconKey}_spin`
    if (!this.anims.exists(spinKey) && this.textures.get('relics').has(`${spinKey}_0`)) {
      this.anims.create({
        key: spinKey,
        frames: [0, 1, 2, 3, 4, 5].map((i) => ({ key: 'relics', frame: `${spinKey}_${i}` })),
        frameRate: 10,
        repeat: -1,
      })
    }
    // Drop sprites sit on the ground with origin (0.5, 1) per relics atlas meta.
    const halo = this.add.circle(x, y - 8, 11, 0xffd35a, 0.25).setDepth(489)
    this.world.add(halo)
    this.tweens.add({ targets: halo, scale: 1.35, alpha: 0.5, duration: 420, yoyo: true, repeat: -1 })
    const sprite = this.add.sprite(x, y, 'relics', def.iconKey).setOrigin(0.5, 1).setDepth(490)
    if (this.anims.exists(spinKey)) sprite.play(spinKey)
    this.world.add(sprite)
    const bob = this.tweens.add({
      targets: sprite,
      y: y - juice.relic.bobPx,
      duration: 500,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    })
    let collected = false
    const collect = () => {
      if (collected || !sprite.scene) return
      collected = true
      this.worldRelics = this.worldRelics.filter((r) => r.sprite !== sprite)
      bob.stop()
      halo.destroy()
      sprite.stop()
      sprite.setFrame(def.iconKey).setOrigin(0.5, 0.5)
      this.relicSparkle(sprite.x, sprite.y - 8)
      const slot = session.sim?.relics.length ?? 0
      let done = false
      const finish = () => {
        if (done) return
        done = true
        this.worldRelicsInFlight = this.worldRelicsInFlight.filter((f) => f !== finish)
        if (sprite.scene) sprite.destroy()
        session.sim?.collectRelic(relicId)
      }
      this.worldRelicsInFlight.push(finish)
      this.tweens.add({
        targets: sprite,
        x: RELIC_BAR_X + Math.min(slot, RELIC_SLOTS - 1) * RELIC_STEP + 12 - this.world.x,
        y: RELIC_BAR_Y + 12 - this.world.y,
        duration: juice.relic.flyMs,
        ease: 'Quad.easeIn',
        onComplete: finish,
      })
    }
    this.worldRelics.push({ sprite, collect })
    this.time.delayedCall(juice.relic.pickupDelayMs, collect)
  }

  /** Tap on a dropped relic collects it immediately (relics.json pickup.manualCollect). */
  private worldRelics: Array<{ sprite: Phaser.GameObjects.Sprite; collect: () => void }> = []

  private relicSparkle(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12
      const p = this.add.image(x, y, 'pixel').setTint(0xffd35a).setScale(2).setDepth(491)
      this.world.add(p)
      this.tweens.add({
        targets: p,
        x: x + Math.cos(a) * 16,
        y: y + Math.sin(a) * 16,
        alpha: 0,
        duration: 260,
        ease: 'Quad.easeOut',
        onComplete: () => p.destroy(),
      })
    }
  }

  private driftClouds(delta: number): void {
    const drift = cloudDriftSpeed()
    if (drift <= 0) return
    for (const cloud of this.clouds) {
      cloud.x -= delta * drift
      if (cloud.x < -50) cloud.x = 660
    }
  }

  private onDown(pointer: { id: number; x: number; y: number }): void {
    if (this.ui.down(pointer.id, pointer.x, pointer.y)) return
    const sim = session.sim
    if (!sim || sim.paused) return
    const wx = pointer.x - this.world.x
    const wy = pointer.y - this.world.y
    const relic = this.worldRelics.find((r) => Math.abs(r.sprite.x - wx) <= 12 && Math.abs(r.sprite.y - 8 - wy) <= 14)
    if (relic) {
      relic.collect()
      return
    }
    if (sim.phase !== 'combat') return
    const enemy = pickEnemy(sim, pointer.x - this.world.x, pointer.y - this.world.y)
    if (enemy) sim.tap(enemy.uid)
    else {
      sim.noteTap(false)
      session.bus.emit('onMiss', { x: pointer.x - this.world.x, y: pointer.y - this.world.y })
    }
  }
}

function pickEnemy(sim: RunSim, x: number, y: number): EnemyInst | null {
  let best: EnemyInst | null = null
  let bestD = Infinity
  for (const enemy of sim.enemies) {
    if (enemy.state === 'dead') continue
    const sizeKey = enemyById(enemy.defId).size
    const baseSz = sizeKey === 'boss' ? 48 : sizeKey === 'elite' ? 32 : 24
    const size = Math.round(baseSz * ENEMY_SCALE_BASE)
    const cx = enemy.x
    const cy = enemy.y - size * 0.45
    const dx = x - cx
    const dy = y - cy
    const inside = Math.abs(dx) <= size * 0.6 + 8 && Math.abs(dy) <= size * 0.6 + 10
    const dist = dx * dx + dy * dy
    if ((inside || dist < 20 * 20) && dist < bestD) {
      best = enemy
      bestD = dist
    }
  }
  return best
}
