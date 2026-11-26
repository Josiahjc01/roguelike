export type EnemySize = 'standard' | 'elite' | 'boss'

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
  /** World-pixel lift above the ground line. Art pivot stays on the frame baseline. */
  hover: number
  /** 1 = ignore slows (fliers). */
  slowResist: number
  boss: boolean
}

export const ENEMIES: EnemyDef[] = [
  {
    id: 'goblin',
    artKey: 'goblin',
    name: 'Goblin Grunt',
    title: 'Rent is due',
    blurb: 'Sweats loudly and swings a rent-axe. Dies in a handful of taps and takes it personally.',
    barks: ['Oi!', 'Me shin!', 'Rent!', 'Uncalled for!'],
    size: 'standard',
    hp: 13,
    speed: 30,
    damage: 3,
    gold: 4,
    attackInterval: 1.63,
    hover: 0,
    slowResist: 0,
    boss: false,
  },
  {
    id: 'imp',
    artKey: 'imp',
    name: 'Zip Imp',
    title: 'Already late',
    blurb: 'Runs ahead of the pack and regrets the promotion. Low to the ground, high on bad ideas.',
    barks: ['Hehe!', 'Missed!', 'Rude!', 'Nyah!'],
    size: 'standard',
    hp: 7,
    speed: 50,
    damage: 3,
    gold: 3,
    attackInterval: 1.35,
    hover: 0,
    slowResist: 0,
    boss: false,
  },
  {
    id: 'moonbat',
    artKey: 'moonbat',
    name: 'Moonbat',
    title: 'Night shift',
    blurb: 'Flaps over the briars, which it will mention. You cannot slow what will not land.',
    barks: ['Screee!', 'Moon!', 'Ee!', 'Not down there!'],
    size: 'standard',
    hp: 10,
    speed: 38,
    damage: 3,
    gold: 4,
    attackInterval: 1.5,
    hover: 54,
    slowResist: 1,
    boss: false,
  },
  {
    id: 'sulkcap',
    artKey: 'sulkcap',
    name: 'Sulkcap',
    title: 'A grudge with feet',
    blurb: 'Elite mushroom. Arrives last, stays longest, and would like a word with your gate.',
    barks: ['Spore you.', 'Mmf.', 'Squish?', '...no.'],
    size: 'elite',
    hp: 48,
    speed: 18,
    damage: 6,
    gold: 9,
    attackInterval: 1.78,
    hover: 0,
    slowResist: 0.2,
    boss: false,
  },
  {
    id: 'bogtyrant',
    artKey: 'bogtyrant',
    name: 'Bog Tyrant',
    title: 'Every fifth wave',
    blurb: 'King of a puddle. Brings a club, a stolen crown, and enough hit points to make you earn the shop.',
    barks: ['BOG.', 'Sit.', 'Tiny!', 'Mine.'],
    size: 'boss',
    hp: 128,
    speed: 16,
    damage: 6,
    gold: 26,
    attackInterval: 1.92,
    hover: 0,
    slowResist: 0.7,
    boss: true,
  },
]

const BY_ID = new Map(ENEMIES.map((enemy) => [enemy.id, enemy]))

export function enemyById(id: string): EnemyDef {
  const found = BY_ID.get(id)
  if (!found) throw new Error(`Unknown enemy ${id}`)
  return found
}
