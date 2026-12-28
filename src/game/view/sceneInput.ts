import type Phaser from 'phaser'
import { session } from '../session'

/** Route canvas pointer/wheel to the active Meta/Game scene. DevScene no longer owns this path. */
export function bindPlayfieldInput(scene: Phaser.Scene): void {
  scene.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
    if (session.devOpen) return
    session.pointer?.(pointer, 'down')
  })
  scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
    if (session.devOpen) return
    session.pointer?.(pointer, 'move')
  })
  scene.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
    if (session.devOpen) return
    session.pointer?.(pointer, 'up')
  })
  scene.input.on('wheel', (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
    if (session.devOpen) return
    if (Number.isFinite(dy)) session.wheel?.(dy)
  })
}
