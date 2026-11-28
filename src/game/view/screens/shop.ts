import { crownsFor } from '../../balance'
import { ENVIRONMENTAL_EFFECTS, type EnvironmentalEffectDef } from '../../data/environment'
import { CASTLE_UPGRADES, TAP_UPGRADES, upgradeRequirementsMet, type UpgradeDef } from '../../data/upgrades'
import { RELICS } from '../../data/relics'
import { session } from '../../session'
import type { RunSim } from '../../sim/sim'
import { Btn, C, I, modal, row, ROW_H, scrollList, statCell, txt, type BtnVariant } from '../kit3'
import { iconForEffects, nextGain, shortEffect } from '../labels'
import type { ScreenCtx } from './common'

export type ShopTab = 'tap' | 'castle' | 'env' | 'stats'

export const SHOP_TABS: Array<{ id: ShopTab; icon: typeof I.sword; title: string }> = [
  { id: 'tap', icon: I.sword, title: 'Tap' },
  { id: 'castle', icon: I.shield, title: 'Castle' },
  { id: 'env', icon: I.weather, title: 'Environment' },
  { id: 'stats', icon: I.crown, title: 'Crowns' },
]

function reqLabel(def: UpgradeDef, sim: RunSim): string | null {
  const missing = def.prereqs.find((r) => sim.level(r.id) < r.level)
  if (!missing) return null
  const name = [...TAP_UPGRADES, ...CASTLE_UPGRADES].find((u) => u.id === missing.id)?.name ?? missing.id
  return `${name.split(' ')[0]} ${missing.level}`
}

function upgradeRows(sim: RunSim, list: UpgradeDef[]) {
  const affordable = list.filter((u) => {
    const cost = sim.cost(u.id)
    return cost && sim.gold.gte(cost) && upgradeRequirementsMet(u, levelsOf(sim, list))
  })
  const cheapest = affordable.sort((a, b) => (sim.cost(a.id)!.lt(sim.cost(b.id)!) ? -1 : 1))[0]?.id
  return list.map((u) => {
    const level = sim.level(u.id)
    const cost = sim.cost(u.id)
    const maxed = !cost
    const req = reqLabel(u, sim)
    const canPay = Boolean(cost && sim.gold.gte(cost))
    const variant: BtnVariant = maxed ? 'brown' : req || !canPay ? 'grey' : u.id === cheapest ? 'gold' : 'brown'
    return { u, level, cost, maxed, req, variant }
  })
}

function levelsOf(sim: RunSim, list: UpgradeDef[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const u of [...TAP_UPGRADES, ...CASTLE_UPGRADES, ...list]) out[u.id] = sim.level(u.id)
  return out
}

/** Between-wave shop: tabbed parchment modal (Tap / Castle / Environment / Crowns), rows with pips + price buttons. */
export function drawShop(
  ctx: ScreenCtx,
  o: { tab: ShopTab; setTab: (t: ShopTab) => void; openTavern: () => void; openLab: () => void; openRelics: () => void },
): void {
  const { scene, root, ui } = ctx
  const sim = ctx.sim
  if (!sim) return
  const meta = SHOP_TABS.find((t) => t.id === o.tab) ?? SHOP_TABS[0]
  const f = modal(scene, root, ui, {
    y: 46,
    w: 470,
    h: 268,
    title: meta.title === 'Crowns' ? 'Run Stats' : `${meta.title} Upgrades`.replace('Environment Upgrades', 'Environment'),
    tabs: SHOP_TABS.map((t) => ({ id: t.id, icon: t.icon })),
    activeTab: o.tab,
    onTab: (id) => o.setTab(id as ShopTab),
    dim: 0.25,
  })
  // Top info row: wave flag, kills, (gems), gold total right-aligned
  const iy = f.top - 2
  root.add(scene.add.image(f.left, iy, 'icons', 'icon_wave_flag').setOrigin(0, 0))
  root.add(txt(scene, f.left + 18, iy + 3, `Wave ${sim.wave} cleared`, 'bold'))
  root.add(scene.add.image(f.left + 150, iy, 'icons', 'icon_skull').setOrigin(0, 0))
  root.add(txt(scene, f.left + 168, iy + 3, `${sim.kills}`, 'bold'))
  if (o.tab === 'env') {
    root.add(scene.add.image(f.left + 230, iy, 'ui_kit3', 'icon_gem').setOrigin(0, 0))
    root.add(txt(scene, f.left + 248, iy + 3, `${sim.gems} gems`, 'bold'))
  }
  const goldLabel = txt(scene, f.right, iy + 3, sim.gold.format(), 'bold').setOrigin(1, 0)
  root.add(goldLabel)
  root.add(scene.add.image(goldLabel.x - goldLabel.width - 18, iy, 'icons', 'icon_gold').setOrigin(0, 0))

  const listY = f.top + 18
  const listW = f.w - 34
  const visibleRows = 5
  if (o.tab === 'tap' || o.tab === 'castle') {
    const list = o.tab === 'tap' ? TAP_UPGRADES : CASTLE_UPGRADES
    const rows = upgradeRows(sim, list)
    scrollList(scene, root, ui, {
      id: `shop-${o.tab}`,
      x: f.left,
      y: listY,
      w: listW,
      h: ROW_H * visibleRows,
      rowH: ROW_H,
      count: rows.length,
      render: (i, y, c) => {
        const r = rows[i]
        row(scene, c, ui, f.left, y, listW, {
          icon: iconForEffects(r.u.effects),
          name: r.u.name,
          level: r.level,
          max: r.u.maxLevel,
          effect: nextGain(r.u.effects[0], r.level, r.maxed),
          badge: r.req ? `Need ${r.req}` : undefined,
          tile: r.maxed ? 'gold' : r.req ? 'lock' : 'norm',
          price: { text: r.maxed ? 'Max' : r.cost!.format(), icon: r.maxed ? null : r.req ? I.lock : I.gold, variant: r.variant },
          onBuy: () => {
            sim.buy(r.u.id, f.right - 37, y + 15)
            ctx.redraw()
          },
        })
      },
    })
  } else if (o.tab === 'env') {
    drawEnvTab(ctx, sim, f.left, listY, listW, visibleRows)
  } else {
    drawRunStats(ctx, sim, f.left, listY)
  }

  // Bottom row: tavern / lab / relics, wide Next wave
  const by = f.y + f.h - 30
  const relicCount = sim.relics.reduce((n, r) => n + r.stacks, 0)
  new Btn(scene, root, ui, f.left, by, 74, 22, { label: 'Tavern', icon: I.mug, onPress: o.openTavern })
  new Btn(scene, root, ui, f.left + 78, by, 60, 22, { label: 'Lab', icon: I.flask, onPress: o.openLab })
  new Btn(scene, root, ui, f.left + 142, by, 92, 22, { label: `Relics ${relicCount}`, icon: I.chest, onPress: o.openRelics })
  new Btn(scene, root, ui, f.right - 200, by, 200, 22, {
    label: `Next wave ${sim.wave + 1}`,
    icon: I.flag,
    variant: 'gold',
    onPress: () => sim.beginNextWave(),
  })
}

function envLabel(def: EnvironmentalEffectDef): string {
  return def.effects
    .slice(0, 2)
    .map((e) => shortEffect(e.kind, e.amount))
    .join(' ')
}

function drawEnvTab(ctx: ScreenCtx, sim: RunSim, x: number, y: number, w: number, visible: number): void {
  const { scene, root, ui } = ctx
  const offer = sim.envOffer()
  const owned = ENVIRONMENTAL_EFFECTS.filter((e) => sim.envLevel(e.id) > 0 && !offer.offered.some((o) => o.id === e.id))
  const list = [...offer.offered, ...owned]
  const locked = offer.block === 0
  root.add(
    txt(
      scene,
      x,
      y + ROW_H * visible + 2,
      locked ? `Gems drop every 5th wave and from bosses. First weather offer after wave ${offer.nextAt}.` : `New offer after wave ${offer.nextAt}. Effects last this run.`,
      'body',
      C.woodMid,
    ),
  )
  scrollList(scene, root, ui, {
    id: 'shop-env',
    x,
    y,
    w,
    h: ROW_H * visible,
    rowH: ROW_H,
    count: list.length,
    render: (i, ry, c) => {
      const def = list[i]
      const level = sim.envLevel(def.id)
      const cost = sim.envCost(def.id)
      const maxed = cost === null
      const canPay = cost !== null && sim.gems >= cost
      row(scene, c, ui, x, ry, w, {
        icon: iconForEffects(def.effects),
        name: def.name,
        level,
        max: def.maxLevel,
        effect: envLabel(def),
        badge: locked ? `Wave ${offer.nextAt}` : undefined,
        tile: maxed ? 'gold' : locked ? 'lock' : 'norm',
        price: { text: maxed ? 'Max' : String(cost), icon: maxed ? null : locked ? I.lock : I.gem, variant: maxed ? 'brown' : locked || !canPay ? 'grey' : 'gold' },
        onBuy: () => {
          sim.buyEnv(def.id, x + w - 37, ry + 15)
          ctx.redraw()
        },
      })
    },
  })
}

function drawRunStats(ctx: ScreenCtx, sim: RunSim, x: number, y: number): void {
  const { scene, root } = ctx
  const s = sim.stats
  const crowns = crownsFor({ clearedWaves: sim.highestCleared, bosses: sim.bossKills, crownMult: s.crownMult })
  const cells: Array<[typeof I.sword, string, string]> = [
    [I.sword, 'Tap Damage', s.tapDamage.format()],
    [I.crit, 'Crit Chance', `${Math.round(s.critChance * 1000) / 10}% x${Math.round(s.critMult * 100) / 100}`],
    [I.autotap, 'Auto-Tap /sec', `${Math.round(s.autoTapRate * 100) / 100}`],
    [I.gold, 'Gold Multiplier', `x${Math.round(s.goldMult * 100) / 100}`],
    [I.heart, 'Castle HP', `${sim.castleHp.format()}/${s.maxHp.format()}`],
    [I.shield, 'Armor', `${Math.round(s.armor * 100)}%`],
    [I.tower, 'Tower DPS', `${Math.round(s.towerDps * 10) / 10}`],
    [I.crown, 'Crowns if you fall', crowns.format()],
  ]
  cells.forEach(([icon, label, value], i) => statCell(scene, root, x + (i % 2) * 220, y + Math.floor(i / 2) * 34, icon, label, value))
  const relics = sim.relics.reduce((n, r) => n + r.stacks, 0)
  root.add(txt(scene, x, y + 4 * 34 + 2, `Relics held: ${relics} (${session.save?.data.discoveredRelics.length ?? 0}/${RELICS.length} found). Crowns are spent in the Crown Tree between runs.`, 'body', C.woodMid).setMaxWidth(430))
}
