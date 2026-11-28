export type DevPage = 'economy' | 'combat' | 'wave' | 'view' | 'modules' | 'screens'

export type DevContext = {
  addGold: (amount: number) => void
  addCrowns: (amount: number) => void
  unlockUpgrades: () => void
  resetUpgrades: () => void
  unlockMeta: () => void
  resetMeta: () => void
  wipe: () => void
  god: () => void
  godOn: () => boolean
  instakill: () => void
  setTap: (value: number | null) => void
  tapValue: () => number
  setCrit: (value: number | null) => void
  critValue: () => number
  spawn: (id: string) => void
  skipWave: () => void
  jumpTo: (wave: number) => void
  setTime: (scale: number) => void
  time: () => number
  setAuto: (rate: number) => void
  auto: () => number
  exportCsv: () => void
  toggleFps: () => void
  fpsOn: () => boolean
  toggleHitboxes: () => void
  hitboxesOn: () => boolean
  jumpWave: () => number
  setJumpWave: (wave: number) => void
  note: (text: string) => void
}

export type DevCommand = {
  id: string
  page: DevPage
  kind: 'button' | 'choice' | 'stepper'
  label: string | ((ctx: DevContext) => string)
  run?: (ctx: DevContext) => void
  options?: number[]
  optionLabel?: (value: number) => string
  get?: (ctx: DevContext) => number
  set?: (ctx: DevContext, value: number) => void
  min?: number
  max?: number
  step?: number
}

const commands: DevCommand[] = []

export function registerDevCommand(command: DevCommand): void {
  const existing = commands.findIndex((item) => item.id === command.id)
  if (existing >= 0) commands.splice(existing, 1)
  commands.push(command)
}

export function devCommands(page?: DevPage): DevCommand[] {
  return commands.filter((command) => !page || command.page === page)
}

export function commandLabel(command: DevCommand, ctx: DevContext): string {
  return typeof command.label === 'function' ? command.label(ctx) : command.label
}
