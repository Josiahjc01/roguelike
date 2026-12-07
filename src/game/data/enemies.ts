import economyJson from './json/economy.json'

export type EnemySize = 'standard' | 'elite' | 'boss'
export type EnemyFaction = 'goblin_court' | 'spore_cabal' | 'iron_legion'
export type EliteRole = 'regen_shield' | 'enrage' | 'hex_curse' | 'siphon_aura' | 'armor_break'

export type EnemyDef = {
  id: string
  artKey: string
  name: string
  title: string
  blurb: string
  barks: string[]
  size: EnemySize
  hp: number
  speed: number
  damage: number
  gold: number
  attackInterval: number
  hover: number
  slowResist: number
  armor: number
  flying: boolean
  explodesOnContact: boolean
  boss: boolean
  elite: boolean
  unlockWave: number
  weight: number
  shieldFrac?: number
  summoner?: boolean
  faction: EnemyFaction
  counters: string[]
  eliteRole?: EliteRole
  midboss?: boolean
  reflectFrac?: number
  headSplitThresholds?: number[]
  warrantSec?: number
  lifestealOnHit?: number
  flierArmorAura?: number
  moatThrives?: boolean
  summonAddId?: string
  requiresSpecialAnim?: boolean
}

type RawEnemy = {
  name: string
  role: string
  hp_mult: number
  speed_mult: number
  damage_mult: number
  gold_mult: number
  armor: number
  flying: boolean
  unlock_wave: number
  weight: number
  explodes_on_contact?: boolean
  elite?: boolean
  boss?: boolean
  shield_frac?: number
  summoner?: boolean
  faction?: EnemyFaction
  counters?: string[]
  elite_role?: EliteRole
  midboss?: boolean
  reflect_frac?: number
  head_split_thresholds?: number[]
  warrant_sec?: number
  lifesteal_on_hit?: number
  flier_armor_aura?: number
  moat_thrives?: boolean
  summon_add_id?: string
  requires_special_anim?: boolean
}

const RAW_ENEMIES = economyJson.enemies as Record<string, RawEnemy>
const BASE_HP = economyJson.waves.enemy_hp.base
const BASE_SPEED = economyJson.waves.base_speed_px_s
const BASE_DMG = economyJson.waves.enemy_damage.base
const BASE_GOLD = economyJson.waves.kill_gold.base
const ATK_INTERVAL = economyJson.waves.enemy_damage.attack_interval_s

function makeEnemy(
  id: string,
  econKey: string,
  extra: { title: string; blurb: string; barks: string[]; hover?: number; slowResist?: number },
): EnemyDef {
  const raw = RAW_ENEMIES[econKey]
  if (!raw) throw new Error(`Missing enemy ${econKey} in economy.json`)
  const size: EnemySize = raw.boss ? 'boss' : raw.elite ? 'elite' : 'standard'
  return {
    id,
    artKey: id,
    name: raw.name,
    title: extra.title,
    blurb: extra.blurb,
    barks: extra.barks,
    size,
    hp: Math.round(BASE_HP * raw.hp_mult),
    speed: Math.round(BASE_SPEED * raw.speed_mult),
    damage: Math.round(BASE_DMG * raw.damage_mult),
    gold: Math.max(1, Math.round(BASE_GOLD * raw.gold_mult)),
    attackInterval: ATK_INTERVAL,
    hover: extra.hover ?? (raw.flying ? 48 : 0),
    slowResist: extra.slowResist ?? (raw.flying ? 1 : raw.boss ? 0.5 : 0),
    armor: raw.armor,
    flying: raw.flying,
    explodesOnContact: Boolean(raw.explodes_on_contact),
    boss: Boolean(raw.boss),
    elite: Boolean(raw.elite),
    unlockWave: raw.unlock_wave,
    weight: raw.weight,
    shieldFrac: raw.shield_frac,
    summoner: Boolean(raw.summoner),
    faction: raw.faction ?? 'goblin_court',
    counters: Array.isArray(raw.counters) ? raw.counters : [],
    eliteRole: raw.elite_role,
    midboss: Boolean(raw.midboss),
    reflectFrac: raw.reflect_frac,
    headSplitThresholds: raw.head_split_thresholds,
    warrantSec: raw.warrant_sec,
    lifestealOnHit: raw.lifesteal_on_hit,
    flierArmorAura: raw.flier_armor_aura,
    moatThrives: Boolean(raw.moat_thrives),
    summonAddId: raw.summon_add_id,
    requiresSpecialAnim: Boolean(raw.requires_special_anim),
  }
}

export const ENEMIES: EnemyDef[] = [
  makeEnemy('goblin_grunt', 'goblin_grunt', {
    title: 'Rent is due',
    blurb: 'Basic raider with a crooked blade. Dies in a few taps.',
    barks: ['Oi!', 'Me shin!', 'Rent!', 'Uncalled for!'],
  }),
  makeEnemy('goblin_sprinter', 'goblin_sprinter', {
    title: 'Already late',
    blurb: 'Sprints ahead of the pack. Fragile, but reaches the gate fast.',
    barks: ['Hehe!', 'Missed!', 'Zoom!', 'Nyah!'],
  }),
  // Economy uses "shieldbearer"; art atlas uses "goblin_shieldbearer"
  makeEnemy('goblin_shieldbearer', 'shieldbearer', {
    title: 'Wall of oak',
    blurb: 'Carries an iron-rimmed shield. Soaks damage until cracked.',
    barks: ['Clang!', 'Try harder!', 'Blocked!'],
  }),
  makeEnemy('bomb_goblin', 'bomb_goblin', {
    title: 'Short fuse',
    blurb: 'Explodes on contact with the gate for heavy burst damage.',
    barks: ['Boom!', 'Hiss!', 'Catch!'],
  }),
  makeEnemy('mushroom_shaman', 'mushroom_shaman', {
    title: 'Spore mender',
    blurb: 'Bolsters nearby allies with fungal magic.',
    barks: ['Spore!', 'Grow!', 'Mmf.'],
  }),
  makeEnemy('bat_swarm', 'bat_swarm', {
    title: 'Night shift',
    blurb: 'Flies straight over the moat and briars.',
    barks: ['Screee!', 'Ee!', 'Flap!'],
    hover: 48,
    slowResist: 1,
  }),
  makeEnemy('ogre_brute', 'ogre_brute', {
    title: 'Heavy hitter',
    blurb: 'Armored elite brute that batters the gate.',
    barks: ['SMASH.', 'CRUNCH.', 'BIG!'],
  }),
  makeEnemy('goblin_king', 'goblin_king', {
    title: 'Boss (waves 10, 40...)',
    blurb: 'Sovereign of the horde. Brings a crown and a deep health bar.',
    barks: ['KNEEL.', 'MINE.', 'TAXES!'],
  }),
  makeEnemy('mossy_siege_troll', 'mossy_siege_troll', {
    title: 'Boss (waves 20, 50...)',
    blurb: 'Ancient siege troll hauling a battering log.',
    barks: ['TIMBER.', 'CRUSH.', 'GRRR.'],
  }),
  makeEnemy('mole_burrower', 'mole_burrower', {
    title: 'Tunnel pest',
    blurb: 'Digs under the moat and briars. Armored dirt clods soak taps.',
    barks: ['Dig!', 'Dirt!', 'Squeak!'],
    slowResist: 1,
  }),
  makeEnemy('iron_warden', 'iron_warden', {
    title: 'Sky plate',
    blurb: 'Armored flier that sails over moat and briar. Pierce or raw taps crack the plating.',
    barks: ['Clang!', 'Hold!', 'Fall!'],
    hover: 52,
    slowResist: 1,
  }),
  makeEnemy('wraith_queen', 'wraith_queen', {
    title: 'Boss (waves 30, 60...)',
    blurb: 'Spectral sovereign. Her silence aura mutes the War Horn mid-roar.',
    barks: ['HUSH.', 'KNEEL.', 'FADE.'],
  }),
  makeEnemy('dread_colossus', 'dread_colossus', {
    title: 'Boss (waves 40, 80...)',
    blurb: 'Multi-phase siege golem. Shatter its arcane shield, brace for escorts, then dodge the slam.',
    barks: ['WARD.', 'BREAK.', 'CRUSH!'],
  }),
  makeEnemy('blight_nest', 'blight_nest', {
    title: 'Spore brood',
    blurb: 'Living fungal nest that births mid-wave goblin adds until burned down.',
    barks: ['Pop!', 'Hatch!', 'Skitter!'],
  }),
  makeEnemy('aegis_warden', 'aegis_warden', {
    title: 'Regen elite',
    blurb: 'Armored elite shieldbearer that mends its own wounds every few seconds.',
    barks: ['Mend!', 'Hold!', 'Clang!'],
  }),
  makeEnemy('frenzy_raider', 'frenzy_raider', {
    title: 'Enrage elite',
    blurb: 'Wild berserker that surges with speed and fury once below half health.',
    barks: ['RAGE!', 'FASTER!', 'CHOP!'],
  }),
  makeEnemy('mirror_matriarch', 'mirror_matriarch', {
    title: 'Glass Sovereign',
    blurb: 'Phase 1 reflects tap damage as gate ticks; Phase 2 spawns a mirror clone sharing HP until shattered.',
    barks: ['Strike yourself!', 'Which of us is real?', 'Shattered glass bites back!'],
    slowResist: 0.5,
  }),
  makeEnemy('siege_hydra', 'siege_hydra', {
    title: 'Three-Headed Bog Siege',
    blurb: 'Sheds elite heads at 65% and 35% HP; wave will not clear until every head falls.',
    barks: ['Cut one, face two!', 'The bog keeps its heads!'],
    slowResist: 0.5,
  }),
  makeEnemy('clockwork_bailiff', 'clockwork_bailiff', {
    title: 'Timed Warrant',
    blurb: 'Midboss with a 12s warrant countdown — kill before 0 or suffer wave-long gold drought & haste.',
    barks: ['Pay your arrears!', 'Time is nearly up!'],
    slowResist: 0.4,
  }),
  makeEnemy('hex_channeler', 'hex_channeler', {
    title: 'Curse Lantern',
    blurb: 'Stacking hex aura weakens tap power & crit chance until sniped.',
    barks: ['Hex upon your fingers!', 'Dim the crown!'],
  }),
  makeEnemy('gate_leech', 'gate_leech', {
    title: 'Wall Siphon',
    blurb: 'Heals itself and nearby allies on every gate bite — burst before contact.',
    barks: ['Slurp!', 'Sweet mortar!'],
  }),
  makeEnemy('sky_raft', 'sky_raft', {
    title: 'Iron Flotilla',
    blurb: 'Armored flier that shields nearby bats and Iron Wardens with an armor aura.',
    barks: ['Hoist the plates!', 'Airspace is ours!'],
  }),
  makeEnemy('briar_mite', 'briar_mite', {
    title: 'Thorn Thrives',
    blurb: 'Gains speed and armor inside moat/briar zones — tap it down directly!',
    barks: ['Love these thorns!', 'Scratchy snack!'],
  }),
  makeEnemy('blight_cathedral', 'blight_cathedral', {
    title: 'Spore Spire',
    blurb: 'Evolved summoner that injects armored Shieldbearers mid-wave.',
    barks: ['March, armored kin!', 'The spire blooms!'],
  }),
]

const BY_ID = new Map(ENEMIES.map((enemy) => [enemy.id, enemy]))

export function enemyById(id: string): EnemyDef {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Unknown enemy ${id}`)
  return found
}
