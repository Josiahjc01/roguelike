import {
  doctrineAvailableAtWave,
  doctrineById,
  doctrinesAvailableAtWave,
} from '../../../modules/buildIdentity'
import { biomeCombatRule } from '../../../modules/biomeRules'
import { ascensionBlocksDoctrines } from '../../../modules/ascension'
import { activeHubSynergies } from '../../../modules/hubSynergies'
import { crownsFor } from '../../balance'
import { ENVIRONMENTAL_EFFECTS, type EnvironmentalEffectDef } from '../../data/environment'
import { nextThreatScout } from '../../data/scout'
import { CASTLE_UPGRADES, TAP_UPGRADES, upgradeNodeCost, upgradeRequirementsMet, type UpgradeDef } from '../../data/upgrades'
import { RELIC_SETS, heldSetPieceCount, RELICS } from '../../data/relics'
import { session } from '../../session'
import type { RunSim } from '../../sim/sim'
import { Big } from '../../num/Big'
import { Btn, C, I, modal, row, ROW_H, scrollList, statCell, txt, type BtnVariant } from '../kit3'
import { iconForEffects, iconForUpgrade, nextGain, shortEffect } from '../labels'
import type { ScreenCtx } from './common'

/** Preview which doctrine trade-off the player is considering before they commit. */
let doctrineHoverId: string | null = null

export type ShopTab = 'tap' | 'castle' | 'env' | 'stats'
type BuyMode = 1 | 5 | 'max'
let buyMode: BuyMode = 1

function bulkQuote(sim: RunSim, u: UpgradeDef, mode: BuyMode): { count: number; totalCost: Big | null } {
  const maxRem = u.maxLevel - sim.level(u.id)
  if (maxRem <= 0) return { count: 0, totalCost: null }
  if (mode === 1) {
    const c = sim.cost(u.id)
    return { count: c ? 1 : 0, totalCost: c }
  }
  const limit = mode === 5 ? Math.min(5, maxRem) : maxRem
  let level = sim.level(u.id)
  let total = Big.zero
  let count = 0
  while (count < limit) {
    const next = upgradeNodeCost(u, level, sim.stats.costReduction)
    if (count > 0 && total.plus(next).gt(sim.gold)) break
    if (mode === 'max' && total.plus(next).gt(sim.gold)) break
    total = total.plus(next)
    level += 1
    count += 1
  }
  if (count === 0) {
    const c = sim.cost(u.id)
    return { count: 1, totalCost: c }
  }
  return { count, totalCost: total }
}

/** Roadmap Phase 2 build-identity cues from owned upgrades. */
function buildLean(sim: RunSim): string | null {
  const crit =
    sim.level('tap_lucky_clover') + sim.level('tap_gnome_hammer') + sim.level('tap_giants_bane')
  const briar =
    sim.level('cas_moat') + sim.level('cas_bramble_moat') + (sim.stats.zoneSlow > 0 ? 1 : 0) + (sim.stats.moatDps > 0 ? 1 : 0)
  const gate = sim.level('cas_stone_walls') + sim.level('cas_shingles') + sim.level('cas_masons') + sim.level('cas_mortar')
  const horn = sim.level('tap_war_horn') + (sim.stats.hornPower > 0 || sim.stats.hornDuration > 0 || sim.stats.hornCooldown > 0 ? 1 : 0)
  const scored: Array<[string, number]> = [
    ['Crit lean', crit],
    ['Briar lean', briar],
    ['Gate lean', gate],
    ['Horn lean', horn],
  ]
  scored.sort((a, b) => b[1] - a[1])
  if (scored[0][1] < 2) return null
  if (scored[0][1] === scored[1][1] && scored[1][1] >= 2) return `${scored[0][0]} + ${scored[1][0]}`
  return scored[0][0]
}

export const SHOP_TABS: Array<{ id: ShopTab; icon: typeof I.sword; title: string; short: string }> = [
  { id: 'tap', icon: I.sword, title: 'Tap', short: 'Tap' },
  { id: 'castle', icon: I.shield, title: 'Castle', short: 'Castle' },
  { id: 'env', icon: I.weather, title: 'Environment', short: 'Env' },
  { id: 'stats', icon: I.crown, title: 'Stats', short: 'Info' },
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
    title: meta.id === 'stats' ? 'Run Stats' : meta.id === 'env' ? 'Environment' : `${meta.title} Upgrades`,
    tabs: SHOP_TABS.map((t) => ({ id: t.id, icon: t.icon, label: t.short })),
    activeTab: o.tab,
    onTab: (id) => o.setTab(id as ShopTab),
    dim: 0.25,
  })
  // Top info row: wave flag, kills, (gems), gold total right-aligned
  const iy = f.top - 2
  root.add(scene.add.image(f.left, iy, 'icons', 'icon_wave_flag').setOrigin(0, 0))
  root.add(txt(scene, f.left + 18, iy + 3, `After wave ${sim.wave}`, 'bold'))
  root.add(scene.add.image(f.left + 150, iy, 'icons', 'icon_skull').setOrigin(0, 0))
  root.add(txt(scene, f.left + 168, iy + 3, `${sim.kills}`, 'bold'))
  if (o.tab === 'env') {
    root.add(scene.add.image(f.left + 230, iy, 'ui_kit3', 'icon_gem').setOrigin(0, 0))
    root.add(txt(scene, f.left + 248, iy + 3, `${sim.gems} gems`, 'bold'))
  }
  const goldLabel = txt(scene, f.right, iy + 3, sim.gold.format(), 'bold').setOrigin(1, 0)
  root.add(goldLabel)
  root.add(scene.add.image(goldLabel.x - goldLabel.width - 18, iy, 'icons', 'icon_gold').setOrigin(0, 0))
  if (o.tab === 'tap' || o.tab === 'castle') {
    const modes: BuyMode[] = [1, 5, 'max']
    const nextMode = modes[(modes.indexOf(buyMode) + 1) % modes.length]
    new Btn(scene, root, ui, f.left + 218, iy - 1, 58, 16, {
      label: buyMode === 'max' ? 'Qty Max' : `Qty ×${buyMode}`,
      variant: buyMode === 1 ? 'brown' : 'gold',
      a11y: 'Cycle bulk buy quantity',
      onPress: () => {
        buyMode = nextMode
        ctx.redraw()
      },
    })
  }

  let listY = f.top + 18
  const listW = f.w - 34
  let visibleRows = 5
  const doctrinesOpen =
    (o.tab === 'tap' || o.tab === 'castle') &&
    doctrineAvailableAtWave(sim.wave) &&
    !ascensionBlocksDoctrines(sim.ascensionMods ?? [])
  const availableDoctrines = doctrinesOpen ? doctrinesAvailableAtWave(sim.wave) : []
  if (doctrinesOpen) {
    if (sim.doctrine === null) {
      root.add(txt(scene, f.left, listY, 'Choose Build Doctrine (exclusive this run):', 'bold', C.rust))
      const cols = Math.min(2, availableDoctrines.length)
      const bw = cols === 1 ? 200 : Math.floor((listW - 6) / cols)
      if (doctrineHoverId && !availableDoctrines.some((d) => d.id === doctrineHoverId)) {
        doctrineHoverId = null
      }
      availableDoctrines.forEach((doc, idx) => {
        const col = idx % cols
        const rowIdx = Math.floor(idx / cols)
        const selected = doctrineHoverId === doc.id
        new Btn(scene, root, ui, f.left + col * (bw + 6), listY + 13 + rowIdx * 20, bw, 18, {
          label: selected ? `Lock ${doc.name}` : doc.name,
          variant: selected ? 'gold' : 'brown',
          a11y: doc.blurb,
          onPress: () => {
            if (doctrineHoverId === doc.id) {
              if (sim.chooseDoctrine(doc.id)) doctrineHoverId = null
              ctx.redraw()
              return
            }
            doctrineHoverId = doc.id
            ctx.redraw()
          },
        })
      })
      const rowsUsed = Math.max(1, Math.ceil(availableDoctrines.length / Math.max(1, cols)))
      const preview = doctrineById(doctrineHoverId)
      const previewY = listY + 13 + rowsUsed * 20 + 2
      root.add(
        txt(
          scene,
          f.left,
          previewY,
          preview ? `${preview.tagline} — ${preview.blurb}` : 'Tap a doctrine to preview; Lock to commit.',
          'body',
          C.woodMid,
        ).setMaxWidth(listW),
      )
      listY = previewY + 12
      visibleRows = Math.max(2, 5 - rowsUsed)
    } else {
      const chosen = doctrineById(sim.doctrine)
      if (chosen) {
        root.add(
          txt(scene, f.left, listY, `Doctrine: ${chosen.name} — ${chosen.tagline}`, 'bold', C.woodDark).setMaxWidth(listW),
        )
        listY += 14
      }
    }
  }
  if (o.tab === 'env') {
    const bRule = biomeCombatRule(sim.wave, sim.envRanks)
    const synTxt = bRule.synergyActive ? ` [Synergy ON: ${bRule.synergyBlurb}]` : ''
    root.add(txt(scene, f.left, listY, `${bRule.name}: ${bRule.blurb}${synTxt}`, 'body', bRule.synergyActive ? C.rust : C.woodMid).setMaxWidth(listW))
    listY += 16
    const hubs = activeHubSynergies({
      researchRanks: sim.researchRanks,
      envRanks: sim.envRanks,
      tavernSpy: sim.tavernSpyState,
      tavernHasLoan: sim.tavernDebt.gt(0),
      tavernGambles: sim.tavernGamblesThisVisit,
    })
    if (hubs.length > 0) {
      root.add(
        txt(
          scene,
          f.left,
          listY,
          `Hub synergies: ${hubs.map((h) => h.name).join(' · ')}`,
          'body',
          C.rust,
        ).setMaxWidth(listW),
      )
      listY += 14
    }
  }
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
        const quote = r.maxed ? { count: 0, totalCost: null } : bulkQuote(sim, r.u, buyMode)
        const priceText = r.maxed
          ? 'Max'
          : quote.count > 1
            ? `${quote.count}× ${quote.totalCost!.format()}`
            : quote.totalCost!.format()
        const canPayBulk = Boolean(quote.totalCost && sim.gold.gte(quote.totalCost))
        const btnVariant: BtnVariant = r.maxed ? 'brown' : r.req || !canPayBulk ? 'grey' : r.variant
        const favorites = session.save?.data.quickBuySlots ?? []
        const pinned = favorites.includes(r.u.id)
        row(scene, c, ui, f.left, y, listW, {
          icon: iconForUpgrade(r.u.id, r.u.effects),
          name: r.u.name,
          level: r.level,
          max: r.u.maxLevel,
          effect: nextGain(r.u.effects[0], r.level, r.maxed),
          badge: r.req ? `Need ${r.req}` : undefined,
          tile: r.maxed ? 'gold' : r.req ? 'lock' : 'norm',
          price: { text: priceText, icon: r.maxed ? null : r.req ? I.lock : I.gold, variant: btnVariant },
          pinned,
          onPin: () => {
            session.save?.toggleQuickBuyFavorite(r.u.id)
            ctx.redraw()
          },
          a11y: `${r.u.name}, level ${r.level} of ${r.u.maxLevel}, ${r.maxed ? 'maxed' : `costs ${priceText}`}`,
          onBuy: () => {
            const n = Math.max(1, quote.count)
            for (let k = 0; k < n; k++) {
              if (!sim.buy(r.u.id, f.right - 37, y + 15)) break
            }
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

  // Build-identity cue + early-run tip
  const lean = buildLean(sim)
  if (lean && (o.tab === 'tap' || o.tab === 'castle')) {
    root.add(txt(scene, f.x + f.w / 2, f.y + f.h - 42, `Build: ${lean}`, 'bold', C.goldDark).setOrigin(0.5, 0))
  } else if (sim.wave <= 2 && (o.tab === 'tap' || o.tab === 'castle') && sim.gold.gte(12)) {
    root.add(
      txt(
        scene,
        f.x + f.w / 2,
        f.y + f.h - 42,
        sim.wave === 1 ? 'Tip: Pointy Finger boosts every tap.' : 'Tip: Castle tab → Archer Tower auto-fire.',
        'body',
        C.goldDark,
      ).setOrigin(0.5, 0),
    )
  }

  // Bottom row: tavern / lab / relics, wide Next wave
  const by = f.y + f.h - 30
  const scout = nextThreatScout(sim.wave)
  if (scout) {
    root.add(txt(scene, f.x + f.w / 2, by - 14, scout, 'body', C.woodMid).setOrigin(0.5, 0.5).setMaxWidth(f.w - 28))
  }
  const relicCount = sim.relics.reduce((n, r) => n + r.stacks, 0)
  const tavernReady = sim.wave >= 3 && sim.gold.gte(20) && sim.tavernGamblesThisVisit === 0
  const favorites = session.save?.data.quickBuySlots ?? []
  const hubSyns = activeHubSynergies({
    researchRanks: sim.researchRanks,
    envRanks: sim.envRanks,
    tavernSpy: sim.tavernSpyState,
    tavernHasLoan: sim.tavernDebt.gt(0),
    tavernGambles: sim.tavernGamblesThisVisit,
  })
  const needDoctrine = sim.needsDoctrinePick()
  // One footer cue only — hub synergies win over the pin tip when both would share this row.
  if (!scout && hubSyns.length > 0) {
    const tip = hubSyns
      .map((h) => `${h.name}: ${h.blurb} (${h.hubs})`)
      .join(' · ')
    root.add(txt(scene, f.left, by - 14, tip, 'body', C.rust).setOrigin(0, 0.5).setMaxWidth(f.w - 220))
  } else if (!scout && favorites.length > 0 && (o.tab === 'tap' || o.tab === 'castle')) {
    root.add(txt(scene, f.left, by - 14, '★ pin → bottom quick-buy', 'body', C.woodMid).setOrigin(0, 0.5))
  }
  new Btn(scene, root, ui, f.left, by, 74, 22, {
    label: 'Tavern',
    icon: I.mug,
    variant: tavernReady ? 'gold' : 'brown',
    onPress: o.openTavern,
  })
  new Btn(scene, root, ui, f.left + 78, by, 60, 22, { label: 'Lab', icon: I.flask, onPress: o.openLab })
  new Btn(scene, root, ui, f.left + 142, by, 92, 22, { label: `Relics ${relicCount}`, icon: I.chest, onPress: o.openRelics })
  new Btn(scene, root, ui, f.right - 200, by, 200, 22, {
    label: needDoctrine ? 'Pick a Doctrine first' : `Next wave ${sim.wave + 1}`,
    icon: I.flag,
    variant: needDoctrine ? 'grey' : 'gold',
    a11y: needDoctrine ? 'Choose a Build Doctrine on the Tap or Castle tab before continuing' : `Begin wave ${sim.wave + 1}`,
    onPress: () => {
      if (needDoctrine) {
        if (o.tab !== 'tap' && o.tab !== 'castle') o.setTab('tap')
        else ctx.redraw()
        return
      }
      sim.beginNextWave()
    },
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
      locked
        ? `Gems drop every 5th wave and from bosses. First weather offer after wave ${offer.nextAt}.`
        : `New offer after wave ${offer.nextAt}. Effects last this run.`,
      'body',
      C.woodMid,
    ),
  )
  if (!locked) {
    const canReroll = sim.gems >= offer.rerollCost
    new Btn(scene, root, ui, x + w - 96, y + ROW_H * visible - 1, 96, 16, {
      label: `Reroll ${offer.rerollCost}`,
      icon: I.gem,
      variant: canReroll ? 'gold' : 'grey',
      onPress: () => {
        if (sim.rerollEnvOffer()) ctx.redraw()
      },
    })
  }
  scrollList(scene, root, ui, {
    id: 'shop-env',
    x,
    y,
    w,
    h: ROW_H * visible - (locked ? 0 : 2),
    rowH: ROW_H,
    count: list.length,
    render: (i, ry, c) => {
      const def = list[i]
      const level = sim.envLevel(def.id)
      const cost = sim.envCost(def.id)
      const maxed = cost === null
      const canPay = cost !== null && sim.gems >= cost
      const inOffer = offer.offered.some((o) => o.id === def.id)
      row(scene, c, ui, x, ry, w, {
        icon: iconForEffects(def.effects),
        name: def.name,
        level,
        max: def.maxLevel,
        effect: envLabel(def),
        badge: locked ? `Wave ${offer.nextAt}` : inOffer ? 'Offer' : undefined,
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
  const setBits = RELIC_SETS.map((set) => {
    const n = heldSetPieceCount(sim.relics, set)
    return n > 0 ? `${set.name} ${n}/${set.pieces.length}` : null
  }).filter(Boolean)
  const lean = buildLean(sim)
  const hubs = activeHubSynergies({
    researchRanks: sim.researchRanks,
    envRanks: sim.envRanks,
    tavernSpy: sim.tavernSpyState,
    tavernHasLoan: sim.tavernDebt.gt(0),
    tavernGambles: sim.tavernGamblesThisVisit,
  })
  root.add(
    txt(
      scene,
      x,
      y + 4 * 34 + 2,
      [
        `Relics held: ${relics} (${session.save?.data.discoveredRelics.length ?? 0}/${RELICS.length} found).`,
        setBits.length ? `Sets: ${setBits.join(' · ')}` : null,
        lean ? `Build: ${lean}` : null,
        hubs.length
          ? `Hub synergies (what + how): ${hubs
              .map((h) => `${h.name} — ${h.blurb}. Keep ${h.hubs} active together.`)
              .join(' ')}`
          : 'Hub synergies: pair Lab ranks + Tavern spy/loan/dice + Env weather for cross bonuses.',
        'Crowns are spent in the Crown Tree between runs.',
      ]
        .filter(Boolean)
        .join(' '),
      'body',
      C.woodMid,
    ).setMaxWidth(430),
  )
}
