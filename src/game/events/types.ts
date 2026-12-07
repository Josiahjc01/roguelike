import type { Big } from '../num/Big'
import type { SettingsPatch } from '../../modules/settings'
import type { MenuScreenId } from '../../modules/menuScreens'

export type HitSource = 'tap' | 'autoTap' | 'lightning' | 'tower'

export type HitPayload = {
  uid: number
  defId: string
  x: number
  y: number
  damage: Big
  crit: boolean
  source: HitSource
  isBoss: boolean
}

export type KillPayload = HitPayload & {
  gold: Big
}

export type CastleDamagePayload = {
  damage: Big
  hp: Big
  maxHp: Big
  x: number
  y: number
  sourceId: string
}

export type PurchasePayload = {
  kind: 'upgrade' | 'meta'
  id: string
  cost: Big
  level: number
  x: number
  y: number
}

export type WavePayload = {
  wave: number
  skipped?: boolean
}

export type MissPayload = {
  x: number
  y: number
}

export type RunEndPayload = {
  reason: 'death' | 'forfeit'
  wave: number
  cleared: number
  crowns: Big
  kills: number
  bosses: number
  combatSeconds: number
  damageBreakdown?: { tap: number; crit: number; tower: number }
}

export type RelicDropPayload = {
  relicId: string
  x: number
  y: number
}

export type RelicPickupPayload = {
  relicId: string
  stacks: number
  isNew: boolean
}

export type BossSpecialKind = 'rally' | 'slam' | 'silence' | 'shield_break' | 'colossus_slam' | 'reflect_pulse' | 'mirror_clone' | 'hydra_split' | 'warrant_expired'

export type GameEventMap = {
  onHit: HitPayload
  onCrit: HitPayload
  onKill: KillPayload
  onCastleDamaged: CastleDamagePayload
  onPurchase: PurchasePayload
  onPurchaseDenied: { id: string; x: number; y: number }
  onWaveStart: WavePayload
  onWaveEnd: WavePayload
  onRunEnd: RunEndPayload
  onMiss: MissPayload
  onUiClick: Record<string, never>
  onSettingsChanged: SettingsPatch
  onAchievement: { id: string }
  onRequestCastleUpgrade: Record<string, never>
  onCastleLevel: { level: number; cost: Big }
  onRequestTavernLoan: { tierIndex?: number }
  onRequestTavernRepay: Record<string, never>
  onTavernLoan: { gold: Big; debt: Big }
  onRequestTavernSpy: Record<string, never>
  onTavernSpy: { succeeded: boolean; tapPct: number; critChance: number }
  onRequestEnterGamble: Record<string, never>
  onEnterGamble: Record<string, never>
  onRequestLeaveGamble: Record<string, never>
  onLeaveGamble: Record<string, never>
  onRequestDiceBet: { amount: number }
  onDiceResult: {
    bet: Big
    outcome: 'win' | 'lose' | 'push'
    payout: Big
    net: Big
    player: number[]
    house: number[]
    playerSum: number
    houseSum: number
  }
  onDiceDenied: { reason: 'no_run' | 'wrong_phase' | 'limit' | 'broke' | 'bad_bet' | 'cap' }
  onRequestResearch: { id: string }
  onResearch: { id: string; rank: number; cost: Big; pending?: boolean; wavesLeft?: number }
  onRelicDropped: RelicDropPayload
  onRelicPickedUp: RelicPickupPayload
  onMenu: { screen: MenuScreenId; open?: boolean }
  onShamanHeal: { x: number; y: number; healed: number }
  onBossSpecial: { defId: string; x: number; y: number; kind: BossSpecialKind }
  onEnemySummon: { defId: string; addId: string; x: number; y: number; count: number }
  onWaveEvent: { id: string; label: string; wave: number; count: number }
  onEliteRegen: { defId: string; x: number; y: number; amount: Big }
  onWarHorn: { duration: number }
  onRevive: { x: number; y: number; hp: Big; maxHp: Big; revivesLeft: number }
}
