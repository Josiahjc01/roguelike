import Phaser from 'phaser'
import type { MenuScreenId } from '../../modules/menuScreens'
import { GAME_TITLE } from '../config'
import { effectLine } from '../data/effects'
import { ENEMIES } from '../data/enemies'
import { BOOK, LEFT_PAGE, RIGHT_PAGE } from '../data/layout'
import { META_NODES, metaRequirementsMet } from '../data/meta'
import { Big } from '../num/Big'
import { session } from '../session'
import { mulberry32 } from '../sim/rng'
import { RunSim } from '../sim/sim'
import { atlases } from './assets'
import { drawModulePage } from './modulePages'
import { inkText, PixButton, PointerUi } from './ui'

export class MetaScene extends Phaser.Scene {
  private ui = new PointerUi()
  private tab: 'keep' | 'book' = 'keep'
  private screen: MenuScreenId = 'keep'
  private selected = 'keenTap'
  private root!: Phaser.GameObjects.Container
  private off: Array<() => void> = []

  constructor() {
    super('meta')
  }

  create(): void {
    this.cameras.main.setRoundPixels(true)
    this.add.image(0, 0, 'field').setOrigin(0, 0).setAlpha(0.35)
    this.add.image(BOOK.x, BOOK.y, 'book').setOrigin(0, 0)
    this.root = this.add.container(0, 0)
    session.pointer = (pointer, phase) => {
      if (phase === 'down') this.ui.down(pointer.id, pointer.x, pointer.y)
      if (phase === 'move') this.ui.move(pointer.id, pointer.x, pointer.y)
      if (phase === 'up') this.ui.up(pointer.id)
    }
    this.off.push(() => {
      if (session.pointer) session.pointer = null
    })
    this.events.once('shutdown', () => {
      for (const unsub of this.off) unsub()
    })
    this.redraw()
  }

  private redraw(): void {
    this.root.removeAll(true)
    this.ui.clear()
    const save = session.save
    if (!save) return
    if (this.screen === 'settings' || this.screen === 'stats' || this.screen === 'achievements') {
      drawModulePage(this, this.root, this.ui, this.screen, () => {
        this.screen = 'keep'
        this.redraw()
      }, null, () => this.redraw())
      return
    }
    const title = inkText(this, LEFT_PAGE.x + LEFT_PAGE.w / 2, LEFT_PAGE.y + 8, GAME_TITLE, 16).setOrigin(0.5, 0)
    const blurb = inkText(this, LEFT_PAGE.x + 8, LEFT_PAGE.y + 32, 'Tap the horde. Mind the gate.')
    const support = inkText(this, LEFT_PAGE.x + 8, LEFT_PAGE.y + 44, 'Sir Nib is moral support.')
    const stats = inkText(
      this,
      LEFT_PAGE.x + 8,
      LEFT_PAGE.y + 68,
      `Best ${save.data.bestWave}   Crowns ${save.data.crowns.format()}\nRuns ${save.data.runs}   Kills ${save.data.kills}`,
    )
    stats.setLineSpacing(2)
    this.root.add([title, blurb, support, stats])
    const start = new PixButton(this, LEFT_PAGE.x + 24, LEFT_PAGE.y + 210, 180, 28, 'To the gate')
    this.root.add([start.image, start.label])
    this.ui.add(start.control(() => this.startRun()))
    const settingsBtn = new PixButton(this, LEFT_PAGE.x + 8, LEFT_PAGE.y + 100, 72, 18, 'Settings')
    const statsBtn = new PixButton(this, LEFT_PAGE.x + 84, LEFT_PAGE.y + 100, 60, 18, 'Stats')
    const featsBtn = new PixButton(this, LEFT_PAGE.x + 148, LEFT_PAGE.y + 100, 60, 18, 'Feats')
    this.root.add([settingsBtn.image, settingsBtn.label, statsBtn.image, statsBtn.label, featsBtn.image, featsBtn.label])
    this.ui.add(settingsBtn.control(() => { this.screen = 'settings'; this.redraw() }))
    this.ui.add(statsBtn.control(() => { this.screen = 'stats'; this.redraw() }))
    this.ui.add(featsBtn.control(() => { this.screen = 'achievements'; this.redraw() }))
    const rattle = inkText(this, LEFT_PAGE.x + 8, LEFT_PAGE.y + 132, `Rattle ${Math.round(save.data.screenshakeIntensity * 100)}%`)
    const track = this.add.rectangle(LEFT_PAGE.x + 8, LEFT_PAGE.y + 148, 160, 8, 0xc9a878).setOrigin(0, 0)
    const knob = this.add.rectangle(LEFT_PAGE.x + 8 + save.data.screenshakeIntensity * 148, LEFT_PAGE.y + 146, 8, 12, 0x3a2418).setOrigin(0, 0)
    const sound = inkText(this, LEFT_PAGE.x + 8, LEFT_PAGE.y + 164, `Sound ${Math.round(save.data.sfx * 100)}%`)
    const soundTrack = this.add.rectangle(LEFT_PAGE.x + 8, LEFT_PAGE.y + 180, 160, 8, 0xc9a878).setOrigin(0, 0)
    const soundKnob = this.add.rectangle(LEFT_PAGE.x + 8 + save.data.sfx * 148, LEFT_PAGE.y + 178, 8, 12, 0x3a2418).setOrigin(0, 0)
    this.root.add([rattle, track, knob, sound, soundTrack, soundKnob])
    this.ui.add({
      x: LEFT_PAGE.x + 8,
      y: LEFT_PAGE.y + 140,
      w: 160,
      h: 22,
      onDrag: (x) => {
        const next = Math.max(0, Math.min(1, (x - (LEFT_PAGE.x + 8)) / 160))
        save.setShake(Math.round(next * 20) / 20)
        this.redraw()
      },
    })
    this.ui.add({
      x: LEFT_PAGE.x + 8,
      y: LEFT_PAGE.y + 172,
      w: 160,
      h: 22,
      onDrag: (x) => {
        const next = Math.max(0, Math.min(1, (x - (LEFT_PAGE.x + 8)) / 160))
        save.setSfx(Math.round(next * 20) / 20)
        this.redraw()
      },
    })
    if (window.innerHeight > window.innerWidth) {
      const hint = inkText(this, LEFT_PAGE.x + 8, LEFT_PAGE.y + 250, 'Turn sideways. Wider gate.')
      this.root.add(hint)
    }
    const keep = new PixButton(this, RIGHT_PAGE.x + 8, RIGHT_PAGE.y + 4, 70, 18, 'Keep')
    const book = new PixButton(this, RIGHT_PAGE.x + 84, RIGHT_PAGE.y + 4, 90, 18, 'Bestiary')
    this.root.add([keep.image, keep.label, book.image, book.label])
    this.ui.add(keep.control(() => { this.tab = 'keep'; this.redraw() }))
    this.ui.add(book.control(() => { this.tab = 'book'; this.redraw() }))
    if (this.tab === 'keep') this.drawTree(save.data.ranks, save.data.crowns)
    else this.drawBestiary(save.data.discovered)
  }

  private drawTree(ranks: Record<string, number>, crowns: Big): void {
    const g = this.add.graphics()
    g.fillStyle(0x8a6848, 1)
    for (const node of META_NODES) {
      for (const req of node.requires) {
        const from = META_NODES.find((item) => item.id === req.id)
        if (!from) continue
        pixelLine(g, nodeX(from.x), nodeY(from.y) + 16, nodeX(node.x), nodeY(node.y))
      }
    }
    this.root.add(g)
    for (const node of META_NODES) {
      const rank = ranks[node.id] ?? 0
      const open = metaRequirementsMet(node, ranks)
      const cost = rank >= node.maxRank ? 'MAX' : crowns.gte(node.costs[rank]) && open ? node.costs[rank].toString() : `${node.costs[rank]}c`
      const button = new PixButton(this, nodeX(node.x) - 48, nodeY(node.y), 96, 28, `${node.name} ${rank}/${node.maxRank}`)
      const sub = inkText(this, nodeX(node.x), nodeY(node.y) + 16, cost, 8).setOrigin(0.5, 0)
      this.root.add([button.image, button.label, sub])
      this.ui.add(button.control(() => {
        this.selected = node.id
        const bought = session.save?.buyMeta(node.id) ?? false
        if (bought) {
          session.bus.emit('onPurchase', {
            kind: 'meta',
            id: node.id,
            cost: Big.from(node.costs[rank] ?? 0),
            level: rank + 1,
            x: nodeX(node.x),
            y: nodeY(node.y),
          })
        }
        this.redraw()
      }))
    }
    const selected = META_NODES.find((node) => node.id === this.selected) ?? META_NODES[0]
    const detail = inkText(
      this,
      RIGHT_PAGE.x + 8,
      RIGHT_PAGE.y + 236,
      `${selected.blurb} ${selected.effects.map((effect) => effectLine(effect.kind, effect.amount)).join(', ')}`,
    )
    this.root.add(detail)
  }

  private drawBestiary(discovered: string[]): void {
    ENEMIES.forEach((enemy, index) => {
      const y = RIGHT_PAGE.y + 30 + index * 36
      const known = discovered.includes(enemy.id)
      const art = atlases(this).get(enemy.artKey)
      if (known && art) {
        const sprite = this.add.sprite(RIGHT_PAGE.x + 20, y + 24, enemy.artKey).setOrigin(art.pivot.x, art.pivot.y)
        sprite.play(`${enemy.artKey}:idle`)
        this.root.add(sprite)
      }
      const label = inkText(this, RIGHT_PAGE.x + 40, y, known ? enemy.name : '???')
      const blurb = inkText(this, RIGHT_PAGE.x + 40, y + 12, known ? enemy.title : 'Not seen')
      this.root.add([label, blurb])
    })
    const selected = ENEMIES.find((enemy) => enemy.id === this.selectedEnemy) ?? ENEMIES.find((enemy) => discovered.includes(enemy.id))
    if (selected && discovered.includes(selected.id)) {
      const blurb = inkText(this, RIGHT_PAGE.x + 8, RIGHT_PAGE.y + 220, selected.blurb)
      this.root.add(blurb)
    }
  }

  private selectedEnemy = 'goblin'

  private startRun(): void {
    const save = session.save
    if (!save) return
    session.runToken += 1
    session.autoTapRate = 0
    session.devOpen = false
    session.sim = new RunSim({
      bus: session.bus,
      metaRanks: save.data.ranks,
      rng: mulberry32((Date.now() ^ (session.runToken * 997)) >>> 0),
    })
    this.scene.start('game')
  }
}

function nodeX(percent: number): number {
  return RIGHT_PAGE.x + (percent / 100) * RIGHT_PAGE.w
}

function nodeY(percent: number): number {
  return RIGHT_PAGE.y + 28 + (percent / 100) * (RIGHT_PAGE.h - 70)
}

function pixelLine(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number): void {
  const steps = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  for (let i = 0; i <= steps; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / steps)
    const y = Math.round(y0 + ((y1 - y0) * i) / steps)
    g.fillRect(x, y, 1, 1)
  }
}
