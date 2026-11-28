import { META_NODES, metaById, metaRequirementsMet, type MetaNode } from '../game/data/meta'
import { Big } from '../game/num/Big'
import { session } from '../game/session'
import { COPY, type CopyBranchId } from './copy'

export type CrownBranchId = CopyBranchId

/** Canonical branch labels: Scepter / Bulwark / Treasury (ui-cohesion). */
export const CROWN_BRANCH_LABEL: Record<CrownBranchId, string> = { ...COPY.branch }

/**
 * Still 02 footer bind model: name, 0/5 pips, effect, Needs…, Locked/Buy, hint.
 * Code draws chrome; this is the data + copy.
 */
export type CrownNodeStatus = {
  id: string
  name: string
  /** Node blurb / effect description from data. */
  effectText: string
  branch: string
  tier: number
  rank: number
  maxRank: number
  /** Still pip string, e.g. "0/5". */
  levelLabel: string
  /** Filled pips for the level strip (length === maxRank conceptually). */
  pipsFilled: number
  pipsTotal: number
  cost: Big | null
  open: boolean
  maxed: boolean
  affordable: boolean
  /** Footer: "Needs Veteran Archers 1" (null when open). */
  requirementLine: string | null
  /** Footer: "Buy the parent node first" / shortfall / maxed. */
  hint: string
  /** Button: Locked / Max / crown cost. */
  buttonLabel: string
  locked: boolean
  node: MetaNode
}

export function crownNodes(): MetaNode[] {
  return META_NODES
}

export function crownNodesByBranch(branch: CrownBranchId | string): MetaNode[] {
  return META_NODES.filter((node) => node.branch === branch).sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name))
}

export function crownBranches(): CrownBranchId[] {
  return ['root', 'scepter', 'bulwark', 'treasury', 'capstone']
}

export function requirementLine(node: MetaNode, ranks: Record<string, number>): string | null {
  if (metaRequirementsMet(node, ranks)) return null
  const parts = node.requires
    .filter((req) => (ranks[req.id] ?? 0) < req.rank)
    .map((req) => {
      const name = META_NODES.find((n) => n.id === req.id)?.name ?? req.id
      return `${name} ${req.rank}`
    })
  return parts.length ? COPY.crown.needs(parts.join(', ')) : COPY.crown.needsParent
}

export function inspectCrownNode(
  id: string,
  ranks: Record<string, number>,
  crowns: Big,
): CrownNodeStatus {
  const node = metaById(id)
  const rank = ranks[id] ?? 0
  const maxed = rank >= node.maxRank
  const open = metaRequirementsMet(node, ranks)
  const costNum = node.costs[rank] ?? node.costs[node.costs.length - 1] ?? 0
  const cost = maxed ? null : Big.from(costNum)
  const affordable = Boolean(cost && open && crowns.gte(cost))
  const req = requirementLine(node, ranks)
  let hint: string = COPY.crown.tapAgain
  if (maxed) hint = COPY.crown.fullyUpgraded
  else if (!open) hint = COPY.crown.buyParentFirst
  else if (cost && crowns.lt(cost)) hint = COPY.crown.moreCrowns(cost.minus(crowns).format())
  const buttonLabel: string = maxed ? COPY.max : !open ? COPY.locked : cost ? cost.format() : COPY.locked
  return {
    id: node.id,
    name: node.name,
    effectText: node.blurb,
    branch: node.branch,
    tier: node.tier,
    rank,
    maxRank: node.maxRank,
    levelLabel: `${rank}/${node.maxRank}`,
    pipsFilled: rank,
    pipsTotal: node.maxRank,
    cost,
    open,
    maxed,
    affordable,
    requirementLine: req,
    hint,
    buttonLabel,
    locked: !open && !maxed,
    node,
  }
}

/** Buy one rank with Crowns from the meta save. Returns false when locked / broke / maxed. */
export function buyCrownNode(id: string): boolean {
  return session.save?.buyMeta(id) ?? false
}

export function crownRank(id: string): number {
  return session.save?.rank(id) ?? 0
}

export function inspectSelected(id: string): CrownNodeStatus | null {
  const save = session.save
  if (!save) return null
  try {
    return inspectCrownNode(id, save.data.ranks, save.data.crowns)
  } catch {
    return null
  }
}
