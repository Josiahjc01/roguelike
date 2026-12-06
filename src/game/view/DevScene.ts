import Phaser from 'phaser'
import { commandLabel, devCommands, type DevPage } from '../dev/registry'
import { makeDevContext } from '../dev/commands'
import { session, onSession } from '../session'
import { inkText, PixButton, PointerUi, type Control } from './ui'

const PAGES: DevPage[] = ['economy', 'combat', 'wave', 'view', 'modules', 'screens']

export class DevScene extends Phaser.Scene {
  private ui = new PointerUi()
  private root!: Phaser.GameObjects.Container
  private page: DevPage = 'economy'
  private note = ''
  private fps!: Phaser.GameObjects.Text

  constructor() {
    super('dev')
  }

  create(): void {
    this.cameras.main.setRoundPixels(true)
    this.root = this.add.container(0, 0).setDepth(4000)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === '`' || event.key === 'F1') {
        event.preventDefault()
        this.toggle()
      } else if (event.key === 'Escape' && session.devOpen) {
        event.preventDefault()
        this.toggle()
      }
    }
    window.addEventListener('keydown', onKey)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.ui.down(pointer.id, pointer.x, pointer.y)) return
      if (session.devOpen) return
      session.pointer?.(pointer, 'down')
    })
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      this.ui.move(pointer.id, pointer.x, pointer.y)
      if (!session.devOpen) session.pointer?.(pointer, 'move')
    })
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      this.ui.up(pointer.id)
      if (!session.devOpen) session.pointer?.(pointer, 'up')
    })
    this.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (!session.devOpen) session.wheel?.(dy)
    })
    this.events.once('shutdown', () => window.removeEventListener('keydown', onKey))
    this.fps = inkText(this, 12, 28, '', 8, 0xeab544).setDepth(3990)
    onSession(() => this.render())
    this.render()
  }

  update(): void {
    if (!this.fps) return
    this.fps.setVisible(session.showFps)
    if (session.showFps) this.fps.setText(`FPS ${Math.round(this.game.loop.actualFps)}`)
  }

  private toggle(): void {
    session.devOpen = !session.devOpen
    this.note = ''
    this.render()
  }

  private render(): void {
    this.root.removeAll(true)
    this.ui.clear()
    const ctx = makeDevContext((text) => {
      this.note = text
      this.render()
    })
    if (!session.devOpen) {
      // Far bottom-right: clear of meta close chips (top-right) and combat Tap/HP strip (bottom-left).
      const button = new PixButton(this, 606, 342, 30, 14, 'Dev')
      this.root.add([button.image, button.label])
      this.ui.add(button.control(() => this.toggle()))
      return
    }
    const dim = this.add.rectangle(0, 0, 640, 360, 0x140e14, 0.55).setOrigin(0, 0)
    const panel = this.add.rectangle(12, 24, 616, 324, 0xf3e2c0).setOrigin(0, 0).setStrokeStyle(2, 0x3a2418)
    this.root.add([dim, panel])
    this.ui.add({ x: 12, y: 24, w: 616, h: 324 })
    const title = inkText(this, 24, 30, 'QA bench')
    const close = new PixButton(this, 540, 30, 72, 20, 'Close')
    this.root.add([title, close.image, close.label])
    this.ui.add(close.control(() => this.toggle()))
    PAGES.forEach((page, index) => {
      const button = new PixButton(this, 20 + index * 90, 52, 86, 18, page[0].toUpperCase() + page.slice(1))
      this.root.add([button.image, button.label])
      this.ui.add(button.control(() => {
        this.page = page
        this.render()
      }))
    })
    let y = 78
    let column = 0
    const controls: Control[] = []
    const addButton = (x: number, yy: number, w: number, h: number, label: string, press: () => void) => {
      const button = new PixButton(this, x, yy, w, h, label)
      this.root.add([button.image, button.label])
      controls.push(button.control(press))
    }
    for (const command of devCommands(this.page)) {
      if (command.kind === 'button') {
        const x = 24 + column * 148
        addButton(x, y, 142, 22, commandLabel(command, ctx), () => command.run?.(ctx))
        column += 1
        if (column === 4) {
          column = 0
          y += 26
        }
      } else {
        if (column !== 0) {
          column = 0
          y += 26
        }
        const label = inkText(this, 24, y + 4, commandLabel(command, ctx))
        this.root.add(label)
        if (command.kind === 'choice' && command.options && command.get && command.set) {
          const current = command.get(ctx)
          command.options.forEach((option, index) => {
            const selected = Math.abs(option - current) < 0.001
            addButton(150 + index * 54, y, 50, 20, (command.optionLabel?.(option) ?? String(option)) + (selected ? '*' : ''), () => command.set?.(ctx, option))
          })
        }
        if (command.kind === 'stepper' && command.get && command.set) {
          const value = command.get(ctx)
          addButton(160, y, 28, 20, '-', () => command.set?.(ctx, Math.max(command.min ?? 1, value - (command.step ?? 1))))
          const read = inkText(this, 210, y + 4, String(value))
          this.root.add(read)
          addButton(250, y, 28, 20, '+', () => command.set?.(ctx, Math.min(command.max ?? 40, value + (command.step ?? 1))))
        }
        y += 26
      }
    }
    for (const control of controls) this.ui.add(control)
    const note = inkText(this, 24, 320, this.note || 'Auto-tap is QA only.')
    this.root.add(note)
  }
}
