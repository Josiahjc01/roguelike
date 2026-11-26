import { PAL, Pix, type Pose, type RGBA } from './lib.js'

type Put = (x: number, y: number, c: RGBA) => void

function putter(pix: Pix, pose: Pose, foot = 22): Put {
  return (x, y, c) => {
    let yy = y + pose.bob
    if (pose.squash) yy = Math.round(foot - (foot - yy) * 0.78)
    pix.set(x + pose.lean, yy, c)
  }
}

function eye(put: Put, x: number, y: number, pose: Pose, dark: RGBA): void {
  if (pose.blink) {
    put(x, y, dark)
    put(x + 1, y, dark)
    return
  }
  if (pose.hurt) {
    put(x, y, PAL.pupil)
    put(x + 1, y + 1, PAL.pupil)
    put(x, y + 1, PAL.tooth)
    return
  }
  put(x, y, PAL.eye)
  put(x + 1, y, PAL.eye)
  put(x, y + 1, PAL.pupil)
  put(x + 1, y + 1, PAL.pupil)
}

export function drawGoblin(pix: Pix, pose: Pose): void {
  const put = putter(pix, pose)
  const step = pose.step
  for (let i = 0; i < 5; i++) {
    put(9 + (i < 3 ? Math.min(step, 1) : 0), 16 + i, i > 3 ? PAL.woodDark : PAL.goblinDark)
    put(13 - (i < 3 ? Math.min(-step, 1) : 0), 16 + i, i > 3 ? PAL.woodDark : PAL.goblinDark)
  }
  pix.fillEllipse(12 + pose.lean, 14 + pose.bob, 4.2, 3.3, PAL.goblin)
  pix.fillEllipse(12 + pose.lean, 15 + pose.bob, 3.2, 1.6, PAL.goblinDark)
  pix.fillEllipse(12 + pose.lean, 9 + pose.bob, 5.1, 4.2, PAL.goblin)
  pix.fillEllipse(12 + pose.lean, 8 + pose.bob, 3.4, 1.8, PAL.goblinLight)
  put(6, 8, PAL.goblinDark)
  put(7, 7, PAL.goblin)
  put(17, 8, PAL.goblinDark)
  put(16, 7, PAL.goblin)
  put(10, 15, PAL.cloth)
  put(11, 15, PAL.cloth)
  put(12, 15, PAL.clothDark)
  put(13, 15, PAL.cloth)
  const ax = 6 + pose.arm
  const ay = 12
  for (let i = 0; i < 6; i++) put(ax, ay + i - 2, PAL.wood)
  put(ax - 1, ay - 3, PAL.steelLight)
  put(ax, ay - 3, PAL.steel)
  put(ax + 1, ay - 3, PAL.steel)
  put(ax - 1, ay - 2, PAL.steelDark)
  put(ax, ay - 2, PAL.steel)
  put(ax + 1, ay - 2, PAL.steelDark)
  put(ax, ay - 4, PAL.steelLight)
  eye(put, 9, 8, pose, PAL.goblinDeep)
  eye(put, 13, 8, pose, PAL.goblinDeep)
  put(11, 11, PAL.goblinDeep)
  put(12, 11, PAL.goblinDeep)
  put(12, 12, PAL.tooth)
}

export function drawImp(pix: Pix, pose: Pose): void {
  const put = putter(pix, pose)
  const step = pose.step
  for (let i = 0; i < 4; i++) {
    put(10 + step, 17 + i, PAL.impDark)
    put(13 - step, 17 + i, PAL.impDark)
  }
  pix.fillEllipse(12 + pose.lean, 15 + pose.bob, 3.1, 2.4, PAL.imp)
  pix.fillEllipse(12 + pose.lean, 10 + pose.bob, 3.6, 3.2, PAL.imp)
  pix.fillEllipse(12 + pose.lean, 9 + pose.bob, 2.2, 1.2, PAL.impLight)
  put(9, 6, PAL.horn)
  put(9, 5, PAL.horn)
  put(14, 6, PAL.horn)
  put(14, 5, PAL.horn)
  put(16 + pose.arm, 15, PAL.impDark)
  put(17 + pose.arm, 16, PAL.imp)
  put(18 + pose.arm, 17, PAL.impDark)
  eye(put, 10, 9, pose, PAL.impDark)
  eye(put, 13, 9, pose, PAL.impDark)
  put(12, 12, PAL.tooth)
  put(11, 12, PAL.impDark)
}

export function drawBat(pix: Pix, pose: Pose): void {
  const put = putter(pix, pose, 22)
  const flap = pose.wing
  const lift = flap === 0 ? 2 : flap === 1 ? 0 : -1
  pix.fillEllipse(12 + pose.lean, 12 + pose.bob, 3.2, 2.6, PAL.bat)
  for (let i = 0; i < 7; i++) {
    const y = 11 + pose.bob - lift + Math.abs(i - 3)
    put(4 + i, y, i < 2 ? PAL.membrane : PAL.wing)
    put(13 + i, y, i > 4 ? PAL.membrane : PAL.wing)
  }
  put(5, 10 + pose.bob - lift, PAL.batDark)
  put(18, 10 + pose.bob - lift, PAL.batDark)
  put(11, 20, PAL.batDark)
  put(13, 20, PAL.batDark)
  put(11, 21, PAL.bat)
  put(13, 21, PAL.bat)
  eye(put, 10, 11, pose, PAL.batDark)
  eye(put, 13, 11, pose, PAL.batDark)
  put(12, 8, PAL.batLight)
  put(11, 7, PAL.batLight)
}

export function drawSulk(pix: Pix, pose: Pose): void {
  const put = putter(pix, pose, 30)
  const waddle = pose.step
  for (let i = 0; i < 4; i++) {
    put(12 + waddle, 26 + i, PAL.stemDark)
    put(16 - waddle, 26 + i, PAL.stemDark)
  }
  pix.fillEllipse(15 + pose.lean, 22 + pose.bob, 4, 3.2, PAL.stem)
  pix.fillEllipse(15 + pose.lean, 14 + pose.bob, 10, 7.2, PAL.cap)
  pix.fillEllipse(15 + pose.lean, 12 + pose.bob, 7, 3, PAL.capLight)
  pix.fillEllipse(15 + pose.lean, 16 + pose.bob, 8, 2, PAL.capDark)
  put(8, 12, PAL.spot)
  put(9, 11, PAL.spot)
  put(20, 13, PAL.spot)
  put(21, 12, PAL.spot)
  put(14, 9, PAL.spot)
  eye(put, 11, 16, pose, PAL.capDark)
  eye(put, 17, 16, pose, PAL.capDark)
  put(14, 19, PAL.capDark)
  put(16, 19, PAL.capDark)
}

export function drawBoss(pix: Pix, pose: Pose): void {
  const put = putter(pix, pose, 46)
  const step = pose.step
  for (let i = 0; i < 8; i++) {
    put(16 + Math.min(step, 1), 36 + i, i > 5 ? PAL.woodDark : PAL.bossDark)
    put(26 - Math.min(-step, 1), 36 + i, i > 5 ? PAL.woodDark : PAL.bossDark)
  }
  pix.fillEllipse(24 + pose.lean, 30 + pose.bob, 10, 7, PAL.boss)
  pix.fillEllipse(24 + pose.lean, 32 + pose.bob, 7, 4, PAL.belly)
  pix.fillEllipse(24 + pose.lean, 16 + pose.bob, 9, 7, PAL.boss)
  pix.fillEllipse(24 + pose.lean, 14 + pose.bob, 6, 2.4, PAL.goblinLight)
  for (let i = 0; i < 5; i++) {
    put(18 + i * 2, 8 + (i === 2 ? -2 : 0), PAL.gold)
    put(18 + i * 2, 9 + (i === 2 ? -2 : 0), PAL.goldDark)
  }
  put(22, 6, PAL.gold)
  put(23, 7, PAL.tooth)
  put(30, 28, PAL.cape)
  put(31, 30, PAL.cape)
  put(32, 32, PAL.cape)
  put(33, 34, PAL.cape)
  const ax = 10 + pose.arm
  for (let i = 0; i < 12; i++) put(ax, 22 + i, PAL.wood)
  put(ax - 2, 20, PAL.woodDark)
  put(ax - 1, 19, PAL.woodDark)
  put(ax, 18, PAL.wood)
  put(ax + 1, 19, PAL.woodDark)
  put(ax + 2, 20, PAL.woodDark)
  eye(put, 19, 15, pose, PAL.bossDark)
  eye(put, 26, 15, pose, PAL.bossDark)
  put(22, 19, PAL.tooth)
  put(25, 19, PAL.tooth)
  put(21, 20, PAL.bossDark)
  put(26, 20, PAL.bossDark)
}

export function drawSquire(pix: Pix, pose: Pose): void {
  const put = putter(pix, pose)
  const step = pose.step
  for (let i = 0; i < 5; i++) {
    put(10 + Math.min(step, 1), 16 + i, PAL.steelDark)
    put(13, 16 + i, PAL.steelDark)
  }
  pix.fillEllipse(12 + pose.lean, 14 + pose.bob, 3.4, 2.8, PAL.tabard)
  pix.fillEllipse(12 + pose.lean, 15 + pose.bob, 2.4, 1.2, PAL.tabardDark)
  pix.fillEllipse(12 + pose.lean, 9 + pose.bob, 3.3, 2.8, PAL.steel)
  pix.fillEllipse(12 + pose.lean, 8 + pose.bob, 2.2, 1, PAL.steelLight)
  put(12, 5 + pose.bob, PAL.plume)
  put(12, 4 + (pose.bob < 0 ? -1 : 0), PAL.plume)
  put(13, 5 + pose.bob, PAL.cloth)
  const sx = 7 + pose.arm
  for (let i = 0; i < 7; i++) put(sx, 10 + i, PAL.steelLight)
  put(sx - 1, 9, PAL.gold)
  put(sx, 9, PAL.gold)
  eye(put, 11, 9, pose, PAL.steelDark)
  put(14, 13, PAL.steel)
  put(15, 14, PAL.steelDark)
}

export function neutralOf(draw: (pix: Pix, pose: Pose) => void): (pix: Pix) => void {
  return (pix) => draw(pix, { bob: 0, lean: 0, step: 0, arm: 0, wing: 1, blink: false, hurt: false, squash: 0 })
}

export function drawCastleCollapse(pix: Pix, step: number): void {
  const keep = Math.max(8, 70 - step * 16)
  pix.fillRect(6, 80 - keep, 52, keep, step === 4 ? PAL.stoneDark : PAL.stone)
  pix.fillRect(10, 80 - Math.max(6, keep - 8), 18, 6, PAL.roofDark)
  pix.fillRect(36, 80 - Math.max(8, keep - 4), 14, 6, PAL.stoneLight)
  for (let i = 0; i < 6 + step; i++) {
    pix.fillRect(8 + ((i * 9) % 48), 74 - (i % 3), 4, 3, i % 2 ? PAL.mortar : PAL.stoneDark)
  }
  if (step < 3) pix.fillRect(28, 64, 10, 14, PAL.door)
}

export function drawCastle(pix: Pix, pose: Pose, damaged = false): void {
  const wave = pose.step + pose.bob
  const yoff = pose.hurt ? 1 : 0
  const stone = (x: number, y: number, c: RGBA) => pix.set(x, y + yoff, c)
  pix.fillRect(8, 28 + yoff, 48, 52, PAL.stone)
  pix.fillRect(4, 18 + yoff, 16, 62, PAL.stone)
  pix.fillRect(44, 14 + yoff, 16, 66, PAL.stone)
  for (let y = 18; y < 76; y += 4) {
    pix.fillRect(4, y + yoff, 56, 1, PAL.mortar)
    const shift = (Math.floor(y / 4) % 2) * 3
    for (let x = 8 + shift; x < 58; x += 8) stone(x, y + 2, PAL.stoneDark)
  }
  for (let x = 6; x < 60; x += 6) {
    if (damaged && x === 24) continue
    pix.fillRect(x, 26 + yoff, 4, 4, PAL.stoneLight)
  }
  tri(pix, 2, 8 + yoff, 20, 12, PAL.roof, PAL.roofDark)
  tri(pix, 42, 4 + yoff, 20, 12, PAL.roof, PAL.roofLight)
  pix.fillRect(26, 56 + yoff, 14, 22, PAL.door)
  pix.fillEllipse(33, 58 + yoff, 7, 6, PAL.door)
  pix.fillRect(30, 62 + yoff, 8, 16, PAL.doorDark)
  stone(38, 68, PAL.gold)
  pix.fillRect(14, 40 + yoff, 5, 6, PAL.window)
  pix.fillRect(48, 36 + yoff, 5, 6, damaged ? PAL.stoneDark : PAL.window)
  pix.fillRect(30, 40 + yoff, 5, 5, PAL.window)
  const poleX = 56
  const poleY = 8 + yoff
  for (let i = 0; i < 10; i++) stone(poleX, poleY + i, PAL.woodDark)
  for (let x = 0; x < 8; x++) {
    const fy = poleY + 1 + Math.round(Math.sin(x / 2 + wave) * 1)
    stone(poleX - 1 - x, fy, x % 2 ? PAL.gold : PAL.cloth)
    stone(poleX - 1 - x, fy + 1, PAL.clothDark)
  }
  if (damaged) {
    const cracks = [
      [20, 36],
      [21, 37],
      [22, 38],
      [22, 39],
      [34, 48],
      [35, 49],
      [36, 50],
      [18, 58],
      [19, 59],
    ]
    for (const [x, y] of cracks) stone(x, y, PAL.ink)
    stone(50, 20, PAL.stoneDark)
    stone(51, 21, PAL.ink)
  }
  if (pose.hurt) {
    pix.fillRect(20, 74, 3, 2, PAL.stoneDark)
    pix.fillRect(40, 75, 4, 2, PAL.mortar)
  }
}

function tri(pix: Pix, x: number, y: number, w: number, h: number, fill: RGBA, edge: RGBA): void {
  for (let row = 0; row < h; row++) {
    const half = Math.max(1, Math.round(((h - row) / h) * (w / 2)))
    const cx = x + Math.floor(w / 2)
    pix.fillRect(cx - half, y + row, half * 2, 1, row < 2 ? edge : fill)
  }
}

export function drawField(): Pix {
  const pix = new Pix(640, 360)
  for (let y = 0; y < 210; y++) {
    const t = y / 210
    const c = lerp(PAL.skyTop, PAL.skyHorizon, t)
    pix.fillRect(0, y, 640, 1, c)
  }
  pix.fillEllipse(470, 78, 28, 28, PAL.sun)
  pix.fillEllipse(470, 78, 16, 16, PAL.sunCore)
  cloud(pix, 80, 54, 26)
  cloud(pix, 180, 40, 18)
  cloud(pix, 300, 62, 22)
  pix.fillEllipse(120, 188, 90, 28, PAL.hill)
  pix.fillEllipse(320, 196, 120, 30, PAL.hill)
  pix.fillEllipse(520, 190, 100, 26, PAL.hill)
  roundTree(pix, 70, 168, 22)
  roundTree(pix, 150, 160, 28)
  roundTree(pix, 250, 172, 18)
  roundTree(pix, 560, 158, 30)
  roundTree(pix, 430, 166, 20)
  for (let y = 210; y < 360; y++) {
    const band = y < 250 ? PAL.grassLight : y < 300 ? PAL.grass : PAL.grassDark
    pix.fillRect(0, y, 640, 1, band)
  }
  for (let i = 0; i < 80; i++) {
    const x = (i * 47) % 640
    const y = 230 + ((i * 19) % 110)
    pix.set(x, y, i % 3 === 0 ? PAL.grassLight : PAL.grassDark)
  }
  for (let x = 150; x < 640; x += 18) {
    pix.set(x, 300, PAL.grassLight)
    pix.set(x + 4, 306, PAL.grassDark)
  }
  flower(pix, 200, 280, PAL.flower)
  flower(pix, 340, 292, PAL.flower2)
  flower(pix, 510, 270, PAL.flower)
  flower(pix, 260, 320, PAL.flower2)
  return pix
}

function cloud(pix: Pix, x: number, y: number, r: number): void {
  pix.fillEllipse(x, y, r, r * 0.62, PAL.cloud)
  pix.fillEllipse(x + r * 0.7, y + 2, r * 0.7, r * 0.5, PAL.cloud)
  pix.fillEllipse(x - r * 0.5, y + 3, r * 0.55, r * 0.4, PAL.cloudShade)
}

function roundTree(pix: Pix, x: number, y: number, r: number): void {
  pix.fillRect(x - 2, y, 5, Math.round(r * 0.9), PAL.trunk)
  pix.fillEllipse(x, y, r, r * 0.85, PAL.treeDark)
  pix.fillEllipse(x - 2, y - 3, r * 0.72, r * 0.62, PAL.tree)
  pix.fillEllipse(x - r * 0.3, y - r * 0.35, r * 0.35, r * 0.28, PAL.treeLight)
}

function flower(pix: Pix, x: number, y: number, c: RGBA): void {
  pix.set(x, y, c)
  pix.set(x - 1, y, c)
  pix.set(x + 1, y, c)
  pix.set(x, y - 1, c)
  pix.set(x, y + 1, PAL.tree)
}

function lerp(a: RGBA, b: RGBA, t: number): RGBA {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
    255,
  ]
}

export function drawBook(): Pix {
  const pix = new Pix(584, 336)
  pix.fillRect(8, 10, 568, 316, hexSafe('#4a2c1c'))
  pix.fillRect(18, 18, 548, 300, PAL.parchmentDeep)
  pix.fillRect(28, 28, 250, 280, PAL.parchment)
  pix.fillRect(306, 28, 250, 280, PAL.parchment)
  pix.fillRect(278, 28, 28, 280, PAL.parchmentDark)
  for (let y = 48; y < 290; y += 14) {
    pix.fillRect(44, y, 220, 1, hexSafe('#ead7b4', 180))
    pix.fillRect(322, y, 210, 1, hexSafe('#ead7b4', 180))
  }
  pix.fillRect(548, 70, 10, 46, PAL.cloth)
  pix.fillRect(552, 110, 8, 8, PAL.gold)
  stain(pix, 70, 250)
  stain(pix, 400, 80)
  return pix
}

function stain(pix: Pix, x: number, y: number): void {
  pix.fillEllipse(x, y, 8, 5, hexSafe('#d8c09a', 90))
}

function hexSafe(value: string, alpha = 255): RGBA {
  const n = value.replace('#', '')
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16), alpha]
}

export function drawPanel(fill: RGBA, edge: RGBA, inner: RGBA): Pix {
  const pix = new Pix(48, 48)
  pix.fillRect(0, 0, 48, 48, edge)
  pix.fillRect(4, 4, 40, 40, fill)
  pix.fillRect(8, 8, 32, 32, inner)
  pix.fillRect(6, 6, 36, 2, hexSafe('#fff2d4', 90))
  return pix
}

export function drawButton(pressed: boolean, dim: boolean): Pix {
  const pix = new Pix(48, 24)
  const face = dim ? hexSafe('#b7a48a') : pressed ? hexSafe('#e4c898') : hexSafe('#f0d7a8')
  const top = pressed ? hexSafe('#c4a878') : hexSafe('#fff0cc')
  const bot = hexSafe('#8a6844')
  pix.fillRect(0, 0, 48, 24, PAL.ink)
  pix.fillRect(2, 2, 44, 20, face)
  pix.fillRect(2, pressed ? 16 : 2, 44, 3, pressed ? bot : top)
  pix.fillRect(2, pressed ? 2 : 16, 44, 3, pressed ? top : bot)
  return pix
}

export function drawIcon(kind: string): Pix {
  const pix = new Pix(16, 16)
  const p = (x: number, y: number, c: RGBA) => pix.set(x, y, c)
  if (kind === 'gold') {
    pix.fillEllipse(8, 8, 5, 5, PAL.gold)
    pix.fillEllipse(8, 8, 3, 3, PAL.goldDark)
    p(7, 6, PAL.tooth)
    p(8, 7, PAL.gold)
  } else if (kind === 'heart') {
    p(5, 5, PAL.cloth)
    p(6, 4, PAL.cloth)
    p(9, 4, PAL.cloth)
    p(10, 5, PAL.cloth)
    p(4, 6, PAL.cloth)
    p(11, 6, PAL.cloth)
    for (let x = 4; x <= 11; x++) p(x, 7, PAL.cloth)
    for (let x = 5; x <= 10; x++) p(x, 8, PAL.clothDark)
    for (let x = 6; x <= 9; x++) p(x, 9, PAL.cloth)
    for (let x = 7; x <= 8; x++) p(x, 10, PAL.cloth)
    p(7, 11, PAL.clothDark)
  } else if (kind === 'skull') {
    pix.fillEllipse(8, 7, 4, 3.5, PAL.tooth)
    p(6, 7, PAL.ink)
    p(9, 7, PAL.ink)
    p(7, 9, PAL.ink)
    p(8, 9, PAL.ink)
    p(6, 12, PAL.tooth)
    p(8, 12, PAL.tooth)
    p(10, 12, PAL.tooth)
  } else if (kind === 'crown') {
    p(4, 10, PAL.gold)
    p(5, 6, PAL.gold)
    p(7, 8, PAL.gold)
    p(8, 4, [255, 241, 176, 255])
    p(9, 8, PAL.gold)
    p(11, 6, PAL.gold)
    p(12, 10, PAL.gold)
    for (let x = 4; x <= 12; x++) p(x, 11, PAL.goldDark)
  } else if (kind === 'sword') {
    for (let i = 0; i < 8; i++) p(8, 3 + i, PAL.steelLight)
    p(6, 10, PAL.steel)
    p(7, 10, PAL.gold)
    p(9, 10, PAL.gold)
    p(10, 10, PAL.steel)
    p(8, 12, PAL.wood)
    p(8, 13, PAL.woodDark)
  } else if (kind === 'briar') {
    p(4, 12, PAL.treeDark)
    p(6, 10, PAL.tree)
    p(8, 8, PAL.treeLight)
    p(10, 6, PAL.tree)
    p(12, 5, PAL.treeDark)
    p(7, 9, PAL.cloth)
    p(11, 6, PAL.cloth)
  } else if (kind === 'bolt') {
    p(9, 2, PAL.sunCore)
    p(8, 3, PAL.sun)
    p(7, 4, PAL.sun)
    p(8, 5, PAL.sun)
    p(7, 6, PAL.tooth)
    p(6, 7, PAL.sun)
    p(7, 8, PAL.gold)
    p(6, 9, PAL.goldDark)
    p(5, 10, PAL.gold)
    p(6, 11, PAL.goldDark)
    p(5, 12, PAL.gold)
  } else if (kind === 'flag') {
    p(5, 3, PAL.wood)
    p(5, 4, PAL.wood)
    p(5, 5, PAL.woodDark)
    p(5, 6, PAL.wood)
    p(5, 7, PAL.wood)
    p(5, 8, PAL.woodDark)
    p(5, 9, PAL.wood)
    p(5, 10, PAL.wood)
    p(5, 11, PAL.wood)
    p(5, 12, PAL.woodDark)
    p(6, 4, PAL.cloth)
    p(7, 4, PAL.cloth)
    p(8, 5, PAL.cloth)
    p(9, 5, PAL.cloth)
    p(6, 6, PAL.clothDark)
    p(7, 6, PAL.cloth)
    p(8, 6, PAL.cloth)
  }
  return pix
}

