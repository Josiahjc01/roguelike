import { META_NODES, metaById, metaRequirementsMet, type MetaNode } from '../game/data/meta'
import { Big } from '../game/num/Big'
import { session } from '../game/session'

export type CrownBranchId = 'root' | 'scepter' | 'bulwark' | 'treasury' | 'capstone'

export const CROWN_BRANCH_LABEL: Record<CrownBranchId, string> = {
  root: 'Royal Seal',
  scepter: 'Scepter',
  bulwark: 'Bulwark',
  treasury: 'Treasury',
  capstone: 'Crown of Ages',
}

export type CrownNodeStatus = {
  node: MetaNode
  rank: number
  maxRank: number
  cost: Big | null
  open: boolean
  maxed: boolean
  affordable: boolean
  /** Still footer: "Needs Veteran Archers 1" */
  requirementLine: string | null
  /** Still footer: "Buy the parent node first" / "Fully upgraded" / crowns shortfall */
  hint: string
  locked: boolean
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
  return parts.length ? `Needs ${parts.join(', ')}` : 'Needs parent'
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
  let hint = 'Tap the node again'
  if (maxed) hint = 'Fully upgraded'
  else if (!open) hint = 'Buy the parent node first'
  else if (cost && crowns.lt(cost)) hint = `${cost.minus(crowns).format()} more crowns`
  return {
    node,
    rank,
    maxRank: node.maxRank,
    cost,
    open,
    maxed,
    affordable,
    requirementLine: req,
    hint,
    locked: !open && !maxed,
  }
}

/** Buy one rank with crowns from the meta save. Returns false when locked / broke / maxed. */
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
