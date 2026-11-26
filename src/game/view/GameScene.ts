import Phaser from 'phaser'
import juice from '../data/juice.json'
import type { MenuScreenId } from '../../modules/menuScreens'
import { ENEMIES, enemyById } from '../data/enemies'
import { CASTLE_X, CONTACT_X, GROUND_Y } from '../data/layout'
import { UPGRADES } from '../data/upgrades'
import type { RunEndPayload } from '../events/types'
import { session } from '../session'
import type { EnemyInst, RunSim } from '../sim/sim'
import { atlases, type AtlasDef } from './assets'
import { attachJuice } from './juice'
import { drawModulePage } from './modulePages'
import { inkText, nineSlice, PixButton, PointerUi } from './ui'

type Actor = {
  sprite: Phaser.GameObjects.Sprite
  art: AtlasDef
  flash: number
  squash: number
  dying: boolean
}

export class GameScene extends Phaser.Scene {
  private world!: Phaser.GameObjects.Container
  private ui = new PointerUi()
  private actors = new Map<number, Actor>()
  private castle!: Phaser.GameObjects.Sprite
  private squire!: Phaser.GameObjects.Sprite
  private clouds: Phaser.GameObjects.Image[] = []
  private bars!: Phaser.GameObjects.Graphics
  private boxes!: Phaser.GameObjects.Graphics
  private briar!: Phaser.GameObjects.Image
  private shopRoot!: Phaser.GameObjects.Container
  private endRoot!: Phaser.GameObjects.Container
  private goldText!: Phaser.GameObjects.BitmapText
  private hpText!: Phaser.GameObjects.BitmapText
  private killText!: Phaser.GameObjects.BitmapText
  private crownText!: Phaser.GameObjects.BitmapText
  private waveText!: Phaser.GameObjects.BitmapText
  private hintText!: Phaser.GameObjects.BitmapText
  private qaText!: Phaser.GameObjects.BitmapText
  private forfeit!: PixButton
  private gear!: PixButton
  private shopButtons: PixButton[] = []
  private shown = ''
  private settings = false
  private menu: MenuScreenId | null = null
  private confirm = false
  private autoAcc = 0
  private castleFlash = 0
  private squireSwing = 0
  private off: Array<() => void> = []

  constructor() {
    super('game')
  }

  create(): void {
    if (!session.sim) {
      this.scene.start('meta')
      return
    }
    this.cameras.main.setRoundPixels(true)
    this.world = this.add.container(0, 0)
    this.world.add(this.add.image(0, 0, 'field').setOrigin(0, 0))
    this.clouds = [70, 240, 430].map((x, index) => {
      const cloud = this.add.image(x, 28 + index * 10, 'cloud').setOrigin(0, 0)
      this.world.add(cloud)
      return cloud
    })
    const arts = atlases(this)
    const castleArt = arts.get('castle')!
    this.castle = this.add.sprite(CASTLE_X, GROUND_Y, 'castle', 0).setOrigin(castleArt.pivot.x, castleArt.pivot.y)
    this.castle.play('castle:idle')
    this.world.add(this.castle)
    const squireArt = arts.get('squire')!
    this.squire = this.add.sprite(CASTLE_X + 36, GROUND_Y, 'squire', 0).setOrigin(squireArt.pivot.x, squireArt.pivot.y)
    this.squire.play('squire:idle')
    this.world.add(this.squire)
    this.briar = this.add.image(CONTACT_X + 36, GROUND_Y, 'briar').setOrigin(0.5, 1)
    this.world.add(this.briar)
    this.bars = this.add.graphics()
    this.boxes = this.add.graphics()
    this.world.add(this.bars)
    this.world.add(this.boxes)
    const juiceRig = attachJuice(this, this.world, this.actors, () => session.sim, () => this.castle)
    this.off.push(() => juiceRig.destroy())
    this.buildHud()
    this.shopRoot = this.add.container(0, 0).setDepth(900)
    this.endRoot = this.add.container(0, 0).setDepth(950)
    session.pointer = (pointer, phase) => {
      if (phase === 'down') this.onDown(pointer)
      if (phase === 'move') this.ui.move(pointer.id, pointer.x, pointer.y)
      if (phase === 'up') this.ui.up(pointer.id)
    }
    this.off.push(
      session.bus.on('onHit', (event) => {
        if (event.source === 'tap') this.squireSwing = 180
      }),
      session.bus.on('onCastleDamaged', () => {
        this.castleFlash = juice.flash.durationMs
      }),
      session.bus.on('onRunEnd', (event) => {
        session.save?.commitRun(event)
      }),
    )
    const onKey = (event: KeyboardEvent) => {
      if (session.devOpen) return
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        if (session.sim?.phase === 'recap') session.sim.openShop()
        else if (session.sim?.phase === 'intermission') session.sim.beginNextWave()
      }
    }
    window.addEventListener('keydown', onKey)
    this.events.once('shutdown', () => {
      window.removeEventListener('keydown', onKey)
      for (const unsub of this.off) unsub()
      if (session.pointer) session.pointer = null
    })
  }

  update(_time: number, delta: number): void {
    const sim = session.sim
    if (!sim) return
    if (session.autoTapRate > 0 && sim.phase === 'combat' && !sim.paused && !session.devOpen) {
      this.autoAcc += delta
      const step = 1000 / session.autoTapRate
      while (this.autoAcc >= step) {
        this.autoAcc -= step
        sim.tapFront()
      }
    }
    sim.update(delta)
    this.syncActors(delta)
    this.syncCastle(delta)
    this.driftClouds(delta)
    const signature = `${sim.phase}:${this.settings}:${this.confirm}:${this.menu}:${sim.wave}:${sim.castleLevel}:${sim.tavernDebt.toJSON()}`
    if (signature !== this.shown) {
      this.shown = signature
      this.layout(sim)
    }
    this.refreshHud(sim)
    if (sim.phase === 'intermission') this.refreshShop(sim)
  }

  private buildHud(): void {
    const bar = nineSlice(this, 'wood', 'hud-bar', 640, 26, 8)
    this.add.image(0, 0, bar).setOrigin(0, 0).setDepth(850)
    this.add.image(6, 5, 'icon_gold').setDepth(851)
    this.add.image(110, 5, 'icon_heart').setDepth(851)
    this.add.image(230, 5, 'icon_skull').setDepth(851)
    this.add.image(330, 5, 'icon_crown').setDepth(851)
    const light = 0xfff6dc
    this.goldText = inkText(this, 24, 8, '0', 8, light).setDepth(851)
    this.hpText = inkText(this, 128, 8, '0', 8, light).setDepth(851)
    this.killText = inkText(this, 248, 8, '0', 8, light).setDepth(851)
    this.crownText = inkText(this, 348, 8, '0', 8, light).setDepth(851)
    this.waveText = inkText(this, 430, 8, 'Wave 1', 8, light).setDepth(851)
    this.hintText = inkText(this, 200, 40, '', 8, light).setDepth(851)
    this.qaText = inkText(this, 8, 332, '', 8, 0xffd35a).setDepth(851)
    this.forfeit = new PixButton(this, 600, 36, 32, 22, 'Go')
    this.gear = new PixButton(this, 600, 64, 32, 22, 'Set')
    this.forfeit.image.setDepth(851)
    this.forfeit.label.setDepth(852)
    this.gear.image.setDepth(851)
    this.gear.label.setDepth(852)
  }

  private layout(sim: RunSim): void {
    this.ui.clear()
    this.shopRoot.removeAll(true)
    this.endRoot.removeAll(true)
    this.shopButtons = []
    sim.paused = this.settings && sim.phase !== 'ended'
    if (sim.phase !== 'ended') {
      this.ui.add(this.forfeit.control(() => {
        this.confirm = !this.confirm
        this.shown = ''
      }))
      this.ui.add(this.gear.control(() => {
        this.settings = !this.settings
        this.shown = ''
      }))
    }
    if (this.confirm && sim.phase !== 'ended') this.buildConfirm(sim)
    if (this.settings && sim.phase !== 'ended') this.buildSettings()
    if (sim.phase === 'recap') this.buildRecap(sim)
    if (this.menu && sim.phase === 'intermission') {
      drawModulePage(this, this.shopRoot, this.ui, this.menu, () => {
        this.menu = null
        this.shown = ''
      }, sim, () => {
        this.shown = ''
      })
      return
    }
    if (sim.phase === 'intermission') this.buildShop(sim)
    if (sim.phase === 'ended' && sim.result) this.buildEnd(sim.result)
  }

  private buildConfirm(sim: RunSim): void {
    const panel = this.add.image(180, 120, nineSlice(this, 'parchment', 'confirm', 280, 90, 8)).setOrigin(0, 0)
    const copy = inkText(this, 200, 136, 'Really retreat?')
    const stay = new PixButton(this, 200, 164, 100, 28, 'Stay')
    const go = new PixButton(this, 320, 164, 110, 28, 'Retreat')
    this.endRoot.add([panel, copy, stay.image, stay.label, go.image, go.label])
    this.ui.add(stay.control(() => {
      this.confirm = false
      this.shown = ''
    }))
    this.ui.add(go.control(() => sim.forfeit()))
  }

  private buildSettings(): void {
    const save = session.save
    if (!save) return
    const panel = this.add.image(160, 80, nineSlice(this, 'parchment', 'settings', 320, 150, 8)).setOrigin(0, 0)
    const label = inkText(this, 180, 96, `Rattle ${Math.round(save.data.screenshakeIntensity * 100)}%`)
    const track = this.add.rectangle(180, 116, 180, 8, 0xc9a878).setOrigin(0, 0)
    const knob = this.add.rectangle(180 + save.data.screenshakeIntensity * 168, 112, 10, 14, 0x3a2418).setOrigin(0, 0)
    const sound = inkText(this, 180, 136, `Sound ${Math.round(save.data.sfx * 100)}%`)
    const soundTrack = this.add.rectangle(180, 156, 180, 8, 0xc9a878).setOrigin(0, 0)
    const soundKnob = this.add.rectangle(180 + save.data.sfx * 168, 152, 10, 14, 0x3a2418).setOrigin(0, 0)
    const close = new PixButton(this, 180, 176, 90, 24, 'Close')
    this.endRoot.add([panel, label, track, knob, sound, soundTrack, soundKnob, close.image, close.label])
    this.ui.add({
      x: 180,
      y: 106,
      w: 180,
      h: 22,
      onDrag: (x) => {
        save.setShake(Math.round(Math.max(0, Math.min(1, (x - 180) / 180)) * 20) / 20)
        this.shown = ''
      },
    })
    this.ui.add({
      x: 180,
      y: 146,
      w: 180,
      h: 22,
      onDrag: (x) => {
        save.setSfx(Math.round(Math.max(0, Math.min(1, (x - 180) / 180)) * 20) / 20)
        this.shown = ''
      },
    })
    this.ui.add(close.control(() => {
      this.settings = false
      this.shown = ''
    }))
  }

  private buildRecap(sim: RunSim): void {
    const stat = sim.waveStats[sim.waveStats.length - 1]
    const panel = this.add.image(90, 36, nineSlice(this, 'parchment', 'recap', 460, 280, 8)).setOrigin(0, 0)
    const title = inkText(this, 320, 48, `Wave ${sim.wave} done`, 16).setOrigin(0.5, 0)
    const accuracy = stat && stat.taps > 0 ? Math.round((stat.hits / stat.taps) * 100) : 100
    const wasted = stat ? stat.taps - stat.hits : 0
    const lines = inkText(
      this,
      112,
      76,
      `Tap accuracy ${accuracy}%\nWasted taps ${wasted}\nGold gained ${stat?.goldEarned.format() ?? '0'}`,
    )
    this.shopRoot.add([panel, title, lines])
    const defeated = ENEMIES.filter((enemy) => (stat?.killsByType[enemy.id] ?? 0) > 0)
    defeated.forEach((enemy, index) => {
      const x = 120 + (index % 5) * 80
      const y = 150 + Math.floor(index / 5) * 52
      const art = atlases(this).get(enemy.artKey)
      const sprite = this.add.sprite(x, y + 28, enemy.artKey, 0).setOrigin(art?.pivot.x ?? 0.5, art?.pivot.y ?? 1)
      if (this.anims.exists(`${enemy.artKey}:idle`)) sprite.play(`${enemy.artKey}:idle`)
      const count = inkText(this, x + 16, y + 8, `x${stat?.killsByType[enemy.id] ?? 0}`)
      this.shopRoot.add([sprite, count])
    })
    if (defeated.length === 0) {
      this.shopRoot.add(inkText(this, 112, 160, 'Nothing defeated.'))
    }
    const next = new PixButton(this, 112, 250, 160, 28, 'Continue')
    this.shopRoot.add([next.image, next.label])
    this.ui.add(next.control(() => sim.openShop()))
  }

  private buildShop(sim: RunSim): void {
    const panel = this.add.image(80, 40, nineSlice(this, 'parchment', 'shop', 460, 270, 8)).setOrigin(0, 0)
    const header = inkText(this, 96, 48, `Between waves. Gold ${sim.gold.format()}`)
    const help = inkText(this, 96, 60, 'Tap harder. The gate only buys time.')
    this.shopRoot.add([panel, header, help])
    UPGRADES.forEach((upgrade, index) => {
      const col = index % 2
      const row = Math.floor(index / 2)
      const x = 96 + col * 220
      const y = 78 + row * 36
      const button = new PixButton(this, x, y, 208, 32, upgrade.name)
      this.shopButtons.push(button)
      this.shopRoot.add([button.image, button.label])
      this.ui.add(button.control(() => {
        const cost = sim.cost(upgrade.id)
        const bought = cost ? sim.buy(upgrade.id) : false
        if (bought && cost) {
          session.bus.emit('onPurchase', {
            kind: 'upgrade',
            id: upgrade.id,
            cost,
            level: sim.level(upgrade.id),
            x: x + 100,
            y: y + 16,
          })
        }
        this.refreshShop(sim)
      }))
    })
    const tavern = new PixButton(this, 310, 268, 70, 28, 'Tavern')
    const lab = new PixButton(this, 384, 268, 54, 28, 'Lab')
    const walls = new PixButton(this, 442, 268, 70, 28, 'Walls')
    this.shopRoot.add([tavern.image, tavern.label, lab.image, lab.label, walls.image, walls.label])
    this.ui.add(tavern.control(() => { this.menu = 'tavern'; this.shown = '' }))
    this.ui.add(lab.control(() => { this.menu = 'researchLab'; this.shown = '' }))
    this.ui.add(walls.control(() => { this.menu = 'castle'; this.shown = '' }))
    const next = new PixButton(this, 96, 268, 200, 28, `Start wave ${sim.wave + 1}`)
    this.shopRoot.add([next.image, next.label])
    this.ui.add(next.control(() => sim.beginNextWave()))
    this.refreshShop(sim)
  }

  private buildEnd(result: RunEndPayload): void {
    const panel = this.add.image(140, 70, nineSlice(this, 'parchment', 'end', 360, 180, 8)).setOrigin(0, 0)
    const title = inkText(this, 320, 88, result.reason === 'death' ? 'The gate fell.' : 'You leg it.', 16).setOrigin(0.5, 0)
    const body = inkText(this, 160, 120, `Cleared ${result.cleared}   Died on ${result.wave}\nKills ${result.kills}`)
    const crowns = inkText(this, 320, 160, `${result.crowns.format()} crowns`, 16).setOrigin(0.5, 0)
    const back = new PixButton(this, 220, 200, 200, 28, 'Back to the keep')
    this.endRoot.add([panel, title, body, crowns, back.image, back.label])
    this.ui.add(back.control(() => {
      session.sim = null
      this.scene.start('meta')
    }))
  }

  private refreshHud(sim: RunSim): void {
    this.goldText.setText(sim.gold.format())
    this.hpText.setText(`${sim.castleHp.format()}/${sim.stats.maxHp.format()}`)
    this.killText.setText(String(sim.kills))
    this.crownText.setText(session.save?.data.crowns.format() ?? '0')
    const waveLabel =
      sim.phase === 'recap' ? `Wave ${sim.wave} recap` : sim.phase === 'intermission' ? `Wave ${sim.wave} shop` : `Wave ${sim.wave}`
    this.waveText.setText(waveLabel)
    this.hintText.setText(sim.wave === 1 && sim.phase === 'combat' && sim.kills < 3 ? 'Tap the goblins.' : '')
    const notes = []
    if (session.autoTapRate > 0) notes.push(`QA auto ${session.autoTapRate}/s`)
    if (sim.timeScale !== 1) notes.push(`QA ${sim.timeScale}x`)
    if (sim.godMode) notes.push('QA god')
    this.qaText.setText(notes.join('  '))
    this.briar.setVisible(sim.stats.zoneSlow > 0 || (session.save?.rank('longGrass') ?? 0) > 0)
  }

  private refreshShop(sim: RunSim): void {
    UPGRADES.forEach((upgrade, index) => {
      const button = this.shopButtons[index]
      if (!button) return
      const level = sim.level(upgrade.id)
      const cost = sim.cost(upgrade.id)
      const price = cost ? cost.format() : 'MAX'
      button.setText(`${upgrade.name} ${level} ${price}`)
      button.label.setTint(!cost || sim.gold.gte(cost) ? 0x3a2418 : 0x8a6848)
    })
    const header = this.shopRoot.list.find((child) => child instanceof Phaser.GameObjects.BitmapText) as Phaser.GameObjects.BitmapText | undefined
    header?.setText(`Between waves. Gold ${sim.gold.format()}`.toUpperCase())
  }

  private syncActors(delta: number): void {
    const sim = session.sim
    if (!sim) return
    const arts = atlases(this)
    for (const enemy of sim.enemies) {
      let actor = this.actors.get(enemy.uid)
      if (!actor) {
        const def = enemyById(enemy.defId)
        const art = arts.get(def.artKey)
        if (!art) continue
        const sprite = this.add.sprite(enemy.x, enemy.y, art.key, 0).setOrigin(art.pivot.x, art.pivot.y)
        sprite.play(`${art.key}:walk`)
        this.world.add(sprite)
        actor = { sprite, art, flash: 0, squash: 0, dying: false }
        this.actors.set(enemy.uid, actor)
        session.save?.discover(def.id)
      }
      actor.sprite.setPosition(Math.round(enemy.x), Math.round(enemy.y))
      actor.sprite.setDepth(180 + enemy.y)
      if (actor.flash > 0) {
        actor.flash -= delta
        actor.sprite.setFrame(actor.art.animations.flash?.start ?? 0)
      } else if (!actor.dying) {
        const key = `${actor.art.key}:${enemy.state === 'attack' ? 'idle' : 'walk'}`
        if (actor.sprite.anims.currentAnim?.key !== key) actor.sprite.play(key)
      }
      if (actor.squash > 0) {
        actor.squash -= delta
        const k = Math.max(0, actor.squash / juice.squash.durationMs)
        actor.sprite.setScale(1 + (juice.squash.scaleX - 1) * k, 1 + (juice.squash.scaleY - 1) * k)
      } else actor.sprite.setScale(1, 1)
    }
    this.bars.clear()
    for (const enemy of sim.enemies) this.drawBar(enemy)
    this.boxes.clear()
    if (session.showHitboxes) {
      this.boxes.lineStyle(1, 0xff44aa, 1)
      for (const enemy of sim.enemies) {
        const size = enemyById(enemy.defId).size === 'boss' ? 44 : enemyById(enemy.defId).size === 'elite' ? 30 : 22
        this.boxes.strokeRect(Math.round(enemy.x - size / 2), Math.round(enemy.y - size), size, size)
      }
    }
  }

  private drawBar(enemy: EnemyInst): void {
    const ratio = Math.max(0, Math.min(1, enemy.hp.div(enemy.maxHp.max(1)).toNumber()))
    const width = enemy.boss ? 36 : 16
    const height = enemy.boss ? 40 : enemyById(enemy.defId).size === 'elite' ? 28 : 20
    const x = Math.round(enemy.x - width / 2)
    const y = Math.round(enemy.y - height - 5)
    this.bars.fillStyle(0x241820, 1)
    this.bars.fillRect(x - 1, y, width + 2, 3)
    this.bars.fillStyle(ratio > 0.35 ? 0x6fbf45 : 0xd4534c, 1)
    this.bars.fillRect(x, y + 1, Math.round(width * ratio), 1)
  }

  private syncCastle(delta: number): void {
    const sim = session.sim
    if (!sim) return
    if (this.castleFlash > 0) {
      this.castleFlash -= delta
      const art = atlases(this).get('castle')
      if (art?.animations.flash) this.castle.setFrame(art.animations.flash.start)
    } else {
      const ratio = sim.castleHp.div(sim.stats.maxHp.max(1)).toNumber()
      const damaged = ratio < 0.5 && this.anims.exists('castle:damaged')
      const key = damaged ? 'castle:damaged' : 'castle:idle'
      if (this.castle.anims.currentAnim?.key !== key) this.castle.play(key)
    }
    if (this.squireSwing > 0) {
      this.squireSwing -= delta
      if (this.squire.anims.currentAnim?.key !== 'squire:hit') this.squire.play('squire:hit')
    } else if (this.squire.anims.currentAnim?.key !== 'squire:idle') {
      this.squire.play('squire:idle')
    }
  }

  private driftClouds(delta: number): void {
    for (const cloud of this.clouds) {
      cloud.x -= delta * 0.004
      if (cloud.x < -50) cloud.x = 660
    }
  }

  private onDown(pointer: { id: number; x: number; y: number }): void {
    if (this.ui.down(pointer.id, pointer.x, pointer.y)) return
    const sim = session.sim
    if (!sim || sim.phase !== 'combat' || sim.paused) return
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
    const size = enemyById(enemy.defId).size === 'boss' ? 48 : enemyById(enemy.defId).size === 'elite' ? 32 : 24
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
