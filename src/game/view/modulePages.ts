import Phaser from 'phaser'
import { ACHIEVEMENTS } from '../../modules/achievements'
import { CASTLE_MAX_LEVEL, castleUpgradeCost } from '../../modules/castleUpgrades'
import { MENU_BACK, MENU_FRAME, MENU_LABEL, type MenuScreenId } from '../../modules/menuScreens'
import { RESEARCH, researchCost } from '../../modules/researchLab'
import { readSettings } from '../../modules/settings'
import { lifetimeStats } from '../../modules/stats'
import { TAVERN_DEBT, TAVERN_LOAN } from '../../modules/tavern'
import { session } from '../session'
import type { RunSim } from '../sim/sim'
import { inkText, nineSlice, PixButton, type PointerUi } from './ui'

export function drawModulePage(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  ui: PointerUi,
  screen: MenuScreenId,
  back: () => void,
  sim: RunSim | null,
  refresh: () => void = () => {},
): void {
  const panel = scene.add.image(MENU_FRAME.x, MENU_FRAME.y, nineSlice(scene, 'parchment', `menu-${screen}`, MENU_FRAME.w, MENU_FRAME.h, 8)).setOrigin(0, 0)
  const title = inkText(scene, 32, 32, MENU_LABEL[screen], 16)
  const close = new PixButton(scene, MENU_BACK.x, MENU_BACK.y, MENU_BACK.w, MENU_BACK.h, 'Back')
  root.add([panel, title, close.image, close.label])
  ui.add(close.control(back))
  if (screen === 'settings') drawSettings(scene, root, ui, refresh)
  if (screen === 'stats') drawStats(scene, root)
  if (screen === 'achievements') drawFeats(scene, root)
  if (screen === 'castle') drawCastle(scene, root, ui, sim)
  if (screen === 'tavern') drawTavern(scene, root, ui, sim)
  if (screen === 'researchLab') drawLab(scene, root, ui, sim)
}

function drawSettings(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, refresh: () => void): void {
  const settings = readSettings()
  root.add(inkText(scene, 32, 64, `Rattle ${Math.round(settings.screenshakeIntensity * 100)}%`))
  root.add(scene.add.rectangle(32, 84, 160, 8, 0xc9a878).setOrigin(0, 0))
  root.add(scene.add.rectangle(32 + settings.screenshakeIntensity * 148, 80, 8, 14, 0x3a2418).setOrigin(0, 0))
  ui.add({
    x: 32,
    y: 76,
    w: 160,
    h: 22,
    onDrag: (x) => {
      session.bus.emit('onSettingsChanged', {
        screenshakeIntensity: Math.round(Math.max(0, Math.min(1, (x - 32) / 160)) * 20) / 20,
        sfxVolume: settings.sfxVolume,
        displayScale: settings.displayScale,
      })
      refresh()
    },
  })
  root.add(inkText(scene, 32, 108, `Sound ${Math.round(settings.sfxVolume * 100)}%`))
  root.add(scene.add.rectangle(32, 128, 160, 8, 0xc9a878).setOrigin(0, 0))
  root.add(scene.add.rectangle(32 + settings.sfxVolume * 148, 124, 8, 14, 0x3a2418).setOrigin(0, 0))
  ui.add({
    x: 32,
    y: 118,
    w: 160,
    h: 22,
    onDrag: (x) => {
      session.bus.emit('onSettingsChanged', {
        screenshakeIntensity: settings.screenshakeIntensity,
        sfxVolume: Math.round(Math.max(0, Math.min(1, (x - 32) / 160)) * 20) / 20,
        displayScale: settings.displayScale,
      })
      refresh()
    },
  })
  root.add(inkText(scene, 32, 152, 'Window scale. Buffer stays 640x360.'))
  ;(['auto', 1, 2, 3, 4] as const).forEach((choice, index) => {
    const button = new PixButton(scene, 32 + index * 70, 176, 64, 22, choice === 'auto' ? 'Auto' : `${choice}x`)
    root.add([button.image, button.label])
    ui.add(button.control(() => {
      session.bus.emit('onSettingsChanged', {
        screenshakeIntensity: settings.screenshakeIntensity,
        sfxVolume: settings.sfxVolume,
        displayScale: choice,
      })
      refresh()
    }))
  })
}

function drawStats(scene: Phaser.Scene, root: Phaser.GameObjects.Container): void {
  const stats = lifetimeStats()
  root.add(inkText(scene, 32, 72, `Best wave ${stats.bestWave}\nRuns ${stats.runs}\nKills ${stats.kills}\nCrowns ${stats.crowns}\nFeats ${stats.achievements}`))
}

function drawFeats(scene: Phaser.Scene, root: Phaser.GameObjects.Container): void {
  const owned = new Set(session.save?.data.achievements ?? [])
  ACHIEVEMENTS.forEach((feat, index) => {
    const y = 70 + index * 36
    root.add(inkText(scene, 32, y, owned.has(feat.id) ? feat.name : '???'))
    root.add(inkText(scene, 32, y + 12, owned.has(feat.id) ? feat.blurb : 'Still locked'))
  })
}

function drawCastle(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, sim: RunSim | null): void {
  const level = sim?.castleLevel ?? 0
  const cost = level >= CASTLE_MAX_LEVEL ? 'MAX' : castleUpgradeCost(level).format()
  root.add(inkText(scene, 32, 72, `Walls ${level}/${CASTLE_MAX_LEVEL}\n+3 gate HP this run\nNext ${cost} gold`))
  const buy = new PixButton(scene, 32, 140, 140, 28, 'Raise wall')
  root.add([buy.image, buy.label])
  ui.add(buy.control(() => session.bus.emit('onRequestCastleUpgrade', {})))
}

function drawTavern(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, sim: RunSim | null): void {
  root.add(inkText(scene, 32, 72, `Borrow ${TAVERN_LOAN.format()} gold\nOwe ${sim?.tavernDebt.format() ?? '0'} of ${TAVERN_DEBT.format()}\nResets when the run ends`))
  const loan = new PixButton(scene, 32, 140, 120, 28, 'Borrow')
  const repay = new PixButton(scene, 164, 140, 120, 28, 'Repay')
  root.add([loan.image, loan.label, repay.image, repay.label])
  ui.add(loan.control(() => session.bus.emit('onRequestTavernLoan', {})))
  ui.add(repay.control(() => session.bus.emit('onRequestTavernRepay', {})))
}

function drawLab(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, sim: RunSim | null): void {
  RESEARCH.forEach((def, index) => {
    const rank = sim?.researchRanks[def.id] ?? 0
    const y = 70 + index * 56
    root.add(inkText(scene, 32, y, `${def.name} ${rank}/${def.maxRank}`))
    root.add(inkText(scene, 32, y + 12, `${def.blurb} ${rank >= def.maxRank ? 'MAX' : researchCost(rank).format() + 'g'}`))
    const buy = new PixButton(scene, 360, y, 100, 24, 'Study')
    root.add([buy.image, buy.label])
    ui.add(buy.control(() => session.bus.emit('onRequestResearch', { id: def.id })))
  })
}
