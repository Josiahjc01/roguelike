import Phaser from 'phaser'
import { bindAudio } from '../audio/sfx'
import { bindModules } from '../../modules/bind'
import { createSaveBackend } from '../save/storage'
import { SaveGame } from '../save/save'
import { session } from '../session'
import type { AtlasDef, Manifest } from './assets'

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
    bindAudio(session.bus, () => session.save?.data.sfx ?? 0.8)
    bindModules(session.bus)
    const manifest = await this.loadJson<Manifest>('manifest', 'assets/manifest.json')
    const defs = new Map<string, AtlasDef>()
    for (const key of manifest.characters) {
      defs.set(key, await this.loadJson<AtlasDef>(`${key}:def`, `assets/sprites/${key}.json`))
    }
    await this.loadQueue((loader) => {
      for (const [key, def] of defs) {
        loader.spritesheet(key, `assets/sprites/${def.image}`, {
          frameWidth: def.frameWidth,
          frameHeight: def.frameHeight,
        })
      }
      for (const image of manifest.images) loader.image(image.key, `assets/${image.path}`)
      loader.bitmapFont(manifest.font.key, `assets/${manifest.font.image}`, `assets/${manifest.font.xml}`)
    })
    this.registry.set('atlases', defs)
    for (const def of defs.values()) {
      for (const [name, anim] of Object.entries(def.animations)) {
        this.anims.create({
          key: `${def.key}:${name}`,
          frames: this.anims.generateFrameNumbers(def.key, {
            start: anim.start,
            end: anim.start + anim.length - 1,
          }),
          frameRate: def.fps,
          repeat: anim.repeat,
        })
      }
    }
    const graphics = this.make.graphics({ x: 0, y: 0 }, false)
    graphics.fillStyle(0xffffff)
    graphics.fillRect(0, 0, 2, 2)
    graphics.generateTexture('pixel', 2, 2)
    graphics.destroy()
    this.scene.launch('dev')
    this.scene.start('meta')
  }

  private loadJson<T>(key: string, url: string): Promise<T> {
    this.cache.json.remove(key)
    return this.loadQueue((loader) => loader.json(key, url)).then(() => this.cache.json.get(key) as T)
  }

  private loadQueue(add: (loader: Phaser.Loader.LoaderPlugin) => void): Promise<void> {
    return new Promise((resolve) => {
      this.load.once(Phaser.Loader.Events.COMPLETE, () => resolve())
      add(this.load)
      this.load.start()
    })
  }
}
