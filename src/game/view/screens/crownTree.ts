import type Phaser from 'phaser'
import { COPY } from '../../../modules/copy'
import { buyCrownNode, CROWN_BRANCH_LABEL, inspectCrownNode } from '../../../modules/crownTree'
import { META_NODES, metaRequirementsMet, type MetaNode } from '../../data/meta'
import { Big } from '../../num/Big'
import { session } from '../../session'
import { Btn, C, divider, I, icon, modal, nine, pips, txt, type IconRef } from '../kit3'
import { iconForEffects } from '../labels'
import { LAYOUT } from '../theme'
import type { ScreenCtx } from './common'

let selected = 'cr_royal_seal'

const CHIP = LAYOUT.crownChip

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

/** Art 24×24 chips already carry a frame — draw them raw; kit fallbacks keep iconTile. */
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
    const key = `${node.branch}:${node.tier}`
    groups.set(key, [...(groups.get(key) ?? []), node])
  }
  const out = new Map<string, { x: number; y: number }>()
  for (const [key, nodes] of groups) {
    const [branch, tierStr] = key.split(':')
    const tier = Number(tierStr)
    const step = CHIP + 14
    const total = nodes.length * step - 14
    const cx = colX[branch] ?? f.x + f.w / 2
    nodes.forEach((node, i) => out.set(node.id, { x: Math.round(cx - total / 2 + i * step), y: f.top + 8 + tier * 35 }))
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

/** Crown Tree (still 02): riveted modal, 24px chips, Logic inspectCrownNode footer. */
export function drawCrownTree(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return
  const ranks = save.data.ranks
  const crowns = save.data.crowns
  const f = modal(scene, root, ui, { x: 0, y: 0, w: LAYOUT.bufferW, h: LAYOUT.bufferH, title: COPY.crownTree, onClose: ctx.close, dim: 0 })
  // Art notes: parchment/HUD chrome stays Code-owned (kit modal rivets). Skip oversized still chrome slices.
  root.add(scene.add.image(f.right - 96, f.y + 10, 'icons', 'icon_crown').setOrigin(0, 0))
  root.add(txt(scene, f.right - 76, f.y + 13, crowns.format(), 'bold'))
  if (crowns.toNumber() <= 0) {
    root.add(
      txt(
        scene,
        f.x + f.w / 2,
        f.top + 12,
        'Clear waves to earn Crowns, then buy lasting power here.',
        'body',
        C.woodMid,
      ).setOrigin(0.5, 0),
    )
  }
  const pos = layout(f)
  const g = scene.add.graphics()
  for (const node of META_NODES) {
    const to = pos.get(node.id)
    for (const req of node.requires) {
      const from = pos.get(req.id)
      if (!from || !to) continue
      const met = (ranks[req.id] ?? 0) >= req.rank
      g.fillStyle(met ? C.goldDark : C.parchShadow, 1)
      pixelLine(g, from.x + CHIP / 2, from.y + CHIP + 3, to.x + CHIP / 2, to.y - 1)
    }
  }
  root.add(g)
  for (const [branch, xFrac] of [
    ['scepter', 0.17],
    ['bulwark', 0.5],
    ['treasury', 0.83],
  ] as const) {
    root.add(txt(scene, f.x + f.w * xFrac, f.top - 2, CROWN_BRANCH_LABEL[branch], 'bold', C.woodMid).setOrigin(0.5, 0))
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

  for (const node of META_NODES) {
    const p = pos.get(node.id)
    if (!p) continue
    const rank = ranks[node.id] ?? 0
    const open = metaRequirementsMet(node, ranks)
    const maxed = rank >= node.maxRank
    const affordable = !maxed && open && crowns.gte(node.costs[rank] ?? Infinity)
    placeCrownChip(scene, root, p.x, p.y, crownIcon(node, scene), maxed ? 'gold' : open ? 'norm' : 'lock', !(open || rank > 0))
    root.add(scene.add.rectangle(p.x + 1, p.y + CHIP + 1, CHIP - 2, 2, C.parchShadow).setOrigin(0, 0))
    const fill = Math.round(((CHIP - 2) * rank) / node.maxRank)
    if (fill > 0) root.add(scene.add.rectangle(p.x + 1, p.y + CHIP + 1, fill, 2, maxed ? C.gold : C.woodMid).setOrigin(0, 0))
    if (affordable) root.add(scene.add.image(p.x + CHIP - 4, p.y - 2, 'ui_kit3', 'sparkle').setOrigin(0, 0))
    if (node.id === selected) {
      const ring = scene.add.graphics()
      ring.lineStyle(1, C.gold, 1).strokeRect(p.x - 1.5, p.y - 1.5, CHIP + 3, CHIP + 3)
      root.add(ring)
    }
    const a11y = [
      node.name,
      maxed ? 'fully upgraded' : open ? `rank ${rank} of ${node.maxRank}` : 'locked',
      affordable ? `buy for ${node.costs[rank]} crowns` : open && !maxed ? 'cannot afford' : null,
    ]
      .filter(Boolean)
      .join(', ')
    ui.add({
      x: p.x - 2,
      y: p.y - 2,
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

  // Detail footer from Logic inspectCrownNode: icon + levelLabel/pips, Needs… (C.warn), Locked grey+lock
  const node = META_NODES.find((n) => n.id === selected) ?? META_NODES[0]
  const status = inspectCrownNode(node.id, ranks, crowns)
  const dy = f.y + f.h - 68
  divider(scene, root, f.left, dy, f.w - 24)
  placeCrownChip(scene, root, f.left, dy + 8, crownIcon(node, scene), status.maxed ? 'gold' : status.open ? 'norm' : 'lock')
  root.add(txt(scene, f.left + 30, dy + 8, status.name, 'bold'))
  const pw = pips(scene, root, f.left + 30, dy + 24, status.pipsFilled, status.pipsTotal, Math.min(10, status.pipsTotal))
  root.add(txt(scene, f.left + 32 + pw, dy + 22, status.levelLabel, 'body', C.woodMid))
  root.add(txt(scene, f.left + 200, dy + 8, status.effectText, 'body').setMaxWidth(f.w - 24 - 200 - 110))
  if (status.requirementLine) {
    root.add(txt(scene, f.left + 200, dy + 34, status.requirementLine, 'body', C.warn).setMaxWidth(f.w - 24 - 200 - 110))
  }
  // Still/Design: Locked = grey + lock + Logic `buttonLabel` ("Locked"); open shows crown cost.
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
