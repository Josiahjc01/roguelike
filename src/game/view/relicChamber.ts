import Phaser from 'phaser'
import type { EffectKind } from '../data/effects'
import { heldSetPieceCount, RELIC_SETS, RELICS, setChaseSummaries, type HeldRelic, type RelicDef } from '../data/relics'
import type { Derived } from '../sim/derive'
import type { RunSim } from '../sim/sim'
import { badge, Btn, C, closeButton, I, modal, nine, txt } from './kit3'
import { addRelicFrame } from './relicFrames'
import { session } from '../session'
import type { PointerUi } from './ui'

/** Slot grid baked into chest_chamber_backdrop (extended to 6x5 for larger catalogs). */
const SLOT = { x: 164, y: 96, stepX: 56, stepY: 44, size: 32, cols: 6, rows: 5 }

function setChaseLine(def: RelicDef, held: HeldRelic[]): string | null {
  const lines: string[] = []
  for (const set of RELIC_SETS) {
    if (!set.pieces.includes(def.id)) continue
    const have = heldSetPieceCount(held, set)
    const next = set.thresholds.find((t) => t.count > have) ?? set.thresholds[set.thresholds.length - 1]
    const nextLabel = next
      ? next.effects
          .map((e) => `${e.kind}+${e.amount}`)
          .join('/')
      : 'max'
    lines.push(`${have}/${set.pieces.length} ${set.name} — next: ${nextLabel}`)
  }
  return lines.length ? lines.join('\n') : null
}

let chasePan = 0

const SILHOUETTE = 0x5a4232
const TIER_COLOR: Record<string, number> = { common: C.woodLight, rare: C.steelDark, epic: 0x7a4a8a, legendary: C.goldDark }

export type ChamberOptions = {
  mode: 'run' | 'collection'
  held: HeldRelic[]
  discovered: string[]
  sim: RunSim | null
  onClose: () => void
}

/** Live comparison for one effect kind: [label, before, after], flat numbers only (chances shown as points). */
function liveStat(kind: EffectKind, s: Derived): [string, number] | null {
  switch (kind) {
    case 'tapFlat':
      return ['Tap damage', s.tapDamage.toNumber()]
    case 'critChance':
      return ['Crit chance pts', s.critChance * 100]
    case 'critMult':
      return ['Crit power', s.critMult]
    case 'maxHp':
      return ['Castle HP', s.maxHp.toNumber()]
    case 'armor':
      return ['Armor pts', s.armor * 100]
    case 'regen':
      return ['Repair pts', s.repairPct * 100]
    case 'globalSlow':
      return ['Slow pts', s.globalSlow * 100]
    case 'goldFlat':
      return ['Gold per kill', s.goldFlat]
    case 'waveGoldFlat':
      return ['Gold per wave', s.waveGoldFlat]
    case 'bossTapFlat':
      return ['Boss damage', s.bossTapFlat]
    case 'towerFlat':
      return ['Tower DPS', s.towerDps]
    case 'multiTap':
      return ['Multi-tap pts', s.multiTapChance * 100]
    case 'splash':
      return ['Splash pts', s.splashPct * 100]
    case 'pierce':
      return ['Pierce pts', s.armorPierce * 100]
    case 'onKillGoldPulse':
      return ['On-kill gold pulse %', s.onKillGoldPulse * 100]
    case 'critSlowAura':
      return ['Crit chill aura %', s.critSlowAura * 100]
    case 'hornEchoDmg':
      return ['Horn echo x tap', s.hornEchoDmg]
    case 'executeShatter':
      return ['Execute bonus %', s.executeShatter * 100]
    default:
      return null
  }
}

function round(n: number): string {
  const r = Math.round(n * 100) / 100
  return String(r)
}

/** The Relic Chamber: inside an open chest. Hover lifts a relic, click pulls it out to inspect live stat effects. */
export function drawRelicChamber(scene: Phaser.Scene, root: Phaser.GameObjects.Container, ui: PointerUi, opts: ChamberOptions): void {
  root.add(scene.add.image(0, 0, 'chest_chamber', 'chamber_backdrop').setOrigin(0, 0))
  ui.add({ x: 0, y: 0, w: 640, h: 360, silent: true })
  const title = opts.mode === 'run' ? 'Relic Chamber' : 'Relic Collection'
  // Parchment header plaque
  root.add(scene.add.rectangle(173, 13, 294, 50, C.outline, 0.35).setOrigin(0, 0))
  root.add(scene.add.image(170, 10, nine(scene, 'modal', 294, 50)).setOrigin(0, 0))
  root.add(txt(scene, 320, 16, title, 'title').setOrigin(0.5, 0))
  const count = opts.mode === 'run' ? `${opts.held.reduce((n, h) => n + h.stacks, 0)} held this run` : `${opts.discovered.length}/${RELICS.length} discovered`
  root.add(txt(scene, 320, 45, count, 'body', C.woodMid).setOrigin(0.5, 0))
  closeButton(scene, root, ui, 612, 12, opts.onClose)

  // Left-side Set-Chase HQ panel (#25)
  const chaseHeld: HeldRelic[] =
    opts.mode === 'run' ? opts.held : opts.discovered.map((id) => ({ id, stacks: 1 }))
  const sets = setChaseSummaries(chaseHeld)
  root.add(scene.add.image(10, 74, nine(scene, 'modal', 148, 236)).setOrigin(0, 0))
  root.add(txt(scene, 84, 80, 'Set-Chase HQ', 'bold', C.woodDark).setOrigin(0.5, 0))
  const listTop = 96
  const listH = 206
  const rowH = 28
  const contentH = sets.length * rowH
  const minPan = Math.min(0, listH - contentH)
  chasePan = Math.max(minPan, Math.min(0, chasePan))
  const chaseLayer = scene.add.container(0, chasePan)
  root.add(chaseLayer)
  // No GeometryMask: on this WebGL path a mask can blank the list. All seven
  // compact rows fit; overflow (if any) is covered by the panel chrome below.
  sets.forEach((s, idx) => {
    const sy = listTop + idx * rowH
    chaseLayer.add(txt(scene, 18, sy, s.name, 'bold', s.complete ? C.goldDark : C.woodDark).setMaxWidth(128))
    chaseLayer.add(txt(scene, 148, sy, `${s.have}/${s.total}`, 'bold', s.have > 0 ? C.rust : C.woodMid).setOrigin(1, 0))
    const bw = 128
    const fillW = Math.round(bw * (s.total > 0 ? s.have / s.total : 0))
    chaseLayer.add(scene.add.rectangle(18, sy + 12, bw, 3, 0x3b2a22).setOrigin(0, 0))
    if (fillW > 0) chaseLayer.add(scene.add.rectangle(18, sy + 12, fillW, 3, s.complete ? 0xffd35a : 0x6fbf45).setOrigin(0, 0))
    const hint = s.complete
      ? 'Set complete!'
      : s.nextMissingName
        ? `Chase: ${s.nextMissingName} (W${s.nextMissingMinWave}+)`
        : 'All found'
    chaseLayer.add(txt(scene, 18, sy + 16, hint, 'body', C.woodMid).setMaxWidth(128))
  })
  session.wheel = (dy) => {
    chasePan = Math.max(minPan, Math.min(0, chasePan - dy * 0.35))
    chaseLayer.setPosition(0, chasePan)
  }
  let dragOrigin: { y: number; pan: number } | null = null
  ui.add({
    x: 14,
    y: listTop,
    w: 140,
    h: listH,
    silent: true,
    onDrag: (_x, y) => {
      if (!dragOrigin) dragOrigin = { y, pan: chasePan }
      chasePan = Math.max(minPan, Math.min(0, dragOrigin.pan + (y - dragOrigin.y)))
      chaseLayer.setPosition(0, chasePan)
    },
    setDown: (down) => {
      if (!down) dragOrigin = null
    },
  })

  const entries: Array<{ def: RelicDef; stacks: number; known: boolean }> =
    opts.mode === 'run'
      ? opts.held.map((h) => ({ def: RELICS.find((r) => r.id === h.id)!, stacks: h.stacks, known: true })).filter((e) => e.def)
      : RELICS.map((def) => ({ def, stacks: 0, known: opts.discovered.includes(def.id) }))

  const icons: Array<{
    icon: Phaser.GameObjects.Image
    frame: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | null
    hover: Phaser.GameObjects.Image
    baseY: number
    x: number
    y: number
  }> = []
  entries.slice(0, SLOT.cols * SLOT.rows).forEach((entry, i) => {
    const sx = SLOT.x + (i % SLOT.cols) * SLOT.stepX
    const sy = SLOT.y + Math.floor(i / SLOT.cols) * SLOT.stepY
    root.add(scene.add.image(sx - 2, sy - 2, nine(scene, entry.known ? 'tile_norm' : 'tile_lock', SLOT.size + 4, SLOT.size + 4)).setOrigin(0, 0))
    const hover = scene.add.image(sx, sy, 'chest_chamber', 'slot_hover').setOrigin(0, 0).setVisible(false)
    root.add(hover)
    let frame: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | null = null
    if (entry.known) {
      frame = addRelicFrame(scene, root, sx + 16, sy + 16, entry.def.tier)
    }
    const icon = scene.add.image(sx + 16, sy + 16, 'relics', entry.def.iconKey).setOrigin(0.5, 0.5)
    if (!entry.known) icon.setTintFill(SILHOUETTE)
    root.add(icon)
    if (entry.stacks > 1) badge(scene, root, sx + 20, sy + 22, `x${entry.stacks}`)
    icons.push({ icon, frame, hover, baseY: sy + 16, x: sx, y: sy })
    ui.add({ x: sx, y: sy, w: SLOT.size, h: SLOT.size, onPress: () => openInspect(entry) })
  })
  if (entries.length === 0) {
    root.add(scene.add.image(170, 278, nine(scene, 'modal', 300, 26)).setOrigin(0, 0))
    root.add(
      txt(
        scene,
        320,
        286,
        opts.mode === 'run' ? 'No relics yet — rare foes carry them from wave 10.' : 'Nothing found yet.',
        'body',
      ).setOrigin(0.5, 0),
    )
  }

  ui.hover = (x, y) => {
    if (inspect) return
    for (const s of icons) {
      const over = x >= s.x && y >= s.y && x < s.x + SLOT.size && y < s.y + SLOT.size
      s.hover.setVisible(over)
      s.icon.y = over ? s.baseY - 4 : s.baseY
      if (s.frame) s.frame.y = s.icon.y
    }
  }

  // High-contrast footer plaque: tier legend (left) + inspect hint (right), spaced apart
  root.add(scene.add.image(112, 318, nine(scene, 'modal', 428, 32)).setOrigin(0, 0))
  let lx = 126
  for (const tier of ['common', 'rare', 'epic', 'legendary']) {
    root.add(scene.add.rectangle(lx, 331, 8, 8, TIER_COLOR[tier]).setOrigin(0, 0).setStrokeStyle(1, C.outline))
    const short = tier === 'legendary' ? 'Legend' : tier.charAt(0).toUpperCase() + tier.slice(1)
    const t = txt(scene, lx + 12, 329, short, 'bold', C.outline)
    root.add(t)
    lx += Math.ceil(t.width) + 16
  }
  root.add(txt(scene, 526, 329, 'Tap to inspect', 'bold', C.woodDark).setOrigin(1, 0))
  new Btn(scene, root, ui, 14, 326, 84, 22, { label: 'Back', icon: I.back, onPress: opts.onClose })

  let inspect: Phaser.GameObjects.Container | null = null
  let baseSize = 0
  function openInspect(entry: { def: RelicDef; stacks: number; known: boolean }): void {
    closeInspect()
    baseSize = ui.size
    const c = scene.add.container(0, 0)
    inspect = c
    root.add(c)
    const f = modal(scene, c, ui, { w: 400, h: 190, title: entry.known ? entry.def.name : '???', onClose: () => closeInspect(), dim: 0.55 })
    c.add(scene.add.image(f.left, f.top, nine(scene, 'tile_norm', 72, 72)).setOrigin(0, 0))
    if (entry.known) addRelicFrame(scene, c, f.left + 36, f.top + 36, entry.def.tier, 3)
    const art = scene.add.image(f.left + 36, f.top + 36, 'relics', entry.def.splashKey).setOrigin(0.5)
    if (!entry.known) art.setTintFill(SILHOUETTE)
    c.add(art)
    const x = f.left + 84
    const w = f.right - x
    if (entry.known) {
      badge(scene, c, x, f.top, entry.def.tier)
      if (entry.stacks > 1) badge(scene, c, x + 80, f.top, `x${entry.stacks} stacked`)
      c.add(txt(scene, x, f.top + 18, entry.def.description, 'body').setMaxWidth(w))
      c.add(txt(scene, x, f.top + 40, entry.def.effectSubtext.replace(/; /g, ', '), 'bold', C.rust).setMaxWidth(w))
      const chase = setChaseLine(entry.def, opts.held)
      if (chase) c.add(txt(scene, x, f.top + 56, chase, 'body', 0x7a4a8a).setMaxWidth(w))
      const sim = opts.mode === 'run' ? opts.sim : null
      if (sim && entry.stacks > 0) {
        const without = sim.statsWithout(entry.def.id)
        const lines: string[] = []
        for (const e of entry.def.effects) {
          const a = liveStat(e.kind, without)
          const b = liveStat(e.kind, sim.stats)
          if (a && b) lines.push(`${a[0]}: ${round(a[1])} to ${round(b[1])}`)
        }
        c.add(txt(scene, x, f.top + 78, 'LIVE EFFECT THIS RUN', 'body', C.woodMid))
        c.add(txt(scene, x, f.top + 90, lines.join('\n') || 'No change', 'bold').setMaxWidth(w).setLineSpacing(2))
      } else {
        c.add(txt(scene, x, f.top + 78, `Found from wave ${entry.def.minWave}. Up to ${entry.def.maxStacks} stacks; extra copies add less.`, 'body', C.woodMid).setMaxWidth(w))
      }
    } else {
      c.add(txt(scene, x, f.top + 4, 'Not yet discovered.', 'bold'))
      c.add(txt(scene, x, f.top + 22, `A ${entry.def.tier} relic. Rare enemies carry it from wave ${entry.def.minWave}.`, 'body').setMaxWidth(w))
    }
    new Btn(scene, c, ui, f.x + f.w / 2 - 60, f.y + f.h - 30, 120, 22, { label: 'Put back', onPress: () => closeInspect() })
  }
  function closeInspect(): void {
    if (!inspect) return
    inspect.destroy()
    inspect = null
    ui.truncate(baseSize)
  }
}

/** Post-wave relic splash: framed 48px art, name, description and the flat effect subtext. */
export function drawRelicSplash(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  ui: PointerUi,
  def: RelicDef,
  stacks: number,
  onDone: () => void,
  held: HeldRelic[] = [{ id: def.id, stacks }],
): void {
  const f = modal(scene, root, ui, { y: 28, w: 340, h: 300, title: stacks > 1 ? 'Relic Stacked!' : 'Relic Found!', dim: 0.65 })
  const cx = f.x + f.w / 2
  const cy = f.top + 48
  const tierCol = TIER_COLOR[def.tier] ?? C.gold

  // Rotating sunbeam rays behind the relic pedestal
  const rays = scene.add.container(cx, cy)
  for (let i = 0; i < 8; i++) {
    const ray = scene.add.rectangle(0, 0, 74, 6, tierCol, 0.22).setAngle(i * 22.5)
    rays.add(ray)
  }
  root.add(rays)
  scene.tweens.add({ targets: rays, angle: 360, duration: 9000, repeat: -1 })

  const halo = scene.add.circle(cx, cy, 42, tierCol, 0.18)
  root.add(halo)
  scene.tweens.add({ targets: halo, scale: 1.15, alpha: 0.32, duration: 750, yoyo: true, repeat: -1 })

  root.add(scene.add.image(cx - 40, f.top + 8, nine(scene, 'tile_gold', 80, 80)).setOrigin(0, 0))
  addRelicFrame(scene, root, cx, cy, def.tier, 3.2)
  const art = scene.add.image(cx, cy, 'relics', def.splashKey)
  root.add(art)
  scene.tweens.add({
    targets: art,
    scale: { from: 0.35, to: 1.08 },
    duration: 320,
    ease: 'Back.easeOut',
    onComplete: () => {
      scene.tweens.add({ targets: art, scale: 1, y: cy - 3, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    },
  })

  // Orbiting celebration sparkles
  for (let i = 0; i < 6; i++) {
    const ang = (Math.PI * 2 * i) / 6
    const sp = scene.add.image(cx + Math.cos(ang) * 44, cy + Math.sin(ang) * 44, 'ui_kit3', 'sparkle').setAlpha(0)
    root.add(sp)
    scene.tweens.add({
      targets: sp,
      alpha: { from: 0.2, to: 1 },
      scale: { from: 0.7, to: 1.2 },
      duration: 500,
      delay: i * 90,
      yoyo: true,
      repeat: -1,
    })
  }

  const bw = txt(scene, -100, -100, def.tier.toUpperCase(), 'light')
  const tw = bw.width + 12
  bw.destroy()
  badge(scene, root, cx - tw / 2, f.top + 94, def.tier.toUpperCase())
  root.add(txt(scene, cx, f.top + 116, def.name, 'bold').setOrigin(0.5, 0))
  root.add(txt(scene, cx, f.top + 134, def.description, 'body').setOrigin(0.5, 0).setMaxWidth(f.w - 32).setCenterAlign())
  root.add(txt(scene, cx, f.top + 168, def.effectSubtext.replace(/; /g, ', ') + (stacks > 1 ? ` (x${stacks})` : ''), 'bold', C.rust).setOrigin(0.5, 0).setMaxWidth(f.w - 32).setCenterAlign())
  const chase = setChaseLine(def, held)
  if (chase) {
    root.add(txt(scene, cx, f.top + 196, chase, 'body', 0x7a4a8a).setOrigin(0.5, 0).setMaxWidth(f.w - 32).setCenterAlign())
  }
  new Btn(scene, root, ui, cx - 76, f.y + f.h - 32, 152, 24, { label: 'Keep it!', icon: I.chest, variant: 'gold', onPress: onDone })
}
