import type Phaser from 'phaser'
import { COPY } from '../../../modules/copy'
import { buyCrownNode, CROWN_BRANCH_LABEL, inspectCrownNode } from '../../../modules/crownTree'
import { META_NODES, metaRequirementsMet, type MetaNode } from '../../data/meta'
import { Big } from '../../num/Big'
import { session } from '../../session'
import { Btn, C, closeButton, divider, I, icon, modal, nine, pips, txt, type IconRef } from '../kit3'
import { iconForEffects } from '../labels'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

let selected = 'cr_royal_seal'
let panX = 0
let panY = 0
let dragOrigin: { x: number; y: number; panX: number; panY: number } | null = null

const CHIP = LAYOUT.crownChip
const TIER_STEP = 42
const FOOTER_H = 72

/** Art `icons_crown_tree` frames by node id (24×24 chips as of Art #5 `8d5970a`). */
const CROWN_ICON: Record<string, string> = {
  cr_royal_seal: 'node_crest',
  cr_sc_might: 'node_sword',
  cr_sc_keen_eye: 'node_arrows',
  cr_sc_heavy_crown: 'node_crown_shield',
  cr_sc_flurry: 'node_swords',
  cr_sc_page_boy: 'node_banner',
  cr_sc_giantslayer: 'node_axes',
  cr_sc_kingslayer: 'node_swords',
  cr_sc_war_herald: 'node_banner',
  cr_sc_battle_tempo: 'node_arrows',
  cr_kp_stone: 'node_wall',
  cr_kp_veterans: 'node_arrows',
  cr_kp_old_tower: 'node_watchtower',
  cr_kp_masonry: 'node_keep',
  cr_kp_deep_moat: 'node_shield',
  cr_kp_blast_ward: 'node_shield',
  cr_kp_second_wind: 'node_heart',
  cr_kp_horn_bastion: 'node_watchtower',
  cr_tr_coffers: 'node_chest',
  cr_tr_waymark: 'node_key',
  cr_tr_charter: 'node_scroll',
  cr_tr_rabbits_foot: 'node_pouch',
  cr_tr_tithe: 'node_coins',
  cr_tr_gem_purse: 'node_pouch',
  cr_tr_weather_purse: 'node_pouch',
  cr_tr_bargain: 'node_deed',
  cr_tr_war_chest: 'node_chest',
  cr_tr_royal_mint: 'node_coins',
  cr_crown_of_ages: 'node_crest',
}

function crownIcon(node: MetaNode, scene: Phaser.Scene): IconRef {
  const frame = CROWN_ICON[node.id]
  if (frame && scene.textures.exists('icons_crown_tree') && scene.textures.get('icons_crown_tree').has(frame)) {
    return icon('icons_crown_tree', frame)
  }
  return iconForEffects(node.effects)
}

function placeCrownChip(
  scene: Phaser.Scene,
  root: Phaser.GameObjects.Container,
  x: number,
  y: number,
  ref: IconRef,
  kind: 'norm' | 'gold' | 'lock' | 'dark',
  locked?: boolean,
): void {
  const tileName = kind === 'gold' ? 'tile_gold' : kind === 'lock' ? 'tile_lock' : 'tile_norm'
  root.add(scene.add.image(x, y, nine(scene, tileName, CHIP, CHIP)).setOrigin(0, 0))
  const img = scene.add.image(x + CHIP / 2, y + CHIP / 2, ref.key, ref.frame).setOrigin(0.5, 0.5)
  const fr = scene.textures.get(ref.key).get(ref.frame)
  if (fr && Math.max(fr.cutWidth, fr.cutHeight) > CHIP - 4) {
    img.setDisplaySize(CHIP - 4, CHIP - 4)
  }
  if (locked) img.setAlpha(0.45)
  else if (kind === 'gold') img.setTint(0xffe08a)
  root.add(img)
}

function layout(f: { x: number; w: number; top: number }): Map<string, { x: number; y: number }> {
  const colX: Record<string, number> = {
    scepter: f.x + f.w * 0.17,
    bulwark: f.x + f.w * 0.5,
    treasury: f.x + f.w * 0.83,
    root: f.x + f.w * 0.5,
    capstone: f.x + f.w * 0.5,
  }
  const groups = new Map<string, MetaNode[]>()
  for (const node of META_NODES) {
    const branch = node.branch || 'bulwark'
    const tier = Number.isFinite(node.tier) ? node.tier : 2
    const key = `${branch}:${tier}`
    groups.set(key, [...(groups.get(key) ?? []), node])
  }
  const out = new Map<string, { x: number; y: number }>()
  for (const [key, nodes] of groups) {
    const [branch, tierStr] = key.split(':')
    const tier = Number(tierStr)
    const step = CHIP + 16
    const total = nodes.length * step - 16
    const cx = colX[branch] ?? f.x + f.w / 2
    // Extra top padding so branch labels never sit under chips.
    nodes.forEach((node, i) =>
      out.set(node.id, {
        x: Math.round(cx - total / 2 + i * step),
        y: f.top + 18 + (Number.isFinite(tier) ? tier : 2) * TIER_STEP,
      }),
    )
  }
  return out
}

function pixelLine(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number): void {
  const midY = Math.round((y0 + y1) / 2)
  g.fillRect(Math.round(x0), Math.min(y0, midY), 1, Math.abs(midY - y0) + 1)
  g.fillRect(Math.min(x0, x1), midY, Math.abs(x1 - x0) + 1, 1)
  g.fillRect(Math.round(x1), Math.min(midY, y1), 1, Math.abs(y1 - midY) + 1)
}

export function nodeEffectLabel(node: MetaNode): string {
  return node.blurb
}

/** Crown Tree (still 02): riveted modal, drag-to-pan tree, detail footer clear of nodes. */
export function drawCrownTree(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return
  const ranks = save.data.ranks
  const crowns = save.data.crowns
  const f = modal(scene, root, ui, { x: 0, y: 0, w: LAYOUT.bufferW, h: LAYOUT.bufferH, title: COPY.crownTree, onClose: ctx.close, dim: 0 })
  root.add(scene.add.image(f.right - 96, f.y + 10, 'icons', 'icon_crown').setOrigin(0, 0))
  root.add(txt(scene, f.right - 76, f.y + 13, crowns.format(), 'bold'))
  const helperOn = crowns.toNumber() <= 0
  const treeTop = f.top + (helperOn ? 20 : 14)
  const treeH = f.h - (treeTop - f.y) - FOOTER_H - 8
  const treeLayer = scene.add.container(panX, panY)
  root.add(treeLayer)
  // No GeometryMask/BitmapMask: on this WebGL path a tree mask either blanks every
  // node or hides chip sprites. Pan is clamped; header and footer draw after the tree.

  const pos = layout({ ...f, top: treeTop })
  const maxTier = META_NODES.reduce((m, n) => (Number.isFinite(n.tier) ? Math.max(m, n.tier) : m), 0)
  const contentH = 18 + (maxTier + 1) * TIER_STEP + CHIP + 8
  const maxPanY = 0
  const minPanY = Math.min(0, treeH - contentH)
  if (!Number.isFinite(panY)) panY = 0
  if (!Number.isFinite(panX)) panX = 0
  panY = Math.max(minPanY, Math.min(maxPanY, panY))
  panX = Math.max(-40, Math.min(40, panX))
  treeLayer.setPosition(panX, panY)

  const g = scene.add.graphics()
  for (const node of META_NODES) {
    const to = pos.get(node.id)
    for (const req of node.requires) {
      const from = pos.get(req.id)
      if (!from || !to) continue
      const met = (ranks[req.id] ?? 0) >= req.rank
      g.fillStyle(met ? C.goldDark : C.parchShadow, 1)
      const y1 = from.y + CHIP + 3 + panY
      const y2 = to.y - 1 + panY
      if (Math.max(y1, y2) < treeTop || Math.min(y1, y2) > treeTop + treeH) continue
      pixelLine(g, from.x + CHIP / 2, from.y + CHIP + 3, to.x + CHIP / 2, to.y - 1)
    }
  }
  treeLayer.add(g)

  for (const [branch, xFrac] of [
    ['scepter', 0.17],
    ['bulwark', 0.5],
    ['treasury', 0.83],
  ] as const) {
    // Labels live above the chip column. Hide them once pan carries them into the header.
    if (treeTop - 2 + panY >= treeTop - 8) {
      treeLayer.add(txt(scene, f.x + f.w * xFrac, treeTop - 2, CROWN_BRANCH_LABEL[branch], 'bold', C.woodMid).setOrigin(0.5, 0))
    }
  }

  const buy = (node: MetaNode) => {
    const rank = ranks[node.id] ?? 0
    if (buyCrownNode(node.id)) {
      const p = pos.get(node.id)
      session.bus.emit('onPurchase', { kind: 'meta', id: node.id, cost: Big.from(node.costs[rank] ?? 0), level: rank + 1, x: p?.x ?? 0, y: p?.y ?? 0 })
    } else {
      session.bus.emit('onPurchaseDenied', { id: node.id, x: 0, y: 0 })
    }
    ctx.redraw()
  }

  // Pan hit-target first so later node controls sit above it in PointerUi.
  ui.add({
    x: f.left,
    y: treeTop,
    w: f.w - 24,
    h: treeH,
    silent: true,
    onDrag: (x, y) => {
      if (!dragOrigin) dragOrigin = { x, y, panX, panY }
      panX = Math.max(-40, Math.min(40, dragOrigin.panX + (x - dragOrigin.x)))
      panY = Math.max(minPanY, Math.min(maxPanY, dragOrigin.panY + (y - dragOrigin.y)))
      treeLayer.setPosition(panX, panY)
    },
    setDown: (down) => {
      if (!down) {
        dragOrigin = null
        ctx.redraw()
      }
    },
  })
  session.wheel = (dy) => {
    if (!Number.isFinite(dy)) return
    if (!Number.isFinite(panY)) panY = 0
    panY = Math.max(minPanY, Math.min(maxPanY, panY - dy * 0.35))
    treeLayer.setPosition(panX, panY)
    ctx.redraw()
  }

  for (const node of META_NODES) {
    const p = pos.get(node.id)
    if (!p) continue
    const screenX = p.x + panX
    const screenY = p.y + panY
    // Cull chips that have panned into the header or footer so WebGL needs no mask.
    if (screenY < treeTop || screenY >= treeTop + treeH) continue
    const rank = ranks[node.id] ?? 0
    const open = metaRequirementsMet(node, ranks)
    const maxed = rank >= node.maxRank
    const affordable = !maxed && open && crowns.gte(node.costs[rank] ?? Infinity)
    placeCrownChip(scene, treeLayer, p.x, p.y, crownIcon(node, scene), maxed ? 'gold' : open ? 'norm' : 'lock', !(open || rank > 0))
    treeLayer.add(scene.add.rectangle(p.x + 1, p.y + CHIP + 1, CHIP - 2, 2, C.parchShadow).setOrigin(0, 0))
    const fill = Math.round(((CHIP - 2) * rank) / node.maxRank)
    if (fill > 0) treeLayer.add(scene.add.rectangle(p.x + 1, p.y + CHIP + 1, fill, 2, maxed ? C.gold : C.woodMid).setOrigin(0, 0))
    if (affordable) treeLayer.add(scene.add.image(p.x + CHIP - 4, p.y - 2, 'ui_kit3', 'sparkle').setOrigin(0, 0))
    if (node.id === selected) {
      const ring = scene.add.graphics()
      ring.lineStyle(1, C.gold, 1).strokeRect(p.x - 1.5, p.y - 1.5, CHIP + 3, CHIP + 3)
      treeLayer.add(ring)
    }
    if (screenY + CHIP > treeTop && screenY < treeTop + treeH) {
      const a11y = [
        node.name,
        maxed ? 'fully upgraded' : open ? `rank ${rank} of ${node.maxRank}` : 'locked',
        affordable ? `buy for ${node.costs[rank]} crowns` : open && !maxed ? 'cannot afford' : null,
      ]
        .filter(Boolean)
        .join(', ')
      ui.add({
        x: screenX - 2,
        y: screenY - 2,
        w: CHIP + 4,
        h: CHIP + 6,
        label: a11y,
        onPress: () => {
          if (selected === node.id) buy(node)
          else {
            selected = node.id
            ctx.redraw()
          }
        },
      })
    }
  }

  // Cover pan overflow without a WebGL mask: header and footer bands sit above the tree.
  // End above branch labels (drawn at treeTop - 2) so Scepter/Bulwark/Treasury stay readable.
  root.add(scene.add.rectangle(f.x + 4, f.y + 4, f.w - 8, Math.max(1, treeTop - f.y - 8), C.parchLight).setOrigin(0, 0))
  root.add(txt(scene, f.x + 12, f.y + 8, COPY.crownTree, 'title'))
  root.add(scene.add.image(f.right - 96, f.y + 10, 'icons', 'icon_crown').setOrigin(0, 0))
  root.add(txt(scene, f.right - 76, f.y + 13, crowns.format(), 'bold'))
  closeButton(scene, root, ui, f.x + f.w - 22, f.y + 8, ctx.close)
  divider(scene, root, f.x + 10, f.y + 28, f.w - 20)
  if (helperOn) {
    root.add(
      txt(
        scene,
        f.x + f.w / 2,
        f.top + 2,
        'Clear waves to earn Crowns, then buy lasting power here.',
        'body',
        C.woodMid,
      ).setOrigin(0.5, 0),
    )
  }
  root.add(scene.add.rectangle(f.left - 4, f.y + f.h - FOOTER_H - 4, f.w - 16, FOOTER_H + 4, C.parchLight).setOrigin(0, 0))
  root.add(txt(scene, f.left, treeTop + treeH - 12, 'Drag or scroll to pan', 'body', C.woodMid))

  // Detail footer — reserved band so nodes never cover this text.
  const node = META_NODES.find((n) => n.id === selected) ?? META_NODES[0]
  const status = inspectCrownNode(node.id, ranks, crowns)
  const dy = f.y + f.h - FOOTER_H
  divider(scene, root, f.left, dy, f.w - 24)
  placeCrownChip(scene, root, f.left, dy + 8, crownIcon(node, scene), status.maxed ? 'gold' : status.open ? 'norm' : 'lock')
  root.add(txt(scene, f.left + 30, dy + 8, status.name, 'bold'))
  const pw = pips(scene, root, f.left + 30, dy + 24, status.pipsFilled, status.pipsTotal, Math.min(10, status.pipsTotal))
  root.add(txt(scene, f.left + 32 + pw, dy + 22, status.levelLabel, 'body', C.woodMid))
  root.add(txt(scene, f.left + 200, dy + 8, status.effectText, 'body').setMaxWidth(f.w - 24 - 200 - 110))
  if (status.requirementLine) {
    root.add(txt(scene, f.left + 200, dy + 34, status.requirementLine, 'body', C.warn).setMaxWidth(f.w - 24 - 200 - 110))
  }
  const locked = status.locked
  const variant = status.maxed ? 'brown' : locked || !status.affordable ? 'grey' : 'gold'
  new Btn(scene, root, ui, f.right - 100, dy + 12, 100, LAYOUT.btn.secondaryH, {
    label: status.buttonLabel,
    icon: status.maxed ? null : locked || status.buttonLabel === COPY.locked ? I.lock : I.crown,
    variant,
    onPress: status.maxed ? undefined : () => buy(node),
  })
  root.add(txt(scene, f.right - 50, dy + 40, status.hint, 'body', locked ? C.warn : C.woodMid).setOrigin(0.5, 0))
}
