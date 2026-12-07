export type DamageSplitSummary = {
  total: number
  tapPct: number
  critPct: number
  towerPct: number
  label: string
  sig: string
}

/** Pure damage-split formatter for combat HUD strip (safe against 0 / NaN / Infinity). */
export function formatDamageSplit(bd: { tap: number; crit: number; tower: number }): DamageSplitSummary {
  const tap = Number.isFinite(bd.tap) ? Math.max(0, bd.tap) : 0
  const crit = Number.isFinite(bd.crit) ? Math.max(0, bd.crit) : 0
  const tower = Number.isFinite(bd.tower) ? Math.max(0, bd.tower) : 0
  const total = tap + crit + tower
  if (total <= 0) {
    return { total: 0, tapPct: 0, critPct: 0, towerPct: 0, label: 'T0 C0 W0', sig: '' }
  }
  const tapPct = Math.round((tap / total) * 100)
  const critPct = Math.round((crit / total) * 100)
  const towerPct = Math.max(0, 100 - tapPct - critPct)
  return {
    total,
    tapPct,
    critPct,
    towerPct,
    label: `T${tapPct} C${critPct} W${towerPct}`,
    sig: `${tapPct}-${critPct}-${towerPct}`,
  }
}

/** Determine how many visible Keep Archers stand on the battlements (0 to 3). */
export function visibleKeepArcherCount(towerDps: number, legacyTowerRanks: number): number {
  if (towerDps <= 0) return 0
  if (towerDps >= 80 || legacyTowerRanks >= 3) return 3
  if (towerDps >= 20 || legacyTowerRanks >= 1) return 2
  return 1
}
