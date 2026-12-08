import type Phaser from 'phaser'

export type AtlasAnim = { start: number; length: number; repeat: number }

export type AtlasDef = {
  key: string
  image: string
  frameWidth: number
  frameHeight: number
  pivot: { x: number; y: number }
  fps: number
  animations: Record<string, AtlasAnim>
}

export function atlases(scene: Phaser.Scene): Map<string, AtlasDef> {
  return scene.registry.get('atlases') as Map<string, AtlasDef>
}
