import { activeLegacyBonuses } from '../../../modules/legacyPrestige'
import { activeHubSynergies } from '../../../modules/hubSynergies'
import { RESEARCH, researchCost, researchRequirementsMet, researchStudyWaves } from '../../../modules/researchLab'
import { prefersReducedMotion } from '../motion'
import { session } from '../../session'
import { bar, Btn, C, I, modal, row, ROW_H, scrollList, txt, type BtnVariant } from '../kit3'
import { iconForKind, nextGain } from '../labels'
import type { ScreenCtx } from './common'

/** RESEARCH LAB: teal progress bar, rows with pips / study badge / price, flasks, books and an astrolabe. */
export function drawLab(ctx: ScreenCtx): void {
  const { scene, root, ui, sim } = ctx
  if (!sim) return
  const ranks = sim.researchRanks
  const f = modal(scene, root, ui, { y: 40, w: 470, h: 280, title: 'Research Lab', onClose: ctx.close, dim: 0.35 })
  const total = RESEARCH.reduce((n, r) => n + r.maxRank, 0)
  const done = RESEARCH.reduce((n, r) => n + Math.min(r.maxRank, ranks[r.id] ?? 0), 0)
  bar(scene, root, f.left + 200, f.y + 14, 160, 10, done / total, 'teal')
  root.add(txt(scene, f.left + 366, f.y + 14, `${done}/${total}`, 'body', C.woodMid))
  const goldLabel = txt(scene, f.right, f.top + 1, sim.gold.format(), 'bold').setOrigin(1, 0)
  root.add(goldLabel)
  root.add(scene.add.image(goldLabel.x - goldLabel.width - 18, f.top - 2, 'icons', 'icon_gold').setOrigin(0, 0))
  const leg = activeLegacyBonuses()
  const hubs = activeHubSynergies({
    researchRanks: ranks,
    envRanks: sim.envRanks,
    tavernSpy: sim.tavernSpyState,
    tavernHasLoan: sim.tavernDebt.gt(0),
    tavernGambles: sim.tavernGamblesThisVisit,
  })
  const pending = sim.pendingResearch
  const pendingDef = pending ? RESEARCH.find((r) => r.id === pending.id) : null
  const labNote = pendingDef
    ? `Studying ${pendingDef.name}: ${pending!.wavesLeft} wave${pending!.wavesLeft === 1 ? '' : 's'} left`
    : leg.labSpeedMult > 0 || leg.labEffectMult > 0
      ? `Arcane Scholars active: +${Math.round(leg.labSpeedMult * 100)}% speed, +${Math.round(leg.labEffectMult * 100)}% power`
      : hubs.length > 0
        ? `Hub synergies: ${hubs.map((h) => `${h.name} — ${h.blurb}`).join(' · ')}`
        : 'Studies take waves to finish (basic 1–2). Pair Lab with Tavern & Env for hub synergies.'
  root.add(txt(scene, f.left, f.top + 2, labNote, 'body', pendingDef || hubs.length || leg.labSpeedMult > 0 ? 0x1b6a7a : C.woodMid).setMaxWidth(f.w - 40))
  const listW = f.w - 34
  const affordable = RESEARCH.filter((d) => {
    const r = ranks[d.id] ?? 0
    return !pending && r < d.maxRank && researchRequirementsMet(d, ranks) && sim.gold.gte(researchCost(d, r))
  }).sort((a, b) => (researchCost(a, ranks[a.id] ?? 0).lt(researchCost(b, ranks[b.id] ?? 0)) ? -1 : 1))[0]?.id
  scrollList(scene, root, ui, {
    id: 'lab',
    x: f.left,
    y: f.top + 18,
    w: listW,
    h: ROW_H * 6,
    rowH: ROW_H,
    count: RESEARCH.length,
    render: (i, y, c) => {
      const def = RESEARCH[i]
      const rank = ranks[def.id] ?? 0
      const maxed = rank >= def.maxRank
      const reqLocked = !researchRequirementsMet(def, ranks)
      const studying = pending?.id === def.id
      const busyOther = Boolean(pending) && !studying
      const cost = researchCost(def, rank)
      const study = researchStudyWaves(def)
      const variant: BtnVariant = maxed
        ? 'brown'
        : studying || reqLocked || busyOther || sim.gold.lt(cost)
          ? 'grey'
          : def.id === affordable
            ? 'gold'
            : 'brown'
      const need = def.requires?.find((r) => (ranks[r.id] ?? 0) < r.rank)
      row(scene, c, ui, f.left, y, listW, {
        icon: iconForKind(def.effect?.kind),
        name: def.name,
        level: rank,
        max: def.maxRank,
        effect: nextGain(def.effect ?? undefined, rank, maxed),
        badge: studying
          ? `${pending!.wavesLeft}w left`
          : busyOther
            ? 'Busy'
            : reqLocked && need
              ? `Need ${RESEARCH.find((r) => r.id === need.id)?.name.split(' ')[0] ?? ''}`
              : `${study}w study`,
        tile: maxed ? 'gold' : studying ? 'gold' : reqLocked || busyOther ? 'lock' : 'norm',
        price: {
          text: maxed ? 'Max' : studying ? 'Studying' : cost.format(),
          icon: maxed || studying ? null : reqLocked || busyOther ? I.lock : I.gold,
          variant,
        },
        onBuy: () => {
          if (!pending && !reqLocked && !maxed) {
            session.bus.emit('onRequestResearch', { id: def.id })
            ctx.redraw()
          }
        },
      })
    },
  })
  new Btn(scene, root, ui, f.x + f.w / 2 - 90, f.y + f.h - 28, 180, 22, {
    label: 'Back to shop',
    icon: I.back,
    onPress: ctx.close,
  })
  root.add(scene.add.image(f.x - 6, f.y + f.h + 2, 'ui_kit3', 'prop_books').setOrigin(0, 1))
  const pot1 = scene.add.image(f.x + 18, f.y + f.h - 12, 'ui_kit3', 'prop_potion').setOrigin(0, 1)
  const pot2 = scene.add.image(f.x + f.w - 30, f.y + f.h + 2, 'ui_kit3', 'prop_potion_green').setOrigin(0, 1)
  const astro = scene.add.image(f.x + f.w - 4, f.y + f.h + 4, 'ui_kit3', 'prop_astrolabe').setOrigin(1, 1)
  root.add([pot1, pot2, astro])
  if (!prefersReducedMotion()) {
    scene.tweens.add({ targets: pot1, y: pot1.y - 2, duration: 950, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    scene.tweens.add({ targets: pot2, y: pot2.y - 2, duration: 1100, delay: 300, yoyo: true, repeat: -1, ease: 'Sine.InOut' })
    const spark = scene.add.image(astro.x - 14, astro.y - 24, 'ui_kit3', 'sparkle').setOrigin(0.5, 0.5).setScale(0.85)
    root.add(spark)
    scene.tweens.add({ targets: spark, alpha: 0.2, scale: 1.15, duration: 750, yoyo: true, repeat: -1 })
  }
}
