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

export type Manifest = {
  characters: string[]
  images: { key: string; path: string }[]
  font: { key: string; image: string; xml: string }
}

export function atlases(scene: Phaser.Scene): Map<string, AtlasDef> {
  return scene.registry.get('atlases') as Map<string, AtlasDef>
}
