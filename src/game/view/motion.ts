import type Phaser from 'phaser'
import juice from '../data/juice.json'
import { readSettings } from '../../modules/settings'
import { FONT_UI_SIZE, sanitizeBitmapUiText } from './bitmapUiText'

/** True when Settings → Reduced motion is on (cohesion guide §4). */
export function prefersReducedMotion(): boolean {
  return readSettings().reducedMotion
}

export type TweenSnapConfig = Phaser.Types.Tweens.TweenBuilderConfig & {
  snap?: Record<string, number>
}

/** Phaser tween, or snap to end values when Reduced motion is on. */
export function tweenOrSnap(scene: Phaser.Scene, config: TweenSnapConfig): Phaser.Tweens.Tween | null {
  if (prefersReducedMotion()) {
    const targets = Array.isArray(config.targets) ? config.targets : [config.targets]
    const snap = config.snap ?? pickNumericProps(config)
    for (const target of targets) {
      if (!target) continue
      for (const [key, value] of Object.entries(snap)) {
        ;(target as Record<string, unknown>)[key] = value
      }
    }
    config.onComplete?.(null as unknown as Phaser.Tweens.Tween, targets)
    return null
  }
  return scene.tweens.add(config)
}

function pickNumericProps(config: TweenSnapConfig): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [key, value] of Object.entries(config)) {
    if (key === 'targets' || key === 'snap' || typeof value !== 'number') continue
    if (['duration', 'delay', 'hold', 'repeat', 'yoyo', 'loop', 'offset', 'completeDelay'].includes(key)) continue
    out[key] = value
  }
  return out
}

/** Parchment / modal overlay entrance. Skips flourish when reduced. */
export function enterOverlay(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  opts?: { durationMs?: number; fromY?: number; fromScale?: number },
): void {
  const duration = opts?.durationMs ?? juice.menu.inMs
  const fromY = opts?.fromY ?? 10
  const fromScale = opts?.fromScale ?? 0.94
  root.setAlpha(0)
  root.y = fromY
  root.setScale(fromScale)
  tweenOrSnap(scene, {
    targets: root,
    alpha: 1,
    y: 0,
    scaleX: 1,
    scaleY: 1,
    duration,
    ease: 'Back.easeOut',
    snap: { alpha: 1, y: 0, scaleX: 1, scaleY: 1 },
  })
}

/** Logo critter life: gentle bob + occasional peek squash on the TAPKEEP wordmark. */
export function attachLogoCritter(scene: Phaser.Scene, logo: Phaser.GameObjects.Image): () => void {
  const baseY = logo.y
  if (prefersReducedMotion()) return () => {}
  const bob = scene.tweens.add({
    targets: logo,
    y: baseY - 3,
    duration: 1200,
    ease: 'Sine.easeInOut',
    yoyo: true,
    repeat: -1,
  })
  const peek = scene.time.addEvent({
    delay: 2800,
    loop: true,
    callback: () => {
      if (!logo.scene || prefersReducedMotion()) return
      scene.tweens.add({
        targets: logo,
        scaleX: 1.05,
        scaleY: 0.94,
        duration: 80,
        yoyo: true,
        ease: 'Quad.easeOut',
      })
    },
  })
  return () => {
    bob.stop()
    peek.remove(false)
    if (logo.scene) {
      logo.y = baseY
      logo.setScale(1)
    }
  }
}

/** Candle / hearth flicker via alpha pulse. */
export function attachFlicker(
  scene: Phaser.Scene,
  target: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle,
  opts?: { minAlpha?: number; maxAlpha?: number; periodMs?: number },
): () => void {
  if (prefersReducedMotion()) {
    target.setAlpha(opts?.maxAlpha ?? 1)
    return () => {}
  }
  const minA = opts?.minAlpha ?? 0.55
  const maxA = opts?.maxAlpha ?? 1
  const period = opts?.periodMs ?? 180
  target.setAlpha(maxA)
  const flicker = scene.tweens.add({
    targets: target,
    alpha: minA,
    duration: period,
    ease: 'Sine.easeInOut',
    yoyo: true,
    repeat: -1,
  })
  return () => {
    flicker.stop()
    if (target.scene) target.setAlpha(maxA)
  }
}

/** Dealer lean react on tumble (still 06). Falls back to idle when lean ends. */
export function playDealerReact(scene: Phaser.Scene, dealer: Phaser.GameObjects.Sprite): void {
  if (prefersReducedMotion() || !dealer.scene) return
  ensureDealerKeys(scene)
  const painted = dealer.alpha < 0.2
  if (painted) {
    // Flash lean overlay over Art plate dealer, then fade out.
    dealer.setAlpha(1)
    if (scene.anims.exists('dice_dealer:lean')) dealer.play('dice_dealer:lean')
    scene.tweens.add({
      targets: dealer,
      alpha: 0,
      delay: 420,
      duration: 220,
      ease: 'Quad.easeIn',
      onComplete: () => {
        if (dealer.scene && scene.anims.exists('dice_dealer:idle')) dealer.play('dice_dealer:idle')
      },
    })
    return
  }
  if (scene.anims.exists('dice_dealer:lean')) {
    dealer.setVisible(true)
    dealer.play('dice_dealer:lean')
    dealer.once('animationcomplete', () => {
      if (!dealer.scene) return
      if (scene.anims.exists('dice_dealer:idle')) dealer.play('dice_dealer:idle')
    })
    return
  }
  scene.tweens.add({
    targets: dealer,
    scaleY: 0.94,
    y: dealer.y + 2,
    duration: 120,
    yoyo: true,
    ease: 'Quad.easeOut',
  })
}

function ensureDealerKeys(scene: Phaser.Scene): void {
  if (!scene.textures.exists('dice_dealer')) return
  if (!scene.anims.exists('dice_dealer:idle')) {
    scene.anims.create({
      key: 'dice_dealer:idle',
      frames: [
        { key: 'dice_dealer', frame: 'dice_dealer_idle_0' },
        { key: 'dice_dealer', frame: 'dice_dealer_idle_1' },
      ],
      frameRate: 3,
      repeat: -1,
    })
  }
  if (!scene.anims.exists('dice_dealer:lean')) {
    scene.anims.create({
      key: 'dice_dealer:lean',
      frames: [{ key: 'dice_dealer', frame: 'dice_dealer_lean_0' }],
      frameRate: 1,
      repeat: 0,
    })
  }
}

export function playNpcIdle(sprite: Phaser.GameObjects.Sprite, artKey: string, startFrame = 0): void {
  const key = `${artKey}:idle`
  if (!sprite.scene?.anims.exists(key)) return
  if (sprite.anims.currentAnim?.key === key) return
  sprite.play({ key, startFrame })
}

export type DieTarget = Phaser.GameObjects.Image | Phaser.GameObjects.Container

/** Animation beats for dice SFX sync (toss → felt hit → final rest). */
export type DiceBeat = 'toss' | 'bounce' | 'settle'

/**
 * Soft toss → tumble → felt bounce → settle (Sine/Quad easing, gentle squash).
 * Reduced motion snaps faces. Accepts Art prop Images or pip Containers.
 */
export function tumbleDice(
  scene: Phaser.Scene,
  dice: DieTarget[],
  faces: number[],
  onSettle?: (faces: number[]) => void,
  onBeat?: (beat: DiceBeat, dieIndex: number) => void,
): void {
  const sides = 6
  const settled = faces.map((f) => Math.max(1, Math.min(sides, Math.round(f))))
  const finish = () => {
    dice.forEach((die, i) => {
      if (!die.scene) return
      const baseScale = (die.getData('dieScale') as number | undefined) ?? 1
      const homeX = (die.getData('homeX') as number | undefined) ?? die.x
      die.setAngle(0)
      die.setScale(baseScale)
      die.x = homeX
      const settleY = (die.getData('settleY') as number | undefined) ?? die.y
      die.y = settleY
      syncDieShadow(die, 1)
      const face = settled[i] ?? 1
      die.setData('face', face)
      paintDieFace(die, face)
    })
    onSettle?.(settled)
  }
  if (prefersReducedMotion() || dice.length === 0) {
    finish()
    return
  }
  const tossMs = juice.dice?.tossMs ?? 360
  const fallMs = juice.dice?.fallMs ?? 300
  const bounceMs = juice.dice?.bounceMs ?? 260
  const settleMs = juice.dice?.settleMs ?? 300
  const staggerMs = juice.dice?.staggerMs ?? 55
  const liftPx = juice.dice?.liftPx ?? 40
  const bounceLift = juice.dice?.bounceLiftPx ?? 9
  let pending = dice.length
  dice.forEach((die, i) => {
    const delay = i * staggerMs
    const settleY = (die.getData('settleY') as number | undefined) ?? die.y
    const homeX = (die.getData('homeX') as number | undefined) ?? die.x
    const baseScale = (die.getData('dieScale') as number | undefined) ?? 1
    const peakY = settleY - liftPx - (i % 2 === 0 ? 5 : 0)
    const scatter = (i % 2 === 0 ? -1 : 1) * (4 + (i % 3) * 2)
    const spinTotal = 360 * (1.35 + (i % 2) * 0.35) + (settled[i] ?? 1) * 12
    let lastFaceAt = 0
    const scrambleFace = (force = false) => {
      if (!die.scene) return
      const now = scene.time.now
      if (!force && now - lastFaceAt < 55) return
      lastFaceAt = now
      paintDieFace(die, 1 + Math.floor(Math.random() * sides))
    }
    die.setData('settleY', settleY)
    die.setData('homeX', homeX)
    die.x = homeX
    die.y = settleY
    die.setScale(baseScale)
    die.setAngle(-10 + i * 8)
    syncDieShadow(die, 1)

    scene.time.delayedCall(delay, () => {
      if (!die.scene) return
      onBeat?.('toss', i)
      // 1) Soft toss up (Sine) — no hard Cubic snap.
      scene.tweens.add({
        targets: die,
        y: peakY,
        x: homeX + scatter,
        angle: spinTotal * 0.45,
        scaleX: baseScale * 1.05,
        scaleY: baseScale * 1.05,
        duration: tossMs,
        ease: 'Sine.easeOut',
        onUpdate: () => {
          if (!die.scene) return
          scrambleFace()
          const t = Math.max(0, Math.min(1, (settleY - die.y) / (liftPx + 8)))
          syncDieShadow(die, 0.28 + t * 0.4)
        },
        onComplete: () => {
          if (!die.scene) return
          // 2) Gravity fall onto felt.
          scene.tweens.add({
            targets: die,
            y: settleY,
            angle: spinTotal * 0.85,
            scaleX: baseScale * 1.02,
            scaleY: baseScale * 0.94,
            duration: fallMs,
            ease: 'Quad.easeIn',
            onUpdate: () => {
              if (!die.scene) return
              scrambleFace()
              syncDieShadow(die, 0.55)
            },
            onComplete: () => {
              if (!die.scene) return
              onBeat?.('bounce', i)
              // 3) Soft felt rebound (gentle squash, no stiff Back overshoot).
              const upMs = Math.floor(bounceMs * 0.42)
              scene.tweens.add({
                targets: die,
                y: settleY - bounceLift,
                scaleX: baseScale * 1.06,
                scaleY: baseScale * 0.9,
                angle: spinTotal * 0.92,
                duration: upMs,
                ease: 'Sine.easeOut',
                onUpdate: () => {
                  if (!die.scene) return
                  scrambleFace()
                  syncDieShadow(die, 0.72)
                },
                onComplete: () => {
                  if (!die.scene) return
                  scene.tweens.add({
                    targets: die,
                    y: settleY,
                    x: homeX,
                    scaleX: baseScale,
                    scaleY: baseScale,
                    angle: 0,
                    duration: settleMs,
                    ease: 'Sine.easeOut',
                    onUpdate: () => {
                      if (!die.scene) return
                      syncDieShadow(die, 0.9)
                    },
                    onComplete: () => {
                      if (!die.scene) return
                      paintDieFace(die, settled[i] ?? 1)
                      syncDieShadow(die, 1)
                      onBeat?.('settle', i)
                      pending -= 1
                      if (pending <= 0) finish()
                    },
                  })
                },
              })
            },
          })
        },
      })
    })
  })
}

function syncDieShadow(die: DieTarget, grounded: number): void {
  const shadow = die.getData('shadow') as Phaser.GameObjects.Ellipse | undefined
  if (!shadow || !shadow.scene) return
  const settleY = (die.getData('settleY') as number | undefined) ?? die.y
  const lift = Math.max(0, settleY - die.y)
  shadow.x = die.x
  shadow.y = settleY + 2
  shadow.setScale(Math.max(0.55, 1.2 - lift * 0.018), Math.max(0.45, 1 - lift * 0.012))
  shadow.setAlpha(0.16 + grounded * 0.24)
}

/** Update Art die frame (Image) or rebuild pips (Container fallback). */
export function paintDieFace(die: DieTarget, face: number): void {
  const n = Math.max(1, Math.min(6, Math.round(face)))
  die.setData('face', n)
  if ('list' in die && Array.isArray((die as Phaser.GameObjects.Container).list)) {
    const c = die as Phaser.GameObjects.Container
    // Keep shadow/data; rebuild face rects only when using pip containers.
    const kids = c.list.slice()
    for (const kid of kids) {
      if (kid !== c.getData('shadow')) c.remove(kid, true)
    }
    const faceColor = (c.getData('faceColor') as number) ?? 0xfff6dc
    const pipColor = (c.getData('pipColor') as number) ?? 0x2a1a14
    const size = (c.getData('size') as number) ?? 28
    c.add(c.scene.add.rectangle(2, 2, size, size, 0x2a1a14, 0.45).setOrigin(0, 0))
    c.add(c.scene.add.rectangle(0, 0, size, size, faceColor).setOrigin(0, 0))
    for (const [px, py] of pipLayout(n, size)) {
      c.add(c.scene.add.rectangle(px, py, 3, 3, pipColor).setOrigin(0, 0))
    }
    return
  }
  const img = die as Phaser.GameObjects.Image
  const color = (img.getData('dieColor') as 'red' | 'cream' | undefined) ?? 'cream'
  const texKey = 'texture' in die ? die.texture?.key : undefined
  const frame = texKey === 'dice_sprites' ? `dice_${color}_${n}` : color === 'red' ? `dice_red_lg_${n}` : `dice_cream_lg_${n}`
  if ((texKey === 'dice_sprites' || texKey === 'dice_props') && img.texture.has(frame)) {
    img.setFrame(frame)
    return
  }
  const tints = [0xffffff, 0xfff6dc, 0xffd35a, 0xeab544, 0xcc3a2e, 0xb07a24]
  img.setTint(tints[(n - 1) % tints.length] ?? 0xfff6dc)
}

function pipLayout(value: number, size: number): Array<[number, number]> {
  const s = size / 28
  const c = Math.round(12 * s)
  const L = Math.round(6 * s)
  const R = Math.round(18 * s)
  const T = Math.round(6 * s)
  const B = Math.round(18 * s)
  const M = Math.round(12 * s)
  const map: Record<number, Array<[number, number]>> = {
    1: [[c, c]],
    2: [
      [L, T],
      [R, B],
    ],
    3: [
      [L, T],
      [c, c],
      [R, B],
    ],
    4: [
      [L, T],
      [R, T],
      [L, B],
      [R, B],
    ],
    5: [
      [L, T],
      [R, T],
      [c, c],
      [L, B],
      [R, B],
    ],
    6: [
      [L, T],
      [R, T],
      [L, M],
      [R, M],
      [L, B],
      [R, B],
    ],
  }
  return map[Math.max(1, Math.min(6, value))] ?? map[1]
}

/** Gold amount floater that rises and fades. */
export function floatCoinText(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  x: number,
  y: number,
  amount: string,
  opts?: { color?: number; durationMs?: number },
): void {
  const color = opts?.color ?? 0xeab544
  const duration = opts?.durationMs ?? (prefersReducedMotion() ? 200 : 700)
  const text = sanitizeBitmapUiText(amount.startsWith('+') || amount.startsWith('-') ? amount : `+${amount}`)
  const label = scene.cache.bitmapFont.exists('font_ui_bold')
    ? scene.add
        .bitmapText(Math.round(x), Math.round(y), 'font_ui_bold', text, FONT_UI_SIZE)
        .setTint(color)
        .setOrigin(0.5, 1)
        .setDepth(500)
    : scene.add
        .text(Math.round(x), Math.round(y), text, {
          fontFamily: '"Silkscreen", "Courier New", monospace',
          fontSize: `${FONT_UI_SIZE}px`,
          fontStyle: 'bold',
          color: `#${color.toString(16).padStart(6, '0')}`,
          stroke: '#2a1a14',
          strokeThickness: 2,
          resolution: 1,
        })
        .setOrigin(0.5, 1)
        .setDepth(500)
  parent.add(label)
  if (prefersReducedMotion()) {
    scene.time.delayedCall(duration, () => label.destroy())
    return
  }
  scene.tweens.add({
    targets: label,
    y: y - 22,
    alpha: 0,
    duration,
    ease: 'Quad.easeOut',
    onComplete: () => label.destroy(),
  })
}

/** Stat count-up. Snaps when reduced. */
export function countUpValue(
  scene: Phaser.Scene,
  from: number,
  to: number,
  onUpdate: (v: number) => void,
  opts?: { durationMs?: number; delayMs?: number },
): void {
  if (prefersReducedMotion() || from === to) {
    onUpdate(to)
    return
  }
  const counter = { v: from }
  scene.tweens.add({
    targets: counter,
    v: to,
    duration: opts?.durationMs ?? 520,
    delay: opts?.delayMs ?? 0,
    ease: 'Quad.easeOut',
    onUpdate: () => onUpdate(counter.v),
    onComplete: () => onUpdate(to),
  })
}

export function cloudDriftSpeed(): number {
  // Visible drift across the meadow without feeling busy.
  return prefersReducedMotion() ? 0 : 0.018
}
