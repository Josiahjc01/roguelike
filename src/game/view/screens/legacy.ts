import type Phaser from 'phaser'
import {
  buyLegacyNode,
  canBuyLegacyNode,
  categoryMinStage,
  isLegacyNodeMaxed,
  isLegacyNodeOwned,
  isLegacyNodeUnlocked,
  LEGACY_MAX_STAGE,
  legacyNodeStage,
  nextAffordableLegacyTarget,
  nextStageCost,
  LEGACY_DATA,
  LEGACY_MIN_WAVE,
  LEGACY_NODES,
  legacyNodeById,
  performLegacyPrestige,
  projectedLegacyEssenceParts,
  type LegacyBranchId,
  type LegacyNodeDef,
} from '../../../modules/legacyPrestige'
import { syncFeats } from '../../../modules/achievements'
import { session } from '../../session'
import { Btn, C, chromeNine, closeButton, I, modal, nine, playModalEnter, txt } from '../kit3'
import { prefersReducedMotion } from '../motion'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

const NODE_SIZE = 34
const VIEW_CX = LAYOUT.bufferW / 2
const VIEW_CY = LAYOUT.bufferH / 2 + 6

let selectedId: string | null = null
let camFocusX = 0
let camFocusY = 0
let confirmPrestige = false
let prestigeCinema: { gained: number; total: number; t: number } | null = null
let celebrateState: { nodeId: string; unlockedIds: string[] } | null = null

const BRANCH_META: Record<LegacyBranchId, { label: string; color: number; x: number; y: number }> = {
  center: { label: 'HEART OF LEGACY', color: C.sky, x: 0, y: -32 },
  defense: { label: 'HP & DEFENSE', color: 0x7fd957, x: 0, y: -250 },
  fortune: { label: 'LUCK & GOLD', color: 0xf2c14e, x: 268, y: -42 },
  might: { label: 'PLAYER DAMAGE', color: 0xf06552, x: -268, y: -42 },
  tower: { label: 'TOWER DAMAGE', color: C.sky, x: 0, y: 248 },
  age: { label: 'AGE OF LEGACY', color: 0xd4a0ff, x: 0, y: -300 },
}

/** Expansive, royal Legacy Prestige & Legacy Essence Sanctum screen. */
export function drawLegacyScreen(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return

  const W = LAYOUT.bufferW
  const H = LAYOUT.bufferH
  const stages = save.data.legacyStages

  // 1. Royal Sanctum background
  if (scene.textures.exists('legacy_sanctum')) {
    root.add(scene.add.image(0, 0, 'legacy_sanctum').setOrigin(0, 0).setDisplaySize(W, H))
    root.add(scene.add.rectangle(0, 0, W, H, 0x0b1024, 0.32).setOrigin(0, 0))
  } else {
    root.add(scene.add.rectangle(0, 0, W, H, 0x131a32, 1).setOrigin(0, 0))
  }
  let dragOrigin: { x: number; y: number; camX: number; camY: number } | null = null
  let camLayerRef: Phaser.GameObjects.Container | null = null
  ui.add({
    x: 0,
    y: 32,
    w: W,
    h: H - 60,
    silent: true,
    onDrag: (x, y) => {
      if (!dragOrigin) dragOrigin = { x, y, camX: camFocusX, camY: camFocusY }
      camFocusX = Math.max(-320, Math.min(320, dragOrigin.camX + (x - dragOrigin.x)))
      camFocusY = Math.max(-280, Math.min(280, dragOrigin.camY + (y - dragOrigin.y)))
      camLayerRef?.setPosition(VIEW_CX + camFocusX, VIEW_CY + camFocusY)
    },
    setDown: (d) => {
      if (!d) dragOrigin = null
    },
  })
  session.wheel = (dy) => {
    camFocusY = Math.max(-280, Math.min(280, camFocusY - dy * 0.4))
    camLayerRef?.setPosition(VIEW_CX + camFocusX, VIEW_CY + camFocusY)
  }

  // Subtle ambient astral motes
  if (!prefersReducedMotion()) {
    for (let i = 0; i < 14; i++) {
      const mx = 40 + ((i * 89) % (W - 80))
      const my = 46 + ((i * 53) % (H - 96))
      const mote = scene.add.circle(mx, my, i % 3 === 0 ? 2 : 1, i % 2 === 0 ? 0x9be2ff : 0xf6d57a, 0.35)
      root.add(mote)
      scene.tweens.add({
        targets: mote,
        y: my - 10,
        alpha: { from: 0.15, to: 0.7 },
        duration: 1800 + (i % 5) * 350,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      })
    }
  }

  // 2. Camera-focused constellation container
  // Selection jump only when not free-panning; otherwise keep drag camFocus.
  const targetNode = celebrateState ? legacyNodeById(celebrateState.nodeId) : selectedId ? legacyNodeById(selectedId) : null
  if (targetNode && celebrateState) {
    camFocusX = -targetNode.x * 0.52
    camFocusY = -targetNode.y * 0.52
  }

  // Heavy Sanctum pillar astral flares (#19, Reduced Motion safe)
  if (scene.textures.exists('legacy_vfx')) {
    const reduced = prefersReducedMotion()
    for (const px of [58, W - 58]) {
      const flare = scene.add.sprite(px, 172, 'legacy_vfx', 'orb_0').setScale(0.75).setAlpha(0.72)
      if (!reduced && scene.anims.exists('legacy_vfx:pulse')) flare.play('legacy_vfx:pulse')
      root.add(flare)
    }
  }

  const camLayer = scene.add.container(VIEW_CX + camFocusX, VIEW_CY + camFocusY)
  camLayerRef = camLayer
  root.add(camLayer)

  // Heart of Legacy astral rune halo (#19)
  if (scene.textures.exists('legacy_vfx')) {
    const reduced = prefersReducedMotion()
    const heartOrb = scene.add.sprite(0, 0, 'legacy_vfx', 'orb_0').setScale(2.1).setAlpha(0.45)
    if (!reduced && scene.anims.exists('legacy_vfx:pulse')) {
      heartOrb.play('legacy_vfx:pulse')
      scene.tweens.add({
        targets: heartOrb,
        scale: { from: 1.95, to: 2.25 },
        alpha: { from: 0.35, to: 0.6 },
        duration: 2200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      })
    }
    camLayer.add(heartOrb)
  }

  // 3. Branch headings
  for (const key of ['defense', 'fortune', 'might', 'tower', 'age'] as const) {
    const bm = BRANCH_META[key]
    camLayer.add(txt(scene, bm.x, bm.y, bm.label, 'bold', bm.color).setOrigin(0.5, 0.5))
  }

  // 4. Connecting paths (static + animated gold paths for newly unlocked nodes)
  const pathGfx = scene.add.graphics()
  camLayer.add(pathGfx)

  for (const node of LEGACY_NODES) {
    for (const reqId of node.requires) {
      const parent = legacyNodeById(reqId)
      if (!parent) continue
      const isFreshGoldPath =
        celebrateState !== null &&
        celebrateState.nodeId === parent.id &&
        celebrateState.unlockedIds.includes(node.id)
      const parentOwned = isLegacyNodeOwned(parent.id, stages)
      const nodeStage = legacyNodeStage(node.id, stages)
    const nodeOwned = nodeStage >= 1

      if (isFreshGoldPath) {
        // Draw dim base first, then animate gleaming gold path tracing to the newly unlocked node
        pathGfx.lineStyle(3, 0x3b2c22, 0.65)
        pathGfx.lineBetween(parent.x, parent.y, node.x, node.y)
        animateGoldPath(scene, camLayer, parent.x, parent.y, node.x, node.y)
      } else if (nodeOwned) {
        pathGfx.lineStyle(4, 0xf8e08e, 0.35)
        pathGfx.lineBetween(parent.x, parent.y, node.x, node.y)
        pathGfx.lineStyle(2, 0xeab544, 1)
        pathGfx.lineBetween(parent.x, parent.y, node.x, node.y)
      } else if (parentOwned) {
        pathGfx.lineStyle(3, 0x9be2ff, 0.35)
        pathGfx.lineBetween(parent.x, parent.y, node.x, node.y)
        pathGfx.lineStyle(2, 0xeab544, 0.85)
        pathGfx.lineBetween(parent.x, parent.y, node.x, node.y)
      } else {
        pathGfx.lineStyle(2, 0x4b4a62, 0.55)
        pathGfx.lineBetween(parent.x, parent.y, node.x, node.y)
      }
    }
  }

  // 5. Render all 17 nodes
  for (const node of LEGACY_NODES) {
    const nodeStage = legacyNodeStage(node.id, stages)
    const nodeOwned = nodeStage >= 1
    const unlocked = isLegacyNodeUnlocked(node, stages)
    const affordable = canBuyLegacyNode(node.id)
    const isSelected = selectedId === node.id
    const isCelebrating = celebrateState?.nodeId === node.id

    const nodeBox = scene.add.container(node.x, node.y)
    camLayer.add(nodeBox)

    // Selected gradient glow + rocking animation (left to right from player POV)
    if (isSelected) {
      const outerGlow = scene.add.circle(0, 0, 27, 0x8bd8ff, 0.28)
      const midGlow = scene.add.circle(0, 0, 22, 0xf6d57a, 0.42)
      const innerGlow = scene.add.circle(0, 0, 17, 0xfff4c2, 0.48)
      nodeBox.add([outerGlow, midGlow, innerGlow])
      if (!prefersReducedMotion()) {
        scene.tweens.add({ targets: outerGlow, scale: 1.24, alpha: 0.14, duration: 700, yoyo: true, repeat: -1 })
        scene.tweens.add({ targets: midGlow, scale: 1.15, alpha: 0.58, duration: 550, yoyo: true, repeat: -1 })
        nodeBox.setAngle(-7)
        scene.tweens.add({
          targets: nodeBox,
          angle: 7,
          duration: 620,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.InOut',
        })
      }
    } else if (nodeOwned || affordable) {
      const aura = scene.add.circle(0, 0, 20, nodeOwned ? 0xeab544 : 0x8bd8ff, nodeOwned ? 0.22 : 0.24)
      nodeBox.add(aura)
      if (!prefersReducedMotion()) {
        scene.tweens.add({ targets: aura, scale: 1.15, alpha: 0.38, duration: 1000, yoyo: true, repeat: -1 })
      }
    }

    const tileKind = nodeOwned ? 'tile_gold' : unlocked ? 'tile_norm' : 'tile_lock'
    const frame = scene.add.image(0, 0, nine(scene, tileKind, NODE_SIZE, NODE_SIZE)).setOrigin(0.5, 0.5)
    nodeBox.add(frame)

    if (scene.textures.exists('legacy_icons') && scene.textures.get('legacy_icons').has(node.icon)) {
      const ic = scene.add.image(0, 0, 'legacy_icons', node.icon).setOrigin(0.5, 0.5).setDisplaySize(26, 26)
      if (!unlocked && !nodeOwned) ic.setAlpha(0.38)
      nodeBox.add(ic)
    }

    if (!node.free) {
      for (let pi = 0; pi < LEGACY_MAX_STAGE; pi++) {
        const px = -12 + pi * 6
        nodeBox.add(scene.add.rectangle(px, 21, 4, 3, pi < nodeStage ? 0xf2bc42 : 0x3b2c22).setOrigin(0.5, 0.5).setStrokeStyle(1, 0x2a1a14))
      }
    }
    if (affordable && !isLegacyNodeMaxed(node, stages)) {
      const sp = scene.add.image(13, -13, 'ui_kit3', 'sparkle').setOrigin(0.5, 0.5)
      nodeBox.add(sp)
    }

    // Purchase celebration: shine greatly & spin rapidly!
    if (isCelebrating) {
      playPurchaseCelebration(scene, camLayer, nodeBox, node.x, node.y)
    }

    const screenX = Math.round(VIEW_CX + camFocusX + node.x - NODE_SIZE / 2)
    const screenY = Math.round(VIEW_CY + camFocusY + node.y - NODE_SIZE / 2)
    if (screenX > -NODE_SIZE && screenX < W && screenY > 28 && screenY < H - 30) {
      ui.add({
        x: screenX - 2,
        y: screenY - 2,
        w: NODE_SIZE + 4,
        h: NODE_SIZE + 4,
        onPress: () => {
          if (!save.data.legacyIntroSeen || confirmPrestige) return
          celebrateState = null
          selectedId = selectedId === node.id ? null : node.id
          ctx.redraw()
        },
      })
    }
  }

  // Clear one-shot celebration state after scheduling its tweens
  celebrateState = null

  // 6. Royal Top Header Bar
  root.add(scene.add.image(0, 0, chromeNine(scene, 'wood_bar', W, 32)).setOrigin(0, 0))
  root.add(txt(scene, 12, 16, 'LEGACY SANCTUM', 'title').setOrigin(0, 0.5))

  // Legacy Essence balance pill
  const essX = 258
  if (scene.textures.exists('legacy_essence')) {
    const orb = scene.add.image(essX, 16, 'legacy_essence').setOrigin(0.5, 0.5)
    root.add(orb)
    if (!prefersReducedMotion()) {
      scene.tweens.add({ targets: orb, y: 14, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    }
  }
  root.add(txt(scene, essX + 14, 16, `${save.data.legacyEssence} ESSENCE`, 'light', 0x9be2ff).setOrigin(0, 0.5))

  // Economy readability: next affordable stage + prestige history
  const nextT = nextAffordableLegacyTarget(save.data.legacyEssence, stages)
  const nextLine =
    nextT.node == null
      ? 'Tree maxed'
      : nextT.affordable
        ? `Next: ${nextT.node.name} (${nextT.cost})`
        : `Need ${nextT.shortfall} for ${nextT.node.name}`
  root.add(txt(scene, 12, 34, nextLine, 'body', 0xc9dff5).setOrigin(0, 0).setMaxWidth(300))
  root.add(
    txt(scene, 320, 34, `Prestiges ${save.data.legacyPrestiges}`, 'body', 0xc9dff5).setOrigin(0, 0),
  )

  // Prestige trigger button
  const projParts = projectedLegacyEssenceParts({
    bestWave: save.data.bestWave,
    crowns: save.data.crowns,
    bossKills: save.data.bossKills,
  })
  const proj = projParts.total
  new Btn(scene, root, ui, 434, 5, 174, 22, {
    label: proj > 0 ? `Prestige (+${proj})` : `Wave ${LEGACY_MIN_WAVE} to Prestige`,
    icon: null,
    variant: proj > 0 ? 'gold' : 'grey',
    onPress: () => {
      if (proj > 0 && !prestigeCinema) {
        confirmPrestige = true
        selectedId = null
        ctx.redraw()
      }
    },
  })

  closeButton(scene, root, ui, W - 22, 8, () => {
    selectedId = null
    confirmPrestige = false
    prestigeCinema = null
    camFocusX = 0
    camFocusY = 0
    ctx.close()
  })

  // 7. Bottom quick-navigation bar (Recenter / pillars / Age / Back)
  const barY = H - 28
  root.add(scene.add.image(0, barY, chromeNine(scene, 'wood_bar', W, 28)).setOrigin(0, 0))
  const navTargets: Array<{ label: string; id: string | null }> = [
    { label: 'Center', id: 'legacy_heart' },
    { label: 'Defense', id: 'leg_def_1' },
    { label: 'Luck', id: 'leg_for_1' },
    { label: 'Damage', id: 'leg_mgt_1' },
    { label: 'Tower', id: 'leg_twr_1' },
    { label: 'Age', id: 'leg_age_dawn' },
  ]
  navTargets.forEach((nav, i) => {
    new Btn(scene, root, ui, 4 + i * 86, barY + 3, 84, 22, {
      label: nav.label,
      variant: selectedId === nav.id ? 'gold' : 'brown',
      onPress: () => {
        selectedId = nav.id
        ctx.redraw()
      },
    })
  })
  new Btn(scene, root, ui, W - 100, barY + 3, 96, 22, {
    label: 'Back',
    icon: I.back,
    variant: 'brown',
    onPress: () => {
      selectedId = null
      confirmPrestige = false
      prestigeCinema = null
      camFocusX = 0
      camFocusY = 0
      ctx.close()
    },
  })

  // 8. Node Inspection Popup
  if (selectedId && save.data.legacyIntroSeen && !confirmPrestige) {
    const node = legacyNodeById(selectedId)
    if (node) drawInspectCard(ctx, node)
  }

  // 9. Prestige Confirmation Modal
  if (confirmPrestige && !prestigeCinema) {
    const softHint =
      save.data.bestWave > 0
        ? `\nSoft-land will start the next reclimb around wave ${Math.max(1, Math.floor(save.data.bestWave * 0.18))}+.`
        : ''
    const f = modal(scene, root, ui, { w: 400, h: 196, title: 'Legacy Prestige', onClose: () => { confirmPrestige = false; ctx.redraw() }, dim: 0.65 })
    root.add(
      txt(
        scene,
        f.left,
        f.top + 4,
        `Reset run, crowns, Crown Tree, and best wave for +${proj} Essence?\nWaves ${projParts.waves} · Crowns ${projParts.crowns} · Bosses ${projParts.bosses}\nRelic discoveries stay in the chamber.${softHint}\n\nLegacy upgrades are permanent.`,
        'body',
      ).setMaxWidth(f.w - 24),
    )
    new Btn(scene, root, ui, f.left, f.y + f.h - 30, 140, 22, {
      label: 'Cancel',
      onPress: () => {
        confirmPrestige = false
        ctx.redraw()
      },
    })
    new Btn(scene, root, ui, f.right - 180, f.y + f.h - 30, 180, 22, {
      label: `Ascend (+${proj} Essence)`,
      variant: 'gold',
      onPress: () => {
        const res = performLegacyPrestige()
        confirmPrestige = false
        syncFeats()
        if (res.gained > 0) {
          prestigeCinema = { gained: res.gained, total: res.totalEssence, t: 0 }
        }
        selectedId = 'legacy_heart'
        ctx.redraw()
      },
    })
    playModalEnter(scene, root)
  }

  // 9b. Skippable prestige cinema
  if (prestigeCinema) {
    drawPrestigeCinema(ctx, prestigeCinema, () => {
      prestigeCinema = null
      ctx.redraw()
    })
  }

  // 10. First-Time Intro Splash
  if (!save.data.legacyIntroSeen && !prestigeCinema) {
    drawLegacyIntroSplash(ctx)
  }
}

function drawPrestigeCinema(
  ctx: ScreenCtx,
  state: { gained: number; total: number; t: number },
  onDone: () => void,
): void {
  const { scene, root, ui } = ctx
  const W = LAYOUT.bufferW
  const H = LAYOUT.bufferH
  root.add(scene.add.rectangle(0, 0, W, H, 0x0b1024, 0.82).setOrigin(0, 0))
  ui.add({ x: 0, y: 0, w: W, h: H, silent: true })
  const cx = W / 2
  const cy = H / 2 - 10

  if (scene.textures.exists('legacy_essence_lg')) {
    const orb = scene.add.image(cx, cy - 20, 'legacy_essence_lg').setOrigin(0.5, 0.5)
    root.add(orb)
    if (!prefersReducedMotion()) {
      scene.tweens.add({
        targets: orb,
        scale: { from: 0.4, to: 1.15 },
        angle: 360,
        duration: 1600,
        ease: 'Cubic.Out',
      })
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * 2 * i) / 12
    const mote = scene.add.image(cx, cy - 20, 'legacy_essence').setOrigin(0.5, 0.5).setAlpha(0.85)
    if (!scene.textures.exists('legacy_essence')) mote.setVisible(false)
    root.add(mote)
    if (!prefersReducedMotion()) {
      scene.tweens.add({
        targets: mote,
        x: cx + Math.cos(a) * 90,
        y: cy - 20 + Math.sin(a) * 60,
        alpha: 0,
        duration: 1400,
        delay: i * 40,
        ease: 'Quad.Out',
      })
    }
  }
  root.add(txt(scene, cx, cy + 48, `+${state.gained} Legacy Essence`, 'title', 0xf6d57a).setOrigin(0.5, 0))
  root.add(txt(scene, cx, cy + 72, `Banked · ${state.total} total`, 'bold', 0x9be2ff).setOrigin(0.5, 0))
  new Btn(scene, root, ui, cx - 70, H - 48, 140, 24, {
    label: 'Skip',
    variant: 'brown',
    onPress: onDone,
  })
  if (!prefersReducedMotion()) {
    scene.time.delayedCall(2200, onDone)
  } else {
    scene.time.delayedCall(400, onDone)
  }
}

function drawInspectCard(ctx: ScreenCtx, node: LegacyNodeDef): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return
  const stages = save.data.legacyStages
  const stage = legacyNodeStage(node.id, stages)
  const maxed = isLegacyNodeMaxed(node, stages)
  const unlocked = isLegacyNodeUnlocked(node, stages)
  const affordable = canBuyLegacyNode(node.id)
  const cost = nextStageCost(node, stage)
  const catMin = categoryMinStage(node.branch, stages)

  const cw = 278
  const ch = 144
  const cx = node.x >= 0 ? 14 : LAYOUT.bufferW - cw - 14
  const cy = LAYOUT.bufferH - 36 - ch

  root.add(scene.add.rectangle(cx + 3, cy + 3, cw, ch, C.outline, 0.45).setOrigin(0, 0))
  root.add(scene.add.image(cx, cy, chromeNine(scene, 'modal', cw, ch)).setOrigin(0, 0))
  ui.add({ x: cx, y: cy, w: cw, h: ch, silent: true })

  root.add(scene.add.image(cx + 12, cy + 12, nine(scene, maxed ? 'tile_gold' : 'tile_norm', 34, 34)).setOrigin(0, 0))
  if (scene.textures.exists('legacy_icons') && scene.textures.get('legacy_icons').has(node.icon)) {
    root.add(scene.add.image(cx + 29, cy + 29, 'legacy_icons', node.icon).setOrigin(0.5, 0.5).setDisplaySize(26, 26))
  }

  root.add(txt(scene, cx + 54, cy + 13, node.name, 'bold', C.outline))
  root.add(txt(scene, cx + 54, cy + 25, node.free ? 'Origin' : `${BRANCH_META[node.branch].label} · Stage ${stage}/${LEGACY_MAX_STAGE}`, 'body', C.woodMid))
  root.add(txt(scene, cx + 14, cy + 52, node.description, 'body', C.woodDark).setMaxWidth(cw - 28))
  root.add(txt(scene, cx + 14, cy + 84, node.effectText, 'bold', C.rust).setMaxWidth(cw - 28))

  const btnLabel = node.free
    ? 'Origin Active'
    : maxed
      ? `Maxed (Stage ${LEGACY_MAX_STAGE}/${LEGACY_MAX_STAGE})`
      : !unlocked
        ? stage === 0
          ? 'Unlock Prior Node First'
          : `All ${BRANCH_META[node.branch].label} to Stg ${stage} (Min ${catMin})`
        : `Stage ${stage + 1} (${cost} Essence)`
  new Btn(scene, root, ui, cx + 14, cy + ch - 30, cw - 28, 22, {
    label: btnLabel,
    variant: maxed ? 'brown' : affordable ? 'gold' : 'grey',
    onPress: () => {
      if (!affordable) return
      const res = buyLegacyNode(node.id)
      if (res.ok) {
        selectedId = null
        celebrateState = { nodeId: node.id, unlockedIds: res.newlyUnlocked.map((u) => u.id) }
        ctx.redraw()
      }
    },
  })
}

function drawLegacyIntroSplash(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return
  const f = modal(scene, root, ui, { y: 26, w: 460, h: 304, title: LEGACY_DATA.introTitle, dim: 0.9 })
  const cx = f.x + f.w / 2
  const orbY = f.top + 42

  const rays = scene.add.container(cx, orbY)
  for (let i = 0; i < 8; i++) {
    rays.add(scene.add.rectangle(0, 0, 88, 6, 0x9be2ff, 0.24).setAngle(i * 22.5))
  }
  root.add(rays)
  if (!prefersReducedMotion()) scene.tweens.add({ targets: rays, angle: 360, duration: 9000, repeat: -1 })

  const aura = scene.add.circle(cx, orbY, 34, 0xf6d57a, 0.26)
  root.add(aura)
  if (scene.textures.exists('legacy_essence_lg')) {
    const orb = scene.add.image(cx, orbY, 'legacy_essence_lg').setOrigin(0.5, 0.5)
    root.add(orb)
    if (!prefersReducedMotion()) {
      scene.tweens.add({ targets: orb, y: orbY - 4, scale: 1.06, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    }
  }

  root.add(
    txt(scene, cx, f.top + 88, LEGACY_DATA.introBody, 'body', C.woodDark)
      .setOrigin(0.5, 0)
      .setMaxWidth(f.w - 36)
      .setCenterAlign(),
  )
  root.add(
    txt(scene, cx, f.y + f.h - 54, '4 Royal Pillars: Defense · Luck & Gold · Player Damage · Tower Damage', 'bold', C.rust)
      .setOrigin(0.5, 0),
  )

  new Btn(scene, root, ui, cx - 96, f.y + f.h - 32, 192, 24, {
    label: 'Enter the Sanctum',
    variant: 'gold',
    onPress: () => {
      save.markLegacyIntroSeen()
      ctx.redraw()
    },
  })
  playModalEnter(scene, root)
}

function playPurchaseCelebration(
  scene: Phaser.Scene,
  camLayer: Phaser.GameObjects.Container,
  nodeBox: Phaser.GameObjects.Container,
  x: number,
  y: number,
): void {
  if (prefersReducedMotion()) return
  const flash = scene.add.circle(x, y, 16, 0xfff4c2, 0.9)
  const ring = scene.add.circle(x, y, 18, 0xeab544, 0).setStrokeStyle(3, 0xf8e08e, 1)
  camLayer.add([flash, ring])
  scene.tweens.add({ targets: flash, scale: 3.2, alpha: 0, duration: 520, ease: 'Quad.easeOut', onComplete: () => flash.destroy() })
  scene.tweens.add({ targets: ring, scale: 3.6, alpha: 0, duration: 600, ease: 'Quad.easeOut', onComplete: () => ring.destroy() })

  // Rapid celebratory spin + pop
  scene.tweens.add({
    targets: nodeBox,
    angle: 720,
    scale: { from: 1.35, to: 1 },
    duration: 620,
    ease: 'Cubic.Out',
  })

  for (let i = 0; i < 10; i++) {
    const a = (Math.PI * 2 * i) / 10
    const sp = scene.add.image(x, y, 'ui_kit3', 'sparkle').setOrigin(0.5, 0.5)
    camLayer.add(sp)
    scene.tweens.add({
      targets: sp,
      x: x + Math.cos(a) * 44,
      y: y + Math.sin(a) * 44,
      alpha: 0,
      scale: 0.4,
      duration: 560,
      ease: 'Quad.easeOut',
      onComplete: () => sp.destroy(),
    })
  }
}

function animateGoldPath(
  scene: Phaser.Scene,
  camLayer: Phaser.GameObjects.Container,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  const g = scene.add.graphics()
  camLayer.add(g)
  const state = { t: 0 }
  const lead = scene.add.circle(x0, y0, 4, 0xfff4c2, 1)
  camLayer.add(lead)
  scene.tweens.add({
    targets: state,
    t: 1,
    delay: 260,
    duration: 580,
    ease: 'Cubic.Out',
    onUpdate: () => {
      const cx = x0 + (x1 - x0) * state.t
      const cy = y0 + (y1 - y0) * state.t
      g.clear()
      g.lineStyle(5, 0xfff0a8, 0.4)
      g.lineBetween(x0, y0, cx, cy)
      g.lineStyle(2, 0xeab544, 1)
      g.lineBetween(x0, y0, cx, cy)
      lead.setPosition(cx, cy)
    },
    onComplete: () => {
      scene.tweens.add({ targets: lead, scale: 2.2, alpha: 0, duration: 240, onComplete: () => lead.destroy() })
    },
  })
}
