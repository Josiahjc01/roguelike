import Phaser from 'phaser'
import { audio } from './game/audio/sfx'
import { GAME_TITLE, INTERNAL_HEIGHT, INTERNAL_WIDTH } from './game/config'
import { registerBuiltInCommands } from './game/dev/commands'
import { BootScene } from './game/view/BootScene'
import { DevScene } from './game/view/DevScene'
import { GameScene } from './game/view/GameScene'
import { MetaScene } from './game/view/MetaScene'
import { layoutCanvas } from './game/view/scale'
import './style.css'

document.title = GAME_TITLE
registerBuiltInCommands()

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  width: INTERNAL_WIDTH,
  height: INTERNAL_HEIGHT,
  backgroundColor: '#140e14',
  banner: false,
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.NONE,
    width: INTERNAL_WIDTH,
    height: INTERNAL_HEIGHT,
    zoom: 1,
    autoRound: true,
  },
  render: {
    pixelArt: true,
    antialias: false,
    antialiasGL: false,
    roundPixels: true,
  },
  input: {
    activePointers: 3,
  },
  scene: [BootScene, MetaScene, GameScene, DevScene],
})

const relayout = () => layoutCanvas(game)
game.events.once(Phaser.Core.Events.READY, relayout)
window.addEventListener('pointerdown', () => audio.unlock())
window.addEventListener('resize', relayout)
window.visualViewport?.addEventListener('resize', relayout)
game.events.on('prestep', relayout)
game.canvas.addEventListener('contextmenu', (event) => event.preventDefault())
