import type Phaser from 'phaser'

const GLINT_KEY = 'relic_frames:legendary_glint'

/** Ensure the legendary frame glint strip is registered (8–10 fps loop). */
export function ensureLegendaryGlint(scene: Phaser.Scene): string {
  if (!scene.anims.exists(GLINT_KEY) && scene.textures.exists('relic_frames')) {
    const frames = [0, 1, 2, 3]
      .map((i) => `frame_legendary_glint_${i}`)
      .filter((frame) => scene.textures.get('relic_frames').has(frame))
    if (frames.length > 0) {
      scene.anims.create({
        key: GLINT_KEY,
        frames: frames.map((frame) => ({ key: 'relic_frames', frame })),
        frameRate: 9,
        repeat: -1,
      })
    }
  }
  return GLINT_KEY
}

/** Static frame for common/rare/epic, animated glint sprite for legendary. */
export function addRelicFrame(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  x: number,
  y: number,
  tier: string,
  scale = 1,
): Phaser.GameObjects.Image | Phaser.GameObjects.Sprite {
  if (tier === 'legendary') {
    const key = ensureLegendaryGlint(scene)
    const sprite = scene.add.sprite(x, y, 'relic_frames', 'frame_legendary').setOrigin(0.5, 0.5).setScale(scale)
    if (scene.anims.exists(key)) sprite.play(key)
    parent.add(sprite)
    return sprite
  }
  const img = scene.add.image(x, y, 'relic_frames', `frame_${tier}`).setOrigin(0.5, 0.5).setScale(scale)
  parent.add(img)
  return img
}
