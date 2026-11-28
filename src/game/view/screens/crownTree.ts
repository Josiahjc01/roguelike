import type Phaser from 'phaser'
import { META_NODES, metaRequirementsMet, type MetaNode } from '../../data/meta'
import { Big } from '../../num/Big'
import { session } from '../../session'
import { Btn, C, divider, I, iconTile, modal, pips, txt } from '../kit3'
import { iconForEffects, shortEffect } from '../labels'
import type { ScreenCtx } from './common'

let selected = 'cr_royal_seal'

const CHIP = 22

function layout(f: { x: number; w: number; top: number }): Map<string, { x: number; y: number }> {
  const colX: Record<string, number> = { scepter: f.x + f.w * 0.18, bulwark: f.x + f.w * 0.5, treasury: f.x + f.w * 0.82, root: f.x + f.w * 0.5, capstone: f.x + f.w * 0.5 }
  const groups = new Map<string, MetaNode[]>()
  for (const node of META_NODES) {
    const key = `${node.branch}:${node.tier}`
    groups.set(key, [...(groups.get(key) ?? []), node])
  }
  const out = new Map<string, { x: number; y: number }>()
  for (const [key, nodes] of groups) {
    const [branch, tierStr] = key.split(':')
    const tier = Number(tierStr)
    const step = CHIP + 8
    const total = nodes.length * step - 8
    const cx = colX[branch] ?? f.x + f.w / 2
    nodes.forEach((node, i) => out.set(node.id, { x: Math.round(cx - total / 2 + i * step), y: f.top + 6 + tier * 30 }))
  }
  return out
}

function pixelLine(g: Phaser.GameObjects.Graphics, x0: number, y0: number, x1: number, y1: number): void {
  // Orthogonal "elbow" connector: down, across, down (reads cleaner at 1px than a diagonal).
  const midY = Math.round((y0 + y1) / 2)
  g.fillRect(Math.round(x0), Math.min(y0, midY), 1, Math.abs(midY - y0) + 1)
  g.fillRect(Math.min(x0, x1), midY, Math.abs(x1 - x0) + 1, 1)
  g.fillRect(Math.round(x1), Math.min(midY, y1), 1, Math.abs(y1 - midY) + 1)
}

export function nodeEffectLabel(node: MetaNode): string {
  const e = node.effects[0]
  return e ? shortEffect(e.kind, e.amount) : ''
}

/** Crown Tree: three branches (Scepter, Bulwark, Treasury) from the Royal Seal down to the Crown of Ages. */
export function drawCrownTree(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save
  if (!save) return
  const ranks = save.data.ranks
  const crowns = save.data.crowns
  const f = modal(scene, root, ui, { y: 18, w: 600, h: 330, title: 'Crown Tree', onClose: ctx.close })
  root.add(scene.add.image(f.right - 96, f.y + 10, 'icons', 'icon_crown').setOrigin(0, 0))
  root.add(txt(scene, f.right - 76, f.y + 13, crowns.format(), 'bold'))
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
  for (const [label, branch] of [['Scepter', 'scepter'], ['Treasury', 'treasury']] as const) {
    const first = META_NODES.find((n) => n.branch === branch && n.tier === 1)
    const p = first ? pos.get(first.id) : null
    if (p) root.add(txt(scene, branch === 'scepter' ? f.x + f.w * 0.18 : f.x + f.w * 0.82, f.top + 8, label, 'bold', C.woodMid).setOrigin(0.5, 0))
  }
  const rootPos = pos.get('cr_royal_seal')
  if (rootPos) root.add(txt(scene, rootPos.x + CHIP + 8, rootPos.y + 6, 'Bulwark', 'bold', C.woodMid))

  const buy = (node: MetaNode) => {
    const rank = ranks[node.id] ?? 0
    if (save.buyMeta(node.id)) {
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
    iconTile(scene, root, p.x, p.y, iconForEffects(node.effects), maxed ? 'gold' : open ? 'norm' : 'lock', CHIP, open || rank > 0 ? undefined : 0x8a7a66)
    // rank bar under the chip
    root.add(scene.add.rectangle(p.x + 1, p.y + CHIP + 1, CHIP - 2, 2, C.parchShadow).setOrigin(0, 0))
    const fill = Math.round(((CHIP - 2) * rank) / node.maxRank)
    if (fill > 0) root.add(scene.add.rectangle(p.x + 1, p.y + CHIP + 1, fill, 2, maxed ? C.gold : C.woodMid).setOrigin(0, 0))
    if (affordable) root.add(scene.add.image(p.x + CHIP - 4, p.y - 2, 'ui_kit3', 'sparkle').setOrigin(0, 0))
    if (node.id === selected) {
      const ring = scene.add.graphics()
      ring.lineStyle(1, C.gold, 1).strokeRect(p.x - 1.5, p.y - 1.5, CHIP + 3, CHIP + 3)
      root.add(ring)
    }
    ui.add({
      x: p.x - 2,
      y: p.y - 2,
      w: CHIP + 4,
      h: CHIP + 6,
      onPress: () => {
        if (selected === node.id) buy(node)
        else {
          selected = node.id
          ctx.redraw()
        }
      },
    })
  }

  // Detail pane for the selected node
  const node = META_NODES.find((n) => n.id === selected) ?? META_NODES[0]
  const rank = ranks[node.id] ?? 0
  const maxed = rank >= node.maxRank
  const open = metaRequirementsMet(node, ranks)
  const cost = node.costs[rank] ?? 0
  const dy = f.y + f.h - 62
  divider(scene, root, f.left, dy, f.w - 24)
  iconTile(scene, root, f.left, dy + 8, iconForEffects(node.effects), maxed ? 'gold' : open ? 'norm' : 'lock', 24)
  const name = txt(scene, f.left + 30, dy + 7, node.name, 'bold')
  root.add(name)
  root.add(scene.add.rectangle(f.left + 30, dy + 19, name.width, 1, C.woodLight).setOrigin(0, 0))
  const pw = pips(scene, root, f.left + 30, dy + 23, rank, node.maxRank)
  root.add(txt(scene, f.left + 32 + pw, dy + 21, `${rank}/${node.maxRank}`, 'body', C.woodMid))
  root.add(txt(scene, f.left + 200, dy + 7, node.blurb, 'body').setMaxWidth(f.w - 24 - 200 - 110))
  const reqText = node.requires.map((r) => `${META_NODES.find((n) => n.id === r.id)?.name ?? r.id} ${r.rank}`).join(', ')
  if (!open) root.add(txt(scene, f.left + 200, dy + 33, `Needs ${reqText}`, 'body', C.rust).setMaxWidth(f.w - 24 - 200 - 110))
  const variant = maxed ? 'gold' : !open ? 'grey' : crowns.gte(cost) ? 'gold' : 'grey'
  new Btn(scene, root, ui, f.right - 100, dy + 10, 100, 22, {
    label: maxed ? 'Max' : open ? Big.from(cost).format() : 'Locked',
    icon: maxed ? null : open ? I.crown : I.lock,
    variant,
    onPress: () => buy(node),
  })
  const short = Big.from(cost).minus(crowns)
  const hint = maxed
    ? 'Fully upgraded'
    : !open
      ? 'Buy the parent node first'
      : crowns.gte(cost)
        ? 'Tap the node again'
        : `${short.format()} more crowns`
  root.add(txt(scene, f.right - 50, dy + 37, hint, 'body', !open && !maxed ? C.rust : C.woodMid).setOrigin(0.5, 0))
}
