import Phaser from 'phaser'
import { audio } from './game/audio/sfx'
import { GAME_TITLE, INTERNAL_HEIGHT, INTERNAL_WIDTH } from './game/config'
import { registerBuiltInCommands } from './game/dev/commands'
import { session } from './game/session'
import { BootScene } from './game/view/BootScene'
import { DevScene } from './game/view/DevScene'
import { GameScene } from './game/view/GameScene'
import { MetaScene } from './game/view/MetaScene'
import { layoutCanvas } from './game/view/scale'
import { attachGamepadBridge } from './game/view/gamepad'
import { readSettings } from './modules/settings'
import { C, hex } from './game/view/theme'
import './style.css'

document.title = GAME_TITLE
if (typeof document !== 'undefined' && document.fonts) {
  void document.fonts.load('700 16px Silkscreen')
  void document.fonts.load('400 10px Silkscreen')
}
registerBuiltInCommands()

const bootLimit = readSettings().fpsLimit
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-root',
  width: INTERNAL_WIDTH,
  height: INTERNAL_HEIGHT,
  backgroundColor: hex(C.night),
  banner: false,
  pixelArt: true,
  fps: {
    target: bootLimit > 0 ? bootLimit : 60,
    limit: bootLimit > 0 ? bootLimit : 0,
    forceSetTimeOut: false,
  },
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

/** Phaser only sets hasFpsLimit at construction — runtime changes must flip it too. */
const applyFpsLimit = () => {
  const limit = readSettings().fpsLimit
  const loop = game.loop as unknown as {
    fpsLimit: number
    hasFpsLimit: boolean
    _limitRate: number
  }
  loop.fpsLimit = limit > 0 ? limit : 0
  loop.hasFpsLimit = limit > 0
  loop._limitRate = limit > 0 ? 1000 / limit : 0
}
const relayout = () => {
  layoutCanvas(game)
  applyFpsLimit()
}
game.events.once(Phaser.Core.Events.READY, relayout)
attachGamepadBridge()
window.addEventListener('pointerdown', () => audio.unlock())
window.addEventListener('resize', relayout)
window.visualViewport?.addEventListener('resize', relayout)
session.bus.on('onSettingsChanged', relayout)
game.canvas.addEventListener('contextmenu', (event) => event.preventDefault())

// QA/automation hook: only exposed when the URL has ?qa (used by the headless smoke test).
if (new URLSearchParams(window.location.search).has('qa')) {
  void Promise.all([import('./game/dev/registry'), import('./game/dev/commands')]).then(([registry, cmds]) => {
    ;(window as unknown as { __tapkeep: unknown }).__tapkeep = {
      game,
      session,
      devCommands: registry.devCommands,
      makeDevContext: cmds.makeDevContext,
    }
  })
}
