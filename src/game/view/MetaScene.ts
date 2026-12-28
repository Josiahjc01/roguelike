import Phaser from 'phaser'
import { syncFeats } from '../../modules/achievements'
import { isMenuScreenId, type MenuScreenId } from '../../modules/menuScreens'
import { desktopShell } from '../../modules/settings'
import { RELICS } from '../data/relics'
import { CASTLE_X, GROUND_Y } from '../data/layout'
import { ENEMIES } from '../data/enemies'
import { session } from '../session'
import { atlases } from './assets'
import { Btn, C, chromeNine, I, nine, resetScroll, txt, type IconRef } from './kit3'
import { attachLogoCritter, cloudDriftSpeed, enterOverlay, playNpcIdle, prefersReducedMotion } from './motion'
import { LAYOUT } from './theme'
import { drawRelicChamber } from './relicChamber'
import { hasResumableRun, resumeRun, startNewRun } from './runLauncher'
import type { ScreenCtx } from './screens/common'
import { drawBestiary } from './screens/bestiary'
import { drawCrownTree } from './screens/crownTree'
import { drawLegacyScreen } from './screens/legacy'
import { drawAscensionScreen } from './screens/ascension'
import { drawFeats } from './screens/feats'
import { drawControls } from './screens/controls'
import { drawConfirm, drawSettings } from './screens/settings'
import { drawStats } from './screens/stats'
import { bindPlayfieldInput } from './sceneInput'
import { PointerUi } from './ui'

const TIERS = ['tier_01_palisade', 'tier_02_stone_base', 'tier_03_timber_keep', 'tier_04_banner_keep', 'tier_05_iron_keep', 'tier_06_twin_turret', 'tier_07_tiled_bastion', 'tier_08_grand_fortress', 'tier_09_gilded_fortress', 'tier_10_royal_citadel']

/** Main menu: layered meadow (still 01) + parchment panel, and every out-of-run screen. */
export class MetaScene extends Phaser.Scene {
  private ui = new PointerUi()
  private screen: MenuScreenId = 'main'
  private root!: Phaser.GameObjects.Container
  private clouds: Phaser.GameObjects.Image[] = []
  private confirm: 'none' | 'newRun' | 'reset' | 'quit' = 'none'
  private off: Array<() => void> = []
  /** Overlay-only (logo critter, panel flourishes) — cleared on every redraw. */
  private ambientStop: Array<() => void> = []
  /** Meadow backdrop ambient — survives overlay redraw; rebuilt only on Reduced Motion flips. */
  private meadowStop: Array<() => void> = []

  constructor() {
    super('meta')
  }

  init(data?: { screen?: string }): void {
    // Phaser retains Scene.settings.data when start() omits a payload — callers must pass screen explicitly.
    this.screen = data?.screen && isMenuScreenId(data.screen) ? data.screen : 'main'
    this.confirm = 'none'
  }

  create(): void {
    this.cameras.main.setRoundPixels(true)
    this.drawMeadowBackdrop()
    this.root = this.add.container(0, 0).setDepth(10)
    session.pointer = (pointer, phase) => {
      if (phase === 'down') this.ui.down(pointer.id, pointer.x, pointer.y)
      if (phase === 'move') this.ui.move(pointer.id, pointer.x, pointer.y)
      if (phase === 'up') this.ui.up(pointer.id)
    }
    session.openScreen = (id) => this.openScreen(id)
    bindPlayfieldInput(this)
    const onKey = (event: KeyboardEvent) => {
      if (session.devOpen || event.defaultPrevented) return
      if (event.key === 'Escape' && (this.screen !== 'main' || this.confirm !== 'none')) {
        event.preventDefault()
        this.go('main')
      }
    }
    window.addEventListener('keydown', onKey)
    this.off.push(
      () => window.removeEventListener('keydown', onKey),
      session.bus.on('onSettingsChanged', (patch) => {
        if (patch.reducedMotion === undefined) return
        // Rebuild meadow ambient so sun/clouds honor Reduced Motion without destroying on overlay redraw.
        this.clearMeadow()
        this.drawMeadowBackdrop()
        this.root.setDepth(10)
      }),
    )
    this.events.once('shutdown', () => {
      this.clearAmbient()
      this.clearMeadow()
      for (const unsub of this.off) unsub()
      this.off = []
      if (session.pointer) session.pointer = null
      session.openScreen = null
      session.wheel = null
    })
    syncFeats()
    this.redraw()
  }

  update(_t: number, delta: number): void {
    const drift = cloudDriftSpeed()
    if (drift <= 0) return
    for (const cloud of this.clouds) {
      cloud.x -= delta * drift
      if (cloud.x < -50) cloud.x = 660
    }
  }

  private clearAmbient(): void {
    for (const stop of this.ambientStop) stop()
    this.ambientStop = []
  }

  private clearMeadow(): void {
    for (const stop of this.meadowStop) stop()
    this.meadowStop = []
    this.clouds = []
  }

  private attachSun(x: number, y: number): void {
    const reduced = prefersReducedMotion()
    if (this.textures.exists('sun')) {
      const sun = this.add.image(x, y, 'sun').setOrigin(0.5, 0.5).setDepth(1)
      this.meadowStop.push(() => {
        this.tweens.killTweensOf(sun)
        sun.destroy()
      })
      if (!reduced) {
        this.tweens.add({ targets: sun, angle: 10, duration: 4800, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
      }
    }
    const sunPulse = this.add.circle(x, y, 22, C.sky, 0.18).setOrigin(0.5, 0.5).setDepth(1)
    this.meadowStop.push(() => {
      this.tweens.killTweensOf(sunPulse)
      sunPulse.destroy()
    })
    if (!reduced) {
      this.tweens.add({ targets: sunPulse, scale: 1.22, alpha: 0.08, duration: 2200, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    }
  }

  /**
   * Still 01 meadow. Prefer Art's composed `field` (avoids menu_sky slice artifacts /
   * icon-grid bleed called out in Art fidelity notes). Layer live clouds + props on top.
   */
  private drawMeadowBackdrop(): void {
    const track = (go: Phaser.GameObjects.GameObject) => {
      this.meadowStop.push(() => go.destroy())
    }
    if (this.textures.exists('field')) {
      // Full-bleed cover: scale to fill 640×360 (crop overflow) so path/grass never leave a hole.
      const W = LAYOUT.bufferW
      const H = LAYOUT.bufferH
      const fill = this.add.rectangle(0, 0, W, H, 0x6b4a32).setOrigin(0, 0).setDepth(0)
      track(fill)
      const src = this.textures.get('field').getSourceImage() as HTMLImageElement | HTMLCanvasElement
      const scale = Math.max(W / src.width, H / src.height)
      const dw = Math.ceil(src.width * scale)
      const dh = Math.ceil(src.height * scale)
      track(this.add.image(W / 2, H / 2, 'field').setOrigin(0.5, 0.5).setDisplaySize(dw, dh).setDepth(0))
      this.clouds = [40, 210, 420, 560].map((x, i) => {
        const c = this.add.image(x, 22 + (i % 2) * 14, 'cloud').setOrigin(0, 0).setAlpha(0.85).setDepth(1)
        track(c)
        return c
      })
      this.attachSun(582, 48)
      // Art #5 field already paints outpost/sign/goblin; skip duplicate props when field is continuous.
      return
    }
    // Fallback layered meadow if field.png missing
    for (const key of ['menu_sky', 'menu_mountains', 'menu_hills', 'menu_meadow', 'menu_path'] as const) {
      if (this.textures.exists(key)) track(this.add.image(0, 0, key).setOrigin(0, 0).setDepth(0))
    }
    this.clouds = [40, 210, 420, 560].map((x, i) => {
      const c = this.add.image(x, 22 + (i % 2) * 14, 'cloud').setOrigin(0, 0).setDepth(1)
      track(c)
      return c
    })
    this.attachSun(582, 48)
    const best = session.save?.data.bestWave ?? 0
    const tier = TIERS[Math.max(0, Math.min(TIERS.length - 1, Math.floor(best / 10)))]
    if (this.textures.exists('castle_tiers')) {
      track(this.add.sprite(CASTLE_X, GROUND_Y, 'castle_tiers', `${tier}_pristine`).setOrigin(0.5, 1).setDepth(2))
    }
    const arts = atlases(this)
    const seen = session.save?.data.discovered ?? []
    ENEMIES.filter((e) => seen.includes(e.id) || e.id === 'goblin_grunt')
      .slice(0, 3)
      .forEach((enemy, i) => {
        const art = arts.get(enemy.artKey)
        if (!art) return
        const s = this.add.sprite(520 + i * 34, GROUND_Y + (i % 2) * 6, art.key, `${art.key}_idle_0`).setOrigin(art.pivot.x, art.pivot.y).setFlipX(false).setDepth(2)
        track(s)
        playNpcIdle(s, art.key, i % 2)
      })
  }

  private go(screen: MenuScreenId): void {
    if (screen !== this.screen) resetScroll()
    this.screen = screen
    this.confirm = 'none'
    this.redraw()
  }

  openScreen(id: string): string | null {
    const [scope, name] = id.split(':')
    if (scope === 'menu' || isMenuScreenId(id)) {
      const target = (name ?? id) === 'menu' ? 'main' : name ?? id
      if (!isMenuScreenId(target)) return `Unknown screen ${id}`
      this.go(target)
      return null
    }
    // In-run screens: resume (or start) a run, then let the game scene route.
    if (!resumeRun(this, { screen: id })) startNewRun(this, { screen: id })
    return null
  }

  private ctx(): ScreenCtx {
    return { scene: this, root: this.root, ui: this.ui, sim: null, redraw: () => this.redraw(), close: () => this.go('main') }
  }

  private redraw(): void {
    this.clearAmbient()
    this.root.removeAll(true)
    this.ui.clear()
    session.wheel = null
    const save = session.save
    if (!save) return
    const ctx = this.ctx()
    switch (this.screen) {
      case 'crown':
        drawCrownTree(ctx)
        return
      case 'legacy':
        drawLegacyScreen(ctx)
        return
      case 'ascension':
        drawAscensionScreen(ctx)
        return
      case 'relics':
        drawRelicChamber(this, this.root, this.ui, { mode: 'collection', held: [], discovered: save.data.discoveredRelics, sim: null, onClose: () => this.go('main') })
        return
      case 'bestiary':
        drawBestiary(ctx)
        return
      case 'feats':
        drawFeats(ctx)
        return
      case 'stats':
        drawStats(ctx)
        return
      case 'settings':
        drawSettings(ctx, {
          confirming: this.confirm === 'reset',
          setConfirming: (v) => {
            this.confirm = v ? 'reset' : 'none'
            this.redraw()
          },
          onReset: () => {
            session.sim = null
            void save.wipe().then(() => this.scene.restart({ screen: 'main' }))
          },
          onControls: () => this.go('controls'),
        })
        return
      case 'controls':
        drawControls(ctx, { onBack: () => this.go('settings') })
        return
      default:
        this.drawMain()
    }
  }

  private drawMain(): void {
    const save = session.save!
    const root = this.root
    // Still 01: TAPKEEP wordmark with crown + critter (logo_still when Art shipped it).
    const logoKey = this.textures.exists('logo_still') ? 'logo_still' : this.textures.exists('logo') ? 'logo' : 'logo_still'
    const logo = this.add.image(320, 48, logoKey).setOrigin(0.5, 0.5)
    root.add(logo)
    this.ambientStop.push(attachLogoCritter(this, logo))
    const resumable = hasResumableRun()
    const desktop = Boolean(desktopShell())
    const items: Array<{ label: string; icon: IconRef; go: () => void }> = [
      { label: 'Crown Tree', icon: I.tree, go: () => this.go('crown') },
      { label: 'Relics', icon: I.chest, go: () => this.go('relics') },
      { label: 'Bestiary', icon: I.book, go: () => this.go('bestiary') },
      { label: 'Feats', icon: I.trophy, go: () => this.go('feats') },
      { label: 'Stats', icon: I.chart, go: () => this.go('stats') },
      { label: 'Settings', icon: I.gear, go: () => this.go('settings') },
    ]
    // Still 01 panel: Play gold primary + 2×3 meta — LAYOUT.menu
    const m = LAYOUT.menu
    const w = m.panelW
    const pad = m.panelPad
    const playH = m.playH
    const metaH = LAYOUT.btn.metaH
    const gutter = m.gutter
    const rowStep = m.rowStep
    const rows = Math.ceil(items.length / 2)
    const ascensionRow = save.data.legacyPrestiges > 0 ? metaH + 4 : 0
    const h =
      pad +
      playH +
      4 +
      (resumable ? metaH + 4 : 0) +
      6 +
      rows * rowStep +
      (metaH + 4) +
      ascensionRow +
      (desktop ? metaH + 4 : 0) +
      pad
    const x = Math.round(LAYOUT.bufferW / 2 - w / 2)
    const y = 82
    root.add(this.add.rectangle(x + LAYOUT.modal.shadow, y + LAYOUT.modal.shadow, w, h, C.outline, 0.35).setOrigin(0, 0))
    // Still 01 menu panel stays kit3 parchment modal (riveted frame is Crown Tree / settings).
    root.add(this.add.image(x, y, nine(this, 'modal', w, h)).setOrigin(0, 0))
    this.ui.add({ x, y, w, h, silent: true })
    let cy = y + pad
    // When a run is saved, Resume is the gold primary — Play becomes "New run" secondary.
    if (resumable) {
      const wave = session.sim?.wave ?? save.data.activeRun?.wave ?? 1
      new Btn(this, root, this.ui, x + pad, cy, w - pad * 2, playH, {
        label: `Resume wave ${wave}`,
        icon: I.flag,
        variant: 'gold',
        onPress: () => {
          resumeRun(this)
        },
      })
      cy += playH + 4
      new Btn(this, root, this.ui, x + pad, cy, w - pad * 2, metaH, {
        label: 'New run',
        icon: I.play,
        variant: 'brown',
        onPress: () => {
          this.confirm = 'newRun'
          this.redraw()
        },
      })
      cy += metaH + 4
    } else {
      new Btn(this, root, this.ui, x + pad, cy, w - pad * 2, playH, {
        label: 'Play',
        icon: I.play,
        variant: 'gold',
        onPress: () => startNewRun(this),
      })
      cy += playH + 4
    }
    root.add(this.add.rectangle(x + pad, cy, w - pad * 2, 1, C.woodLight).setOrigin(0, 0))
    cy += 6
    const bw = Math.floor((w - pad * 2 - gutter) / 2)
    items.forEach((it, i) => {
      new Btn(this, root, this.ui, x + pad + (i % 2) * (bw + gutter), cy + Math.floor(i / 2) * rowStep, bw, metaH, {
        label: it.label,
        icon: it.icon,
        onPress: it.go,
      })
    })
    cy += rows * rowStep
    new Btn(this, root, this.ui, x + pad, cy, w - pad * 2, metaH, {
      label: save.data.legacyEssence > 0 ? `Legacy Sanctum (${save.data.legacyEssence})` : 'Legacy Sanctum',
      icon: I.crown,
      variant: save.data.legacyEssence > 0 ? 'gold' : 'brown',
      onPress: () => this.go('legacy'),
    })
    cy += metaH + 4
    if (save.data.legacyPrestiges > 0) {
      const mods = save.data.ascensionMods?.length ?? 0
      new Btn(this, root, this.ui, x + pad, cy, w - pad * 2, metaH, {
        label: mods > 0 ? `Ascension (${mods} on)` : 'Ascension Challenges',
        icon: I.flag,
        variant: 'brown',
        onPress: () => this.go('ascension'),
      })
      cy += metaH + 4
    }
    if (desktop) {
      new Btn(this, root, this.ui, x + pad, cy, w - pad * 2, metaH, {
        label: 'Quit',
        icon: I.door,
        variant: 'red',
        onPress: () => {
          this.confirm = 'quit'
          this.redraw()
        },
      })
    }
    // Full-width footer HUD (still 01): Crowns · Best · Relics. Dev sits in DevScene.
    const py = LAYOUT.bufferH - LAYOUT.hudBottomH
    root.add(this.add.image(0, py, chromeNine(this, 'wood_bar', LAYOUT.bufferW, LAYOUT.hudBottomH)).setOrigin(0, 0))
    root.add(this.add.image(10, py + 7, 'icons', 'icon_crown').setOrigin(0, 0))
    root.add(txt(this, 29, py + 10, save.data.crowns.format(), 'light'))
    const flag = this.add.image(110, py + 7, 'icons', 'icon_wave_flag').setOrigin(0, 0)
    root.add(flag)
    root.add(txt(this, 129, py + 10, `Best ${save.data.bestWave}`, 'light'))
    root.add(this.add.image(230, py + 7, 'ui_kit3', 'icon_chest').setOrigin(0, 0))
    root.add(txt(this, 249, py + 10, `${save.data.discoveredRelics.length}/${RELICS.length}`, 'light'))
    // Keep clear of the DevScene DEV chip on the right edge.
    root.add(txt(this, LAYOUT.bufferW - 48, py + 10, 'Esc · Settings → Controls', 'body', C.cream).setOrigin(1, 0))
    enterOverlay(this, root, { fromY: 6, fromScale: 0.97 })
    // Lively menu chrome: staggered button settle + soft panel breath (no Neon remakes).
    if (!prefersReducedMotion()) {
      const kids = root.list.filter((g) => 'y' in g) as Array<Phaser.GameObjects.GameObject & { y: number; alpha: number }>
      kids.slice(0, 12).forEach((kid, i) => {
        const baseY = kid.y
        kid.y = baseY + 6
        kid.alpha = 0.5
        this.tweens.add({
          targets: kid,
          y: baseY,
          alpha: 1,
          duration: 280,
          delay: 40 + i * 28,
          ease: 'Back.easeOut',
        })
      })
      const banner = this.add.rectangle(320, 78, 200, 2, C.gold, 0.35).setOrigin(0.5, 0.5)
      root.add(banner)
      this.tweens.add({ targets: banner, scaleX: 1.15, alpha: 0.15, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    }
    if (this.confirm === 'newRun') {
      drawConfirm(this.ctx(), {
        title: 'New run?',
        body: `Abandon the saved run at wave ${session.sim?.wave ?? save.data.activeRun?.wave ?? 1}? Crowns already banked stay yours.`,
        yes: 'Start fresh',
        no: 'Keep it',
        onYes: () => {
          session.sim = null
          startNewRun(this)
        },
        onNo: () => this.go('main'),
      })
    } else if (this.confirm === 'quit') {
      drawConfirm(this.ctx(), {
        title: 'Quit Tapkeep?',
        body: 'Meta progress is already on disk. Any mid-wave run is saved before the app closes.',
        yes: 'Quit',
        no: 'Stay',
        onYes: () => {
          const sim = session.sim
          if (sim && sim.phase !== 'ended') session.save?.saveActiveRun(sim.exportRunState())
          void session.save?.persist().finally(() => desktopShell()?.quit?.())
        },
        onNo: () => this.go('main'),
      })
    }
  }
}
