import Phaser from 'phaser'
import type { AtlasDef } from './assets'
import juice from '../data/juice.json'
import { screenshakeIntensity } from '../../modules/settings'
import { session } from '../session'
import type { RunSim } from '../sim/sim'
import { inkText } from './ui'

type View = {
  sprite: Phaser.GameObjects.Sprite
  art: AtlasDef
  flash: number
  squash: number
  dying: boolean
}

type Floater = { text: Phaser.GameObjects.BitmapText; life: number; vy: number }
type Bit = { image: Phaser.GameObjects.Image; life: number; vx: number; vy: number }

export type Juice = {
  update(ms: number): void
  destroy(): void
}

export function attachJuice(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Container,
  views: Map<number, View>,
  sim: () => RunSim | null,
  castle: () => Phaser.GameObjects.Sprite,
): Juice {
  const floaters: Floater[] = []
  const bits: Bit[] = []
  let shakeT = 0
  let shakeAmp = 0
  const off: Array<() => void> = []

  const burst = (x: number, y: number, count: number, tint: number) => {
    for (let i = 0; i < count; i++) {
      const image = scene.add.image(x, y, 'pixel').setTint(tint).setDepth(420)
      world.add(image)
      const angle = Math.random() * Math.PI * 2
      const speed = juice.particles.speed * (0.4 + Math.random())
      bits.push({
        image,
        life: juice.particles.lifeMs,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 10,
      })
    }
  }

  const number = (x: number, y: number, text: string, scale: number, color: string) => {
    const label = inkText(scene, x + Math.round(Math.random() * 8 - 4), y, text, 8 * scale, Number.parseInt(color.slice(1), 16))
    label.setDepth(500)
    world.add(label)
    floaters.push({ text: label, life: juice.damageNumber.durationMs, vy: -juice.damageNumber.floatPx / (juice.damageNumber.durationMs / 1000) })
  }

  const nudge = (px: number) => {
    const slider = screenshakeIntensity()
    const amp = px * slider
    if (amp <= 0) return
    shakeAmp = Math.max(shakeAmp, amp)
    shakeT = juice.shake.durationMs
  }

  const punch = (uid: number) => {
    const view = views.get(uid)
    if (!view || view.dying) return
    view.flash = juice.flash.durationMs
    view.squash = juice.squash.durationMs
    view.sprite.setFrame(view.art.animations.flash?.start ?? 0)
  }

  off.push(
    session.bus.on('onHit', (event) => {
      punch(event.uid)
      if (!event.crit) {
        number(event.x, event.y - 20, event.damage.format(), event.source === 'lightning' ? juice.damageNumber.lightningScale : juice.damageNumber.normalScale, event.source === 'lightning' ? juice.damageNumber.lightningColor : juice.damageNumber.normalColor)
        burst(event.x, event.y - 12, event.source === 'lightning' ? juice.particles.lightning : juice.particles.hit, 0xfff6dc)
      }
      if (event.source === 'tap') sim()?.requestHitstop(juice.hitstop.hitMs)
    }),
  )
  off.push(
    session.bus.on('onCrit', (event) => {
      number(event.x, event.y - 24, `${event.damage.format()}!`, juice.damageNumber.critScale, juice.damageNumber.critColor)
      burst(event.x, event.y - 12, juice.particles.crit, 0xffd35a)
      sim()?.requestHitstop(juice.hitstop.critMs)
    }),
  )
  off.push(
    session.bus.on('onKill', (event) => {
      const view = views.get(event.uid)
      if (view) {
        view.dying = true
        views.delete(event.uid)
        view.sprite.play(`${view.art.key}:death`)
        view.sprite.once(`animationcomplete-${view.art.key}:death`, () => view.sprite.destroy())
      }
      burst(event.x, event.y - 10, event.isBoss ? juice.particles.bossDeath : juice.particles.kill, event.isBoss ? 0xffc857 : 0xfff6dc)
      if (event.isBoss) {
        nudge(juice.shake.bossDeathPx)
        sim()?.requestHitstop(juice.hitstop.bossDeathMs)
      }
    }),
  )
  off.push(
    session.bus.on('onCastleDamaged', (event) => {
      nudge(juice.shake.castleDamagePx)
      void castle
      number(event.x, event.y - 30, event.damage.format(), 1, juice.damageNumber.castleColor)
      burst(event.x, event.y - 20, juice.particles.castle, 0xff6d6d)
      sim()?.requestHitstop(juice.hitstop.castleMs)
    }),
  )
  off.push(
    session.bus.on('onPurchase', (event) => {
      if (event.x || event.y) burst(event.x, event.y, juice.particles.purchase, 0xffc857)
    }),
  )

  return {
    update(ms) {
      if (shakeT > 0) {
        shakeT -= ms
        const mag = shakeAmp * Math.max(0, shakeT / juice.shake.durationMs)
        world.x = Math.round(Math.sin(shakeT * 0.08) * mag)
        world.y = Math.round(Math.cos(shakeT * 0.11) * mag)
        if (shakeT <= 0) {
          world.x = 0
          world.y = 0
          shakeAmp = 0
        }
      }
      for (const floater of floaters) {
        floater.life -= ms
        floater.text.y += (floater.vy * ms) / 1000
        floater.text.setAlpha(Math.max(0, floater.life / juice.damageNumber.durationMs))
      }
      for (let i = floaters.length - 1; i >= 0; i--) {
        if (floaters[i].life <= 0) {
          floaters[i].text.destroy()
          floaters.splice(i, 1)
        }
      }
      for (const bit of bits) {
        bit.life -= ms
        bit.image.x += (bit.vx * ms) / 1000
        bit.image.y += (bit.vy * ms) / 1000
        bit.image.setAlpha(Math.max(0, bit.life / juice.particles.lifeMs))
      }
      for (let i = bits.length - 1; i >= 0; i--) {
        if (bits[i].life <= 0) {
          bits[i].image.destroy()
          bits.splice(i, 1)
        }
      }
    },
    destroy() {
      for (const unsub of off) unsub()
      for (const floater of floaters) floater.text.destroy()
      for (const bit of bits) bit.image.destroy()
    },
  }
}
