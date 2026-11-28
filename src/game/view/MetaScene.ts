import Phaser from 'phaser'
import { syncFeats } from '../../modules/achievements'
import { isMenuScreenId, type MenuScreenId } from '../../modules/menuScreens'
import { desktopShell } from '../../modules/settings'
import { RELICS } from '../data/relics'
import { CASTLE_X, GROUND_Y } from '../data/layout'
import { ENEMIES } from '../data/enemies'
import { session } from '../session'
import { atlases } from './assets'
import { Btn, C, I, nine, resetScroll, txt, type IconRef } from './kit3'
import { attachFlagWave, attachLogoCritter, cloudDriftSpeed, enterOverlay, playNpcIdle } from './motion'
import { drawRelicChamber } from './relicChamber'
import { hasResumableRun, resumeRun, startNewRun } from './runLauncher'
import type { ScreenCtx } from './screens/common'
import { drawBestiary } from './screens/bestiary'
import { drawCrownTree } from './screens/crownTree'
import { drawFeats } from './screens/feats'
import { drawConfirm, drawSettings } from './screens/settings'
import { drawStats } from './screens/stats'
import { PointerUi } from './ui'

const TIERS = ['tier_01_palisade', 'tier_02_stone_base', 'tier_03_timber_keep', 'tier_04_banner_keep', 'tier_05_iron_keep', 'tier_06_twin_turret', 'tier_07_tiled_bastion', 'tier_08_grand_fortress', 'tier_09_gilded_fortress', 'tier_10_royal_citadel']

/** Main menu: the meadow + castle behind a parchment menu panel, and every out-of-run screen. */
export class MetaScene extends Phaser.Scene {
  private ui = new PointerUi()
  private screen: MenuScreenId = 'main'
  private root!: Phaser.GameObjects.Container
  private clouds: Phaser.GameObjects.Image[] = []
  private confirm: 'none' | 'newRun' | 'reset' | 'quit' = 'none'
  private off: Array<() => void> = []
  private ambientStop: Array<() => void> = []

  constructor() {
    super('meta')
  }

  init(data?: { screen?: string }): void {
    this.screen = data?.screen && isMenuScreenId(data.screen) ? data.screen : 'main'
    this.confirm = 'none'
  }

  create(): void {
    this.cameras.main.setRoundPixels(true)
    this.add.image(0, 0, 'field').setOrigin(0, 0)
    this.clouds = [40, 210, 420, 560].map((x, i) => this.add.image(x, 22 + (i % 2) * 14, 'cloud').setOrigin(0, 0))
    const best = session.save?.data.bestWave ?? 0
    const tier = TIERS[Math.max(0, Math.min(TIERS.length - 1, Math.floor(best / 10)))]
    this.add.sprite(CASTLE_X, GROUND_Y, 'castle_tiers', `${tier}_pristine`).setOrigin(0.5, 1)
    // A few discovered enemies idling on the path for life.
    const arts = atlases(this)
    const seen = session.save?.data.discovered ?? []
    ENEMIES.filter((e) => seen.includes(e.id) || e.id === 'goblin_grunt')
      .slice(0, 3)
      .forEach((enemy, i) => {
        const art = arts.get(enemy.artKey)
        if (!art) return
        const s = this.add.sprite(520 + i * 34, GROUND_Y + (i % 2) * 6, art.key, `${art.key}_idle_0`).setOrigin(art.pivot.x, art.pivot.y).setFlipX(false)
        playNpcIdle(s, art.key, i % 2)
      })
    this.root = this.add.container(0, 0)
    session.pointer = (pointer, phase) => {
      if (phase === 'down') this.ui.down(pointer.id, pointer.x, pointer.y)
      if (phase === 'move') this.ui.move(pointer.id, pointer.x, pointer.y)
      if (phase === 'up') this.ui.up(pointer.id)
    }
    session.openScreen = (id) => this.openScreen(id)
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
    )
    this.events.once('shutdown', () => {
      this.clearAmbient()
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
        })
        return
      default:
        this.drawMain()
    }
  }

  private drawMain(): void {
    const save = session.save!
    const root = this.root
    const logo = this.add.image(320, 50, 'logo').setOrigin(0.5, 0.5)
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
    const w = 252
    const rows = Math.ceil(items.length / 2)
    const h = 44 + (resumable ? 26 : 0) + rows * 26 + 8 + (desktop ? 26 : 0) + 6
    const x = 320 - w / 2
    const y = 84
    root.add(this.add.rectangle(x + 3, y + 3, w, h, C.outline, 0.35).setOrigin(0, 0))
    root.add(this.add.image(x, y, nine(this, 'modal', w, h)).setOrigin(0, 0))
    this.ui.add({ x, y, w, h, silent: true })
    let cy = y + 10
    new Btn(this, root, this.ui, x + 12, cy, w - 24, 28, {
      label: resumable ? `Resume wave ${session.sim?.wave ?? save.data.activeRun?.wave ?? 1}` : 'Play',
      icon: I.play,
      variant: 'gold',
      onPress: () => {
        if (!resumeRun(this)) startNewRun(this)
      },
    })
    cy += 34
    if (resumable) {
      new Btn(this, root, this.ui, x + 12, cy, w - 24, 22, {
        label: 'New run',
        icon: I.flag,
        onPress: () => {
          this.confirm = 'newRun'
          this.redraw()
        },
      })
      cy += 26
    }
    root.add(this.add.rectangle(x + 12, cy, w - 24, 1, C.woodLight).setOrigin(0, 0))
    cy += 5
    const bw = (w - 28) / 2
    items.forEach((it, i) => {
      new Btn(this, root, this.ui, x + 12 + (i % 2) * (bw + 4), cy + Math.floor(i / 2) * 26, bw, 22, { label: it.label, icon: it.icon, onPress: it.go })
    })
    cy += rows * 26 + 4
    if (desktop) {
      new Btn(this, root, this.ui, x + 12, cy, w - 24, 22, {
        label: 'Quit',
        icon: I.door,
        variant: 'red',
        onPress: () => {
          this.confirm = 'quit'
          this.redraw()
        },
      })
    }
    // Full-width footer HUD (Gemini still 01): crowns, best wave, relic count. Dev sits in DevScene.
    const py = 330
    root.add(this.add.image(0, py, nine(this, 'wood_bar', 640, 30)).setOrigin(0, 0))
    root.add(this.add.image(10, py + 7, 'icons', 'icon_crown').setOrigin(0, 0))
    root.add(txt(this, 29, py + 10, save.data.crowns.format(), 'light'))
    const flag = this.add.image(110, py + 7, 'icons', 'icon_wave_flag').setOrigin(0, 0)
    root.add(flag)
    this.ambientStop.push(attachFlagWave(this, flag))
    root.add(txt(this, 129, py + 10, `Best ${save.data.bestWave}`, 'light'))
    root.add(this.add.image(230, py + 7, 'ui_kit3', 'icon_chest').setOrigin(0, 0))
    root.add(txt(this, 249, py + 10, `${save.data.discoveredRelics.length}/${RELICS.length}`, 'light'))
    enterOverlay(this, root, { fromY: 6, fromScale: 0.97 })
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
        body: 'Your progress is saved. The goblins will wait.',
        yes: 'Quit',
        no: 'Stay',
        onYes: () => desktopShell()?.quit?.(),
        onNo: () => this.go('main'),
      })
    }
  }
}
