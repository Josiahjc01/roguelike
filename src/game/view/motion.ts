import type Phaser from 'phaser'
import juice from '../data/juice.json'
import { readSettings } from '../../modules/settings'
import { FONT_UI_SIZE, sanitizeBitmapUiText } from './bitmapUiText'
import {
  ensureRollCupTextures,
  ROLL_CUP_H,
  ROLL_CUP_LIP_TEX,
  ROLL_CUP_LIP_TEX_B,
  ROLL_CUP_TEX,
  ROLL_CUP_TEX_B,
  ROLL_CUP_WELL_FROM_BOTTOM,
} from './diceCup'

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

/** Animation beats for dice SFX sync (into cup → pour/hop → settle). */
export type DiceBeat = 'toss' | 'bounce' | 'settle'

/** Visible roll cup (art prop Image or simple Rectangle fallback). */
export type CupTarget = Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle

function applyCupFrame(cup: CupTarget, frame: 'dice_cup' | 'dice_cup_b'): void {
  const cupImg = cup as Phaser.GameObjects.Image
  if (typeof cupImg.setTexture !== 'function' || !cupImg.scene) return
  ensureRollCupTextures(cupImg.scene)
  const key = frame === 'dice_cup_b' ? ROLL_CUP_TEX_B : ROLL_CUP_TEX
  if (!cupImg.scene.textures.exists(key)) return
  cupImg.setTexture(key)
  cupImg.setCrop()
  cupImg.setDisplaySize(juice.dice?.cupW ?? 112, juice.dice?.cupH ?? ROLL_CUP_H)
  const lip = cup.getData('lip') as Phaser.GameObjects.Image | undefined
  const lipKey = frame === 'dice_cup_b' ? ROLL_CUP_LIP_TEX_B : ROLL_CUP_LIP_TEX
  if (lip?.scene && lip.scene.textures.exists(lipKey)) {
    lip.setTexture(lipKey)
    lip.setDisplaySize(juice.dice?.cupW ?? 112, juice.dice?.cupH ?? ROLL_CUP_H)
    lip.setPosition(cup.x, cup.y)
    lip.setAngle(cup.angle)
  }
}

function cupWellY(cup: CupTarget | null | undefined, cupRestY: number): number {
  const baseY = cup?.y ?? cupRestY
  const h = cup && 'displayHeight' in cup ? cup.displayHeight : ROLL_CUP_H
  return baseY - (h > 0 ? h : ROLL_CUP_H) * (ROLL_CUP_WELL_FROM_BOTTOM / ROLL_CUP_H)
}

function bringDieToFront(die: DieTarget): void {
  die.parentContainer?.bringToTop(die)
}

function tuckDieInCup(die: DieTarget, cup?: CupTarget | null): void {
  const lip = cup?.getData('lip') as Phaser.GameObjects.Image | undefined
  const parent = die.parentContainer
  if (lip && parent) {
    parent.moveBelow(die, lip)
    return
  }
  if (cup && parent) parent.moveBelow(die, cup as unknown as DieTarget)
}

function syncCupLip(cup?: CupTarget | null): void {
  const lip = cup?.getData('lip') as Phaser.GameObjects.Image | undefined
  if (!lip?.scene || !cup) return
  lip.setPosition(cup.x, cup.y)
  lip.setAngle(cup.angle)
  lip.parentContainer?.bringToTop(lip)
}

/**
 * Visible cup roll: dice gather into the cup → shake inside → pour out → hops → snap.
 * Cup sprite shakes/tilts with the action. No drop shadows. Reduced motion snaps faces.
 */
export function tumbleDice(
  scene: Phaser.Scene,
  dice: DieTarget[],
  faces: number[],
  onSettle?: (faces: number[]) => void,
  onBeat?: (beat: DiceBeat, dieIndex: number) => void,
  cup?: CupTarget | null,
): void {
  const sides = 6
  const settled = faces.map((f) => Math.max(1, Math.min(sides, Math.round(f))))
  const finish = () => {
    if (cup?.scene) {
      cup.setAngle(0)
      const restX = (cup.getData('restX') as number | undefined) ?? cup.x
      const restY = (cup.getData('restY') as number | undefined) ?? cup.y
      cup.x = restX
      cup.y = restY
      applyCupFrame(cup, 'dice_cup')
      syncCupLip(cup)
    }
    dice.forEach((die, i) => {
      if (!die.scene) return
      const baseScale = (die.getData('dieScale') as number | undefined) ?? 1
      const homeX = (die.getData('homeX') as number | undefined) ?? die.x
      die.setAngle(0)
      die.setScale(baseScale)
      die.setAlpha(1)
      die.x = homeX
      const settleY = (die.getData('settleY') as number | undefined) ?? die.y
      die.y = settleY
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

  const gatherMs = juice.dice?.gatherMs ?? 200
  const shakeMs = juice.dice?.shakeMs ?? 320
  const pourMs = juice.dice?.pourMs ?? 180
  const dumpMs = juice.dice?.dumpMs ?? 240
  const hopMs = juice.dice?.hopMs ?? 150
  const hopCount = Math.max(1, Math.min(4, Math.floor(juice.dice?.hopCount ?? 2)))
  const hopPx = juice.dice?.hopPx ?? 14
  const staggerMs = juice.dice?.staggerMs ?? 55
  const settleMs = juice.dice?.settleMs ?? 140

  let sumX = 0
  let sumY = 0
  for (const die of dice) {
    sumX += (die.getData('homeX') as number | undefined) ?? die.x
    sumY += (die.getData('settleY') as number | undefined) ?? die.y
  }
  const midX = sumX / dice.length
  const midY = sumY / dice.length
  const cupRestX = cup ? ((cup.getData('restX') as number | undefined) ?? cup.x) : midX
  const cupRestY = cup ? ((cup.getData('restY') as number | undefined) ?? cup.y) : midY - 10
  if (cup) {
    cup.setData('restX', cupRestX)
    cup.setData('restY', cupRestY)
    cup.setVisible(true)
    cup.setAngle(0)
    cup.x = cupRestX
    cup.y = cupRestY
  }

  let pending = dice.length
  let shakeTicks = 0
  const shakeStep = 30
  const shakeSteps = Math.max(5, Math.floor(shakeMs / shakeStep))

  dice.forEach((die, i) => {
    const homeX = (die.getData('homeX') as number | undefined) ?? die.x
    const settleY = (die.getData('settleY') as number | undefined) ?? die.y
    const baseScale = (die.getData('dieScale') as number | undefined) ?? 1
    die.setData('settleY', settleY)
    die.setData('homeX', homeX)
    die.setData('dieScale', baseScale)
    die.x = homeX
    die.y = settleY
    die.setAngle(0)
    die.setScale(baseScale)
    die.setAlpha(1)
    paintDieFace(die, 1 + ((i + (settled[i] ?? 1)) % sides))
  })
  onBeat?.('toss', 0)

  const insideScale = juice.dice?.insideScale ?? 0.7
  const wellSlot = (i: number) => {
    const col = i % 2
    const row = Math.floor(i / 2)
    return { x: (col === 0 ? -1 : 1) * 13, y: (row === 0 ? -1 : 1) * 11 }
  }

  const syncDiceInCup = (jx = 0, jy = 0, cupAngle = 0) => {
    const cx = cup?.x ?? cupRestX
    const wellY = cupWellY(cup, cupRestY)
    dice.forEach((die, i) => {
      if (!die.scene) return
      const slot = wellSlot(i)
      tuckDieInCup(die, cup)
      die.x = cx + slot.x + jx
      die.y = wellY + slot.y + 10 + jy
      die.setAngle(cupAngle + ((i % 2 === 0 ? -1 : 1) * 12))
      const baseScale = die.getData('dieScale') as number
      die.setScale(baseScale * insideScale)
      die.setAlpha(1)
      paintDieFace(die, 1 + Math.floor(Math.random() * sides))
    })
  }

  const pourDice = () => {
    // Tilt cup to pour, then dice spill out.
    const pourDir = 1
    if (cup?.scene) {
      applyCupFrame(cup, 'dice_cup_b')
      scene.tweens.add({
        targets: cup,
        angle: 55 * pourDir,
        x: cupRestX + 8 * pourDir,
        y: cupRestY + 4,
        duration: pourMs,
        ease: 'Quad.easeIn',
        onUpdate: () => syncCupLip(cup),
      })
    }
    scene.time.delayedCall(Math.floor(pourMs * 0.55), () => {
      dice.forEach((die, i) => {
        const delay = i * staggerMs
        scene.time.delayedCall(delay, () => {
          if (!die.scene) return
          const homeX = die.getData('homeX') as number
          const settleY = die.getData('settleY') as number
          const baseScale = die.getData('dieScale') as number
          const dir = homeX >= cupRestX ? 1 : -1
          const mouthX = (cup?.x ?? cupRestX) + dir * 18
          const mouthY = cupWellY(cup, cupRestY) + 8
          bringDieToFront(die)
          die.x = mouthX
          die.y = mouthY
          die.setAlpha(1)
          die.setScale(baseScale * 0.9)
          const landX = homeX - dir * (hopPx * 1.2)
          onBeat?.('bounce', i)
          scene.tweens.add({
            targets: die,
            x: landX,
            y: settleY,
            angle: dir * 110,
            scaleX: baseScale,
            scaleY: baseScale,
            duration: dumpMs,
            ease: 'Quad.easeIn',
            onUpdate: () => {
              if (!die.scene) return
              paintDieFace(die, 1 + Math.floor(Math.random() * sides))
            },
            onComplete: () => hopDie(die, i, 0, landX, dir, homeX, settleY, baseScale),
          })
        })
      })
      // Return cup upright after pour.
      if (cup?.scene) {
        scene.time.delayedCall(dumpMs + staggerMs * dice.length, () => {
          if (!cup.scene) return
          scene.tweens.add({
            targets: cup,
            angle: 0,
            x: cupRestX,
            y: cupRestY,
            duration: 160,
            ease: 'Back.easeOut',
            onUpdate: () => syncCupLip(cup),
            onComplete: () => {
              applyCupFrame(cup, 'dice_cup')
              syncCupLip(cup)
            },
          })
        })
      }
    })
  }

  const hopDie = (
    die: DieTarget,
    index: number,
    hop: number,
    fromX: number,
    dir: number,
    homeX: number,
    settleY: number,
    baseScale: number,
  ) => {
    if (!die.scene) return
    if (hop >= hopCount) {
      paintDieFace(die, settled[index] ?? 1)
      scene.tweens.add({
        targets: die,
        x: homeX,
        y: settleY,
        angle: 0,
        scaleX: baseScale * 1.06,
        scaleY: baseScale * 0.92,
        duration: Math.floor(settleMs * 0.45),
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!die.scene) return
          scene.tweens.add({
            targets: die,
            scaleX: baseScale,
            scaleY: baseScale,
            duration: Math.floor(settleMs * 0.55),
            ease: 'Quad.easeIn',
            onComplete: () => {
              if (!die.scene) return
              die.setAngle(0)
              die.setScale(baseScale)
              die.setAlpha(1)
              die.x = homeX
              die.y = settleY
              paintDieFace(die, settled[index] ?? 1)
              onBeat?.('settle', index)
              pending -= 1
              if (pending <= 0) finish()
            },
          })
        },
      })
      return
    }
    const remain = hopCount - hop
    const height = Math.max(5, Math.floor(hopPx * (remain / hopCount)))
    const stepX = (homeX - fromX) / remain
    const peakX = fromX + stepX * 0.5
    const landX = hop === hopCount - 1 ? homeX : fromX + stepX
    onBeat?.('bounce', index)
    scene.tweens.add({
      targets: die,
      x: peakX,
      y: settleY - height,
      angle: die.angle + dir * 50,
      duration: Math.floor(hopMs * 0.45),
      ease: 'Quad.easeOut',
      onUpdate: () => {
        if (!die.scene) return
        paintDieFace(die, 1 + Math.floor(Math.random() * sides))
      },
      onComplete: () => {
        if (!die.scene) return
        scene.tweens.add({
          targets: die,
          x: landX,
          y: settleY,
          angle: die.angle + dir * 35,
          duration: Math.floor(hopMs * 0.55),
          ease: 'Quad.easeIn',
          onUpdate: () => {
            if (!die.scene) return
            paintDieFace(die, 1 + Math.floor(Math.random() * sides))
          },
          onComplete: () => hopDie(die, index, hop + 1, landX, dir, homeX, settleY, baseScale),
        })
      },
    })
  }

  const runShakeTick = () => {
    if (shakeTicks >= shakeSteps) {
      pourDice()
      return
    }
    shakeTicks += 1
    const amp = 4 + (shakeTicks % 3)
    const jx = (shakeTicks % 2 === 0 ? 1 : -1) * amp
    const jy = (shakeTicks % 2 === 0 ? -1 : 1) * (amp * 0.45)
    const cupAngle = (shakeTicks % 2 === 0 ? 1 : -1) * (10 + (shakeTicks % 3) * 3)
    if (cup?.scene) {
      cup.x = cupRestX + jx
      cup.y = cupRestY + jy
      cup.setAngle(cupAngle)
      applyCupFrame(cup, shakeTicks % 2 === 0 ? 'dice_cup' : 'dice_cup_b')
      syncCupLip(cup)
    }
    syncDiceInCup(jx * 0.35, jy * 0.35, cupAngle)
    scene.time.delayedCall(shakeStep, runShakeTick)
  }

  // Gather: dice fly into the cup mouth, then shake.
  let gatherLeft = dice.length
  dice.forEach((die, i) => {
    const slot = wellSlot(i)
    const baseScale = die.getData('dieScale') as number
    tuckDieInCup(die, cup)
    scene.tweens.add({
      targets: die,
      x: cupRestX + slot.x,
      y: cupWellY(cup, cupRestY) + slot.y + 10,
      angle: -20 + i * 10,
      scaleX: baseScale * insideScale,
      scaleY: baseScale * insideScale,
      alpha: 1,
      duration: gatherMs,
      delay: i * 30,
      ease: 'Back.easeIn',
      onUpdate: () => {
        if (!die.scene) return
        paintDieFace(die, 1 + Math.floor(Math.random() * sides))
      },
      onComplete: () => {
        gatherLeft -= 1
        if (gatherLeft <= 0) runShakeTick()
      },
    })
  })
  // Cup anticipates: slight lift as dice enter.
  if (cup?.scene) {
    scene.tweens.add({
      targets: cup,
      y: cupRestY - 3,
      duration: gatherMs,
      yoyo: true,
      ease: 'Sine.easeInOut',
    })
  }
}

/** Update Art die frame (Image) or rebuild pips (Container fallback). */
export function paintDieFace(die: DieTarget, face: number): void {
  const n = Math.max(1, Math.min(6, Math.round(face)))
  die.setData('face', n)
  if ('list' in die && Array.isArray((die as Phaser.GameObjects.Container).list)) {
    const c = die as Phaser.GameObjects.Container
    const kids = c.list.slice()
    for (const kid of kids) {
      c.remove(kid, true)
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
