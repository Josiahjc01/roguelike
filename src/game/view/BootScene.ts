import Phaser from 'phaser'
import { audio, bindAudio } from '../audio/sfx'
import { applyStartupDisplay, musicGain, sfxGain } from '../../modules/settings'
import { bindModules } from '../../modules/bind'
import { bindSteam } from '../../steam/bindSteam'
import { ENEMIES } from '../data/enemies'
import { FACTION_TRIM_ATLAS_KEYS } from '../data/factionTrims'
import { createSaveBackend } from '../save/storage'
import { SaveGame } from '../save/save'
import { session } from '../session'
import type { AtlasDef } from './assets'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  create(): void {
    void this.boot()
  }

  private async boot(): Promise<void> {
    session.save = new SaveGame(createSaveBackend())
    await session.save.load()
    bindAudio(session.bus, () => sfxGain())
    audio.setMusicVolume(musicGain())
    session.bus.on('onSettingsChanged', () => audio.setMusicVolume(musicGain()))
    session.showFps = session.save.data.showFps
    applyStartupDisplay()
    bindModules(session.bus)
    // Steamworks no-ops when the Electron bridge / Steam client is absent.
    bindSteam(session.bus)

    const enemyKeys = ENEMIES.map((e) => e.artKey)
    const defs = new Map<string, AtlasDef>()

    await this.loadQueue((loader) => {
      for (const key of enemyKeys) {
        loader.atlas(key, `assets/enemies/${key}.png`, `assets/enemies/${key}.json`)
      }
      loader.atlas('castle_tiers', 'assets/castle/castle_tiers.png', 'assets/castle/castle_tiers.json')
      loader.image('keep_archer', 'assets/castle/keep_archer.png')
      loader.atlas('ui_kit2', 'assets/ui/ui_kit2.png', 'assets/ui/ui_kit2.json')
      loader.atlas('ui_kit3', 'assets/ui/ui_kit3.png', 'assets/ui/ui_kit3.json')
      loader.atlas('dice_sprites', 'assets/ui/dice_sprites.png', 'assets/ui/dice_sprites.json')
      loader.image('war_horn', 'assets/ui/war_horn.png')
      loader.image('legacy_sanctum', 'assets/legacy/legacy_sanctum.png')
      loader.image('legacy_essence', 'assets/legacy/legacy_essence.png')
      loader.image('legacy_essence_lg', 'assets/legacy/legacy_essence_lg.png')
      loader.atlas('legacy_icons', 'assets/legacy/legacy_icons.png', 'assets/legacy/legacy_icons.json')
      loader.atlas('icons', 'assets/ui/icons.png', 'assets/ui/icons.json')
      loader.atlas('statIcons', 'assets/ui/icons_stats.png', 'assets/ui/icons_stats.json')
      loader.atlas('tavern_barkeep', 'assets/ui/tavern_barkeep.png', 'assets/ui/tavern_barkeep.json')
      // Art PR #5 / art_code_wiring.json — Gemini stills 01–06 sprites + plates
      loader.atlas('tavern_npcs', 'assets/ui/tavern_npcs.png', 'assets/ui/tavern_npcs.json')
      loader.atlas('tavern_npcs_anim', 'assets/ui/tavern_npcs_anim.png', 'assets/ui/tavern_npcs_anim.json')
      loader.atlas('tavern_candles', 'assets/ui/tavern_candles.png', 'assets/ui/tavern_candles.json')
      loader.atlas('legacy_vfx', 'assets/legacy/legacy_vfx.png', 'assets/legacy/legacy_vfx.json')
      loader.atlas('dice_dealer', 'assets/ui/dice_dealer.png', 'assets/ui/dice_dealer.json')
      loader.atlas('dice_props', 'assets/ui/dice_props.png', 'assets/ui/dice_props.json')
      loader.atlas('icons_crown_tree', 'assets/ui/icons_crown_tree.png', 'assets/ui/icons_crown_tree.json')
      loader.atlas('icons_settings', 'assets/ui/icons_settings.png', 'assets/ui/icons_settings.json')
      loader.atlas('chrome_still', 'assets/ui/chrome_still.png', 'assets/ui/chrome_still.json')
      loader.atlas('frame_riveted', 'assets/ui/frame_riveted.png', 'assets/ui/frame_riveted.json')
      loader.atlas('relics', 'assets/relics/relics.png', 'assets/relics/relics.json')
      loader.atlas('relic_frames', 'assets/relics/relic_frames.png', 'assets/relics/relic_frames.json')
      loader.atlas('chest_chamber', 'assets/relics/chest_chamber.png', 'assets/relics/chest_chamber.json')
      // Must #7 — Faction trim kits (Goblin Court / Spore Cabal / Iron Legion)
      // Explicit asset path strings so orphanAssets / content_lint scanners stay green.
      loader.atlas('faction_trims', 'assets/enemies/factions/faction_trims.png', 'assets/enemies/factions/faction_trims.json')
      loader.atlas('goblin_grunt__goblin_court', 'assets/enemies/factions/goblin_grunt__goblin_court.png', 'assets/enemies/factions/goblin_grunt__goblin_court.json')
      loader.atlas('goblin_sprinter__goblin_court', 'assets/enemies/factions/goblin_sprinter__goblin_court.png', 'assets/enemies/factions/goblin_sprinter__goblin_court.json')
      loader.atlas('frenzy_raider__goblin_court', 'assets/enemies/factions/frenzy_raider__goblin_court.png', 'assets/enemies/factions/frenzy_raider__goblin_court.json')
      loader.atlas('mushroom_shaman__spore_cabal', 'assets/enemies/factions/mushroom_shaman__spore_cabal.png', 'assets/enemies/factions/mushroom_shaman__spore_cabal.json')
      loader.atlas('briar_mite__spore_cabal', 'assets/enemies/factions/briar_mite__spore_cabal.png', 'assets/enemies/factions/briar_mite__spore_cabal.json')
      loader.atlas('hex_channeler__spore_cabal', 'assets/enemies/factions/hex_channeler__spore_cabal.png', 'assets/enemies/factions/hex_channeler__spore_cabal.json')
      loader.atlas('goblin_shieldbearer__iron_legion', 'assets/enemies/factions/goblin_shieldbearer__iron_legion.png', 'assets/enemies/factions/goblin_shieldbearer__iron_legion.json')
      loader.atlas('iron_warden__iron_legion', 'assets/enemies/factions/iron_warden__iron_legion.png', 'assets/enemies/factions/iron_warden__iron_legion.json')
      loader.atlas('aegis_warden__iron_legion', 'assets/enemies/factions/aegis_warden__iron_legion.png', 'assets/enemies/factions/aegis_warden__iron_legion.json')

      // Backgrounds — layered meadow (still 01) + tavern/dice hubs
      loader.image('field', 'assets/bg/field.png')
      loader.image('field_twilight', 'assets/bg/field_twilight.png')
      loader.image('field_swamp', 'assets/bg/field_swamp.png')
      loader.image('field_night', 'assets/bg/field_night.png')
      loader.image('field_storm', 'assets/bg/field_storm.png')
      loader.image('field_ash', 'assets/bg/field_ash.png')
      loader.image('cloud', 'assets/bg/cloud.png')
      loader.image('sun', 'assets/bg/sun.png')
      loader.image('menu_sky', 'assets/bg/menu_sky.png')
      loader.image('menu_mountains', 'assets/bg/menu_mountains.png')
      loader.image('menu_hills', 'assets/bg/menu_hills.png')
      loader.image('menu_meadow', 'assets/bg/menu_meadow.png')
      loader.image('menu_path', 'assets/bg/menu_path.png')
      loader.image('briar', 'assets/ui/briar.png')
      // logo_still is preferred; keep `logo` key as alias for identical fallback art
      loader.image('logo_still', 'assets/ui/logo_still.png')
      loader.image('felt_mat_still', 'assets/ui/felt_mat_still.png')
      loader.image('tavern_hub', 'assets/bg/tavern_hub.png')
      loader.image('tavern_interior', 'assets/bg/tavern_interior.png')
      loader.image('dice_table', 'assets/bg/dice_table.png')
      loader.image('dice_interior', 'assets/bg/dice_interior.png')

      // Finished bitmap fonts (damage floaters + kit typography)
      loader.bitmapFont('font_normal', 'assets/ui/font.png', 'assets/ui/font_normal.xml')
      loader.bitmapFont('font_crit', 'assets/ui/font.png', 'assets/ui/font_crit.xml')
      loader.bitmapFont('font_ui', 'assets/ui/font_ui.png', 'assets/ui/font_ui.xml')
      loader.bitmapFont('font_ui_bold', 'assets/ui/font_ui.png', 'assets/ui/font_ui_bold.xml')
      loader.bitmapFont('font_ui_title', 'assets/ui/font_ui.png', 'assets/ui/font_ui_title.xml')
    })

    // Build AtlasDef metadata and animations from loaded JSON Hash atlases
    const registerEnemyAtlas = (key: string, imageRel: string) => {
      const tex = this.textures.get(key)
      const frameNames = tex.getFrameNames().filter((n) => n !== '__BASE')
      const firstFrame = frameNames[0] ? tex.get(frameNames[0]) : null
      const fw = firstFrame?.width ?? 32
      const fh = firstFrame?.height ?? 32

      const animDefs: Record<string, { start: number; length: number; repeat: number }> = {}
      for (const animName of ['idle', 'walk', 'hit', 'death', 'special', 'attack'] as const) {
        const prefix = `${key}_${animName}_`
        const matching = frameNames
          .filter((n) => n.startsWith(prefix))
          .sort((a, b) => Number(a.slice(prefix.length)) - Number(b.slice(prefix.length)))
        if (matching.length > 0) {
          this.anims.create({
            key: `${key}:${animName}`,
            frames: matching.map((frame) => ({ key, frame })),
            frameRate: animName === 'hit' ? 16 : animName === 'attack' ? 10 : 8,
            repeat: animName === 'idle' || animName === 'walk' || animName === 'attack' ? -1 : 0,
          })
          animDefs[animName] = { start: 0, length: matching.length, repeat: animName === 'idle' || animName === 'walk' ? -1 : 0 }
        }
      }

      defs.set(key, {
        key,
        image: imageRel,
        frameWidth: fw,
        frameHeight: fh,
        pivot: { x: 0.5, y: 1 },
        fps: 8,
        animations: animDefs,
      })
    }
    for (const key of enemyKeys) {
      registerEnemyAtlas(key, `enemies/${key}.png`)
    }
    for (const key of FACTION_TRIM_ATLAS_KEYS) {
      registerEnemyAtlas(key, `enemies/factions/${key}.png`)
    }
    this.registry.set('atlases', defs)

    // Register Tavern candle flicker, Tavern NPC idles (#10), and Legacy Sanctum VFX orb (#19)
    if (this.textures.exists('tavern_candles') && !this.anims.exists('tavern_candles:flicker')) {
      this.anims.create({
        key: 'tavern_candles:flicker',
        frames: [0, 1, 2, 3].map((i) => ({ key: 'tavern_candles', frame: `candle_${i}` })),
        frameRate: 6,
        repeat: -1,
      })
    }
    if (this.textures.exists('tavern_npcs_anim')) {
      for (const npc of ['tavern_bartender', 'tavern_patron_rich', 'tavern_spy']) {
        const key = `${npc}:idle`
        if (!this.anims.exists(key)) {
          this.anims.create({
            key,
            frames: [0, 1, 2, 3].map((i) => ({ key: 'tavern_npcs_anim', frame: `${npc}_idle_${i}` })),
            frameRate: 4,
            repeat: -1,
          })
        }
      }
    }
    if (this.textures.exists('legacy_vfx') && !this.anims.exists('legacy_vfx:pulse')) {
      this.anims.create({
        key: 'legacy_vfx:pulse',
        frames: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ key: 'legacy_vfx', frame: `orb_${i}` })),
        frameRate: 8,
        repeat: -1,
      })
    }

    const graphics = this.make.graphics({ x: 0, y: 0 }, false)
    graphics.fillStyle(0xffffff)
    graphics.fillRect(0, 0, 2, 2)
    graphics.generateTexture('pixel', 2, 2)
    graphics.destroy()

    const qa = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('qa')
    if (import.meta.env.DEV || qa) this.scene.launch('dev')
    this.scene.start('meta', { screen: 'main' })
  }

  private loadQueue(add: (loader: Phaser.Loader.LoaderPlugin) => void): Promise<void> {
    return new Promise((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve())
      add(this.load)
      this.load.start()
    })
  }
}
