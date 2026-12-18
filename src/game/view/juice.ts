import {
  FONT_DAMAGE_SIZE,
  FONT_UI_SIZE,
  FONT_UI_TITLE_BANNER,
  FONT_UI_TITLE_SIZE,
  sanitizeBitmapUiText,
  type HighResText,
} from './kit3'
import { nine } from './kit3'
import Phaser from 'phaser'
import { screenshakeIntensity, readSettings } from '../../modules/settings'
import { CASTLE_X, GROUND_Y } from '../data/layout'
import juice from '../data/juice.json'
import { session } from '../session'
import { mulberry32 } from '../sim/rng'
import type { RunSim } from '../sim/sim'
import type { AtlasDef } from './assets'
import { inkText } from './ui'

type View = {
  sprite: Phaser.GameObjects.Sprite
  art: AtlasDef
  flash: number
  squash: number
  dying: boolean
}

type Floater = {
  text: Phaser.GameObjects.GameObject & { y: number; setScale: (s: number) => unknown; setAlpha: (a: number) => unknown; destroy: () => void }
  life: number
  age: number
  vy: number
  targetScale: number
}

type Bit = {
  image: Phaser.GameObjects.Image
  life: number
  vx: number
  vy: number
  targetX?: number
  targetY?: number
  onArrive?: () => void
}

export type Juice = {
  update(ms: number): void
  destroy(): void
  toast(title: string): void
  nudge(px: number, durationMs?: number): void
  burst(x: number, y: number, count: number, tint: number): void
}

export function attachJuice(
  scene: Phaser.Scene,
  world: Phaser.GameObjects.Container,
  views: Map<number, View>,
  sim: () => RunSim | null,
  castle: () => Phaser.GameObjects.Sprite,
  goldCounter?: () => Phaser.GameObjects.Text | HighResText | null,
): Juice {
  const floaters: Floater[] = []
  const bits: Bit[] = []
  let shakeT = 0
  let shakeDuration = juice.shake.durationMs
  let shakeAmp = 0
  const off: Array<() => void> = []
  const rng = mulberry32(sim()?.seed ?? 4242)
  /** Persistent Phantom Hand companion (Legacy might capstone / auto-tap). */
  let phantomHand: Phaser.GameObjects.Image | Phaser.GameObjects.Arc | null = null
  let phantomBob = 0
  let phantomStrikeMs = 0

  const spawnSlash = (x: number, y: number, crit: boolean) => {
    if (readSettings().reducedMotion) return
    const ring = scene.add.circle(x, y, crit ? 10 : 6, crit ? 0xffd35a : 0xfff6dc, 0).setStrokeStyle(crit ? 2 : 1, crit ? 0xffd35a : 0xfff6dc, 0.9).setDepth(460)
    world.add(ring)
    scene.tweens.add({
      targets: ring,
      scale: crit ? 2.4 : 1.9,
      alpha: 0,
      duration: crit ? 220 : 150,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    })
    const slash = scene.add.rectangle(x, y, crit ? 26 : 18, crit ? 3 : 2, crit ? 0xffd35a : 0xfff6dc, 0.95).setAngle(crit ? -35 : -25 + rng() * 50).setDepth(465)
    world.add(slash)
    scene.tweens.add({
      targets: slash,
      scaleX: 1.4,
      scaleY: 0.2,
      alpha: 0,
      duration: crit ? 180 : 120,
      ease: 'Quad.easeOut',
      onComplete: () => slash.destroy(),
    })
    if (crit) {
      const cross = scene.add.rectangle(x, y, 26, 3, 0xfff6dc, 0.9).setAngle(55).setDepth(466)
      world.add(cross)
      scene.tweens.add({
        targets: cross,
        scaleX: 1.5,
        scaleY: 0.2,
        alpha: 0,
        duration: 180,
        ease: 'Quad.easeOut',
        onComplete: () => cross.destroy(),
      })
    }
  }

  const showWaveBanner = (wave: number) => {
    const isBoss = wave > 0 && wave % 10 === 0
    const text = isBoss ? `BOSS WAVE ${wave}!` : `WAVE ${wave}`
    // Integer multiples only — fractional BitmapText sizes erase glyph pixels.
    const bannerSize = isBoss ? FONT_UI_TITLE_BANNER : FONT_UI_TITLE_SIZE
    const label = scene.textures.exists('font_ui_title')
      ? scene.add
          .bitmapText(320, 62, 'font_ui_title', text, bannerSize)
          .setOrigin(0.5, 0.5)
          .setTint(isBoss ? 0xff6d5a : 0xf2bc42)
          .setDepth(920)
          .setAlpha(0)
          .setScale(1)
      : scene.add
          .text(320, 62, text, {
            fontFamily: '"Silkscreen", "Courier New", monospace',
            fontSize: `${bannerSize}px`,
            fontStyle: 'bold',
            color: isBoss ? '#ff6d5a' : '#f2bc42',
            stroke: '#2a1a14',
            strokeThickness: 3,
            resolution: 1,
          })
          .setOrigin(0.5, 0.5)
          .setDepth(920)
          .setAlpha(0)
          .setScale(1)
    scene.tweens.add({
      targets: label,
      alpha: 1,
      y: 58,
      duration: 180,
      ease: 'Back.easeOut',
      onComplete: () => {
        scene.time.delayedCall(isBoss ? 1400 : 950, () => {
          scene.tweens.add({
            targets: label,
            y: 48,
            alpha: 0,
            duration: 240,
            onComplete: () => label.destroy(),
          })
        })
      },
    })
  }

  const burst = (x: number, y: number, count: number, tint: number) => {
    const actualCount = readSettings().reducedMotion ? Math.min(2, count) : count
    for (let i = 0; i < actualCount; i++) {
      const image = scene.add.image(x, y, 'pixel').setTint(tint).setDepth(420)
      world.add(image)
      const angle = rng() * Math.PI * 2
      const speed = juice.particles.speed * (0.4 + rng())
      bits.push({
        image,
        life: juice.particles.lifeMs,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 10,
      })
    }
  }

  const spawnCoinArc = (x: number, y: number) => {
    const counter = goldCounter?.()
    if (!counter) return
    const coin = scene.add.image(x, y, 'pixel').setTint(0xffd35a).setScale(2).setDepth(480)
    world.add(coin)
    bits.push({
      image: coin,
      life: 280,
      vx: (counter.x - x) / 0.28,
      vy: (counter.y - y) / 0.28 - 40,
      targetX: counter.x + 12,
      targetY: counter.y + 4,
      onArrive: () => {
        scene.tweens.add({
          targets: counter,
          scaleX: 1.15,
          scaleY: 1.15,
          duration: 60,
          yoyo: true,
        })
      },
    })
  }

  const number = (x: number, y: number, text: string, scale: number, color: string, crit = false) => {
    if (!readSettings().damageNumbers) return
    const tint = Number.parseInt(color.slice(1), 16)
    const px = x + Math.round(rng() * 8 - 4)
    // font_normal/crit are digit-focused; font_ui_bold covers mixed glyphs for banners/toasts.
    const preferCrit = crit && scene.cache.bitmapFont.exists('font_crit')
    const fontKey = preferCrit
      ? 'font_crit'
      : scene.cache.bitmapFont.exists('font_ui_bold')
        ? 'font_ui_bold'
        : scene.cache.bitmapFont.exists('font_normal')
          ? 'font_normal'
          : null
    const safe = preferCrit
      ? text.replace(/[^0-9KMBx+.\-% ]/g, '')
      : sanitizeBitmapUiText(text)
    const floaterSize = preferCrit ? FONT_DAMAGE_SIZE * (crit ? 2 : 1) : FONT_UI_SIZE
    const label = fontKey
      ? scene.add.bitmapText(px, y, fontKey, safe || text, floaterSize).setTint(tint).setOrigin(0.5, 1)
      : inkText(scene, px, y, text, floaterSize, tint)
    label.setDepth(500).setScale(scale * 0.4)
    world.add(label)
    floaters.push({
      text: label,
      life: juice.damageNumber.durationMs,
      age: 0,
      vy: -juice.damageNumber.floatPx / (juice.damageNumber.durationMs / 1000),
      targetScale: scale,
    })
  }

  const ensurePhantomHand = () => {
    if (phantomHand?.scene) return phantomHand
    const hasLegacy =
      scene.textures.exists('legacy_icons') && scene.textures.get('legacy_icons').has('leg_mgt_4')
    phantomHand = hasLegacy
      ? scene.add.image(CASTLE_X + 40, GROUND_Y - 40, 'legacy_icons', 'leg_mgt_4').setDepth(472).setAlpha(0.55).setScale(1.1)
      : scene.textures.exists('icons')
        ? scene.add.image(CASTLE_X + 40, GROUND_Y - 40, 'icons', 'icon_autotap').setDepth(472).setAlpha(0.55).setScale(1.05)
        : scene.add.circle(CASTLE_X + 40, GROUND_Y - 40, 6, 0xc8e8ff, 0.55).setDepth(472)
    if ('setTint' in phantomHand) (phantomHand as Phaser.GameObjects.Image).setTint(0xb8d8ff)
    world.add(phantomHand)
    return phantomHand
  }

  const destroyPhantomHand = () => {
    phantomHand?.destroy()
    phantomHand = null
  }

  /** Strike the ethereal hand at the hit; fall back to a brief ping if Reduced Motion. */
  const squirePing = (x: number, y: number) => {
    if (readSettings().reducedMotion) return
    const hand = ensurePhantomHand()
    phantomStrikeMs = 180
    scene.tweens.killTweensOf(hand)
    scene.tweens.add({
      targets: hand,
      x,
      y: y - 14,
      alpha: 0.95,
      scale: 1.35,
      duration: 90,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (hand.scene) hand.setAlpha(0.55).setScale(1.1)
      },
    })
    // Soft afterimage so each auto-tap still pops.
    const ghost = scene.textures.exists('icons')
      ? scene.add.image(x, y - 10, 'icons', 'icon_autotap').setDepth(471).setAlpha(0.5).setScale(0.7)
      : scene.add.circle(x, y - 10, 3, 0xfff6dc, 0.5).setDepth(471)
    world.add(ghost)
    scene.tweens.add({
      targets: ghost,
      y: y - 22,
      alpha: 0,
      scale: 1.2,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => ghost.destroy(),
    })
  }

  const nudge = (px: number, durationMs = juice.shake.durationMs) => {
    const slider = screenshakeIntensity()
    const amp = px * slider
    if (amp <= juice.shake.cutoff) return
    shakeAmp = Math.max(shakeAmp, amp)
    shakeDuration = durationMs
    shakeT = durationMs
  }

  const punch = (uid: number, crit: boolean) => {
    const view = views.get(uid)
    if (!view || view.dying) return
    view.flash = juice.flash.durationMs * (crit ? 1.5 : 1)
    view.squash = juice.squash.durationMs
    if (scene.anims.exists(`${view.art.key}:hit`)) {
      view.sprite.play(`${view.art.key}:hit`)
    }
    // Knockback tween omitted: GameScene.syncActors owns hit recoil via actor.recoil.
  }

  const toastQueue: string[] = []
  let toastActive = false
  const showNextToast = () => {
    if (toastActive || toastQueue.length === 0) return
    toastActive = true
    const msg = toastQueue.shift()!
    const toastMsg = sanitizeBitmapUiText(msg)
    const label = scene.cache.bitmapFont.exists('font_ui_bold')
      ? scene.add.bitmapText(0, 0, 'font_ui_bold', toastMsg, FONT_UI_SIZE).setTint(0x4a2e22)
      : scene.add.text(0, 0, toastMsg, {
          fontFamily: '"Silkscreen", "Courier New", monospace',
          fontSize: `${FONT_UI_SIZE}px`,
          fontStyle: 'bold',
          color: '#4a2e22',
          resolution: 1,
        })
    const w = Math.max(160, Math.round(label.width) + 40)
    label.setOrigin(0.5, 0.5).setPosition(0, 0)
    const panel = scene.add.image(0, 0, nine(scene, 'modal', w, 26))
    const star = scene.add.image(-w / 2 + 12, 0, 'icons', 'icon_crown')
    const box = scene.add.container(320, 384, [panel, star, label]).setDepth(960)
    const txt = box
    burst(320, 345, juice.particles.toast, 0xffd35a)
    scene.tweens.add({
      targets: box,
      y: 345,
      duration: juice.toast.inMs,
      ease: 'Back.easeOut',
      onComplete: () => {
        scene.time.delayedCall(juice.toast.holdMs, () => {
          scene.tweens.add({
            targets: box,
            y: 384,
            duration: 140,
            onComplete: () => {
              box.destroy()
              void txt
              toastActive = false
              showNextToast()
            },
          })
        })
      },
    })
  }

  const toast = (title: string) => {
    toastQueue.push(title)
    showNextToast()
  }

  off.push(
    session.bus.on('onWaveStart', (event) => {
      showWaveBanner(event.wave)
    }),
  )
  off.push(
    session.bus.on('onMiss', (event) => {
      burst(event.x, event.y, 3, 0xd8cca2)
    }),
  )
  off.push(
    session.bus.on('onHit', (event) => {
      punch(event.uid, event.crit)
      if (!event.crit) {
        const isAuto = event.source === 'autoTap'
        const scale =
          event.source === 'lightning'
            ? juice.damageNumber.lightningScale
            : isAuto
              ? 0.85
              : juice.damageNumber.normalScale
        const color =
          event.source === 'lightning' ? juice.damageNumber.lightningColor : juice.damageNumber.normalColor
        number(event.x, event.y - 20, event.damage.format(), scale, color, false)
        if (isAuto) squirePing(event.x, event.y)
        if (!isAuto) {
          burst(
            event.x,
            event.y - 12,
            event.source === 'lightning' ? juice.particles.lightning : juice.particles.hit,
            0xfff6dc,
          )
        }
      }
      if (event.source === 'tap' && !event.crit) {
        spawnSlash(event.x, event.y - 16, false)
        nudge(juice.shake.hitPx, 80)
        sim()?.requestHitstop(juice.hitstop.hitMs)
      }
    }),
  )
  off.push(
    session.bus.on('onCrit', (event) => {
      number(event.x, event.y - 24, `${event.damage.format()}!`, juice.damageNumber.critScale, juice.damageNumber.critColor, true)
      spawnSlash(event.x, event.y - 16, true)
      burst(event.x, event.y - 12, juice.particles.crit, 0xffd35a)
      nudge(juice.shake.critPx ?? 2.5, 90)
      sim()?.requestHitstop(juice.hitstop.critMs)
    }),
  )
  off.push(
    session.bus.on('onKill', (event) => {
      const view = views.get(event.uid)
      if (view) {
        view.dying = true
        views.delete(event.uid)
        if (scene.anims.exists(`${view.art.key}:death`)) {
          view.sprite.play(`${view.art.key}:death`)
          view.sprite.once(`animationcomplete-${view.art.key}:death`, () => view.sprite.destroy())
        } else {
          view.sprite.destroy()
        }
      }
      burst(
        event.x,
        event.y - 10,
        event.isBoss ? juice.particles.bossDeath : juice.particles.kill,
        event.isBoss ? 0xffc857 : 0xfff6dc,
      )
      spawnCoinArc(event.x, event.y - 10)
      if (event.isBoss) {
        nudge(juice.shake.bossDeathPx, juice.shake.bossDeathMs)
        sim()?.requestHitstop(juice.hitstop.bossDeathMs)
      } else {
        const killMs = (juice.hitstop as { killMs?: number }).killMs ?? 0
        if (killMs > 0) sim()?.requestHitstop(killMs)
      }
    }),
  )
  off.push(
    session.bus.on('onWarHorn', () => {
      nudge(juice.shake.warHornPx ?? 3, juice.shake.warHornMs ?? 220)
      sim()?.requestHitstop((juice.hitstop as { warHornMs?: number }).warHornMs ?? 35)
      burst(CASTLE_X + 24, GROUND_Y - 54, 10, 0xffd35a)
    }),
  )
  off.push(
    session.bus.on('onRevive', (event) => {
      toast('Second Wind!')
      burst(event.x, event.y - 20, 14, 0xffd35a)
      nudge(juice.shake.revivePx ?? 3, juice.shake.reviveMs ?? 200)
      sim()?.requestHitstop((juice.hitstop as { reviveMs?: number }).reviveMs ?? 50)
      const cSprite = castle()
      if (cSprite?.scene) {
        cSprite.setTintFill(0xffd35a)
        scene.time.delayedCall(220, () => cSprite.scene && cSprite.clearTint())
      }
    }),
  )
  off.push(
    session.bus.on('onCastleDamaged', (event) => {
      nudge(juice.shake.castleDamagePx, juice.shake.castleHitMs)
      const cSprite = castle()
      if (cSprite?.scene) {
        cSprite.setTintFill(0xff5555)
        scene.time.delayedCall(90, () => cSprite.scene && cSprite.clearTint())
      }
      if (!readSettings().reducedMotion) {
        const vig = scene.add.rectangle(320, 180, 640, 360, 0xcc3a2e, 0.16).setDepth(910)
        scene.tweens.add({ targets: vig, alpha: 0, duration: 180, onComplete: () => vig.destroy() })
      }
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
  // Feat unlock toast lives on GameScene's bottom HUD chip (avoids duplicate slide-up toast).
  off.push(
    session.bus.on('onTavernLoan', (event) => {
      if (event.gold.gt(0)) {
        burst(320, 140, 12, 0xffd35a)
        number(320, 120, `+${event.gold.format()}`, 1.25, '#eab544')
        nudge(juice.shake.tavernWinBigPx, juice.shake.tavernWinBigMs)
      }
    }),
  )
  off.push(
    session.bus.on('onTavernSpy', (event) => {
      burst(320, 140, 10, event.succeeded ? 0x6bff8f : 0xff5a5a)
    }),
  )
  off.push(
    session.bus.on('onDiceResult', (event) => {
      if (event.net.gt(0)) {
        burst(320, 150, readSettings().reducedMotion ? 4 : 10, 0xffd35a)
        number(320, 130, `+${event.net.format()}`, 1.25, '#eab544')
        if (!readSettings().reducedMotion) nudge(juice.shake.tavernWinBigPx, juice.shake.tavernWinBigMs)
      } else if (event.net.lt(0)) {
        number(320, 130, event.net.format(), 1, '#ff6d6d')
      }
    }),
  )

  return {
    toast,
    nudge,
    burst,
    update(ms) {
      // Phantom Hand companion: float near the front enemy while auto-tap is live.
      const run = sim()
      const autoOn = (run?.stats.autoTapRate ?? 0) > 0 && run?.phase === 'combat'
      if (autoOn && run && !readSettings().reducedMotion) {
        const hand = ensurePhantomHand()
        phantomBob += ms / 1000
        if (phantomStrikeMs > 0) phantomStrikeMs -= ms
        let frontX = CASTLE_X + 80
        let frontY = GROUND_Y - 20
        let bestX = 1e9
        for (const e of run.enemies) {
          if (e.state === 'dead') continue
          if (e.x < bestX) {
            bestX = e.x
            frontX = e.x - 18
            frontY = e.y - 28
          }
        }
        if (phantomStrikeMs <= 0) {
          hand.x += (frontX - hand.x) * Math.min(1, ms / 180)
          hand.y += (frontY + Math.sin(phantomBob * 3.2) * 4 - hand.y) * Math.min(1, ms / 180)
          hand.setAlpha(0.5 + Math.sin(phantomBob * 2.4) * 0.12)
        }
      } else if (phantomHand) {
        destroyPhantomHand()
      }
      if (shakeT > 0) {
        shakeT -= ms
        const mag = shakeAmp * Math.max(0, shakeT / Math.max(1, shakeDuration))
        world.x = Math.round(Math.sin(shakeT * 0.08) * mag)
        world.y = Math.round(Math.cos(shakeT * 0.11) * mag)
        if (shakeT <= 0) {
          world.x = 0
          world.y = 0
          shakeAmp = 0
        }
      }
      for (const floater of floaters) {
        floater.age += ms
        floater.life -= ms
        const popT = Math.min(1, floater.age / juice.damageNumber.popMs)
        // Ease-out-back pop
        const c1 = 1.70158
        const c3 = c1 + 1
        const eased = 1 + c3 * Math.pow(popT - 1, 3) + c1 * Math.pow(popT - 1, 2)
        floater.text.setScale(floater.targetScale * Math.max(0.4, eased))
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
        if (bit.targetX !== undefined && bit.life <= 0) {
          bit.onArrive?.()
        } else if (bit.targetX === undefined) {
          bit.image.setAlpha(Math.max(0, bit.life / juice.particles.lifeMs))
        }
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
      destroyPhantomHand()
    },
  }
}
