import { resolve } from 'node:path'
import {
  drawBat,
  drawBook,
  drawBoss,
  drawButton,
  drawCastle,
  drawCastleCollapse,
  drawField,
  drawGoblin,
  drawIcon,
  drawImp,
  drawPanel,
  drawSquire,
  drawSulk,
  neutralOf,
} from './art/cast.js'
import { writeFont } from './art/font.js'
import {
  PAL,
  Pix,
  STANDARD_ANIMS,
  atlasJson,
  buildStrip,
  outline,
  packStrip,
  plantFeet,
  pose,
  writeJson,
  writePng,
  type AnimMap,
  type Pose,
} from './art/lib.js'

const root = resolve('public/assets')

function writeCharacter(
  key: string,
  w: number,
  h: number,
  draw: (pix: Pix, framePose: Pose) => void,
  animations: AnimMap = STANDARD_ANIMS,
  extra?: (frames: Pix[]) => void,
): Pix[] {
  const frames = buildStrip(w, h, draw, neutralOf(draw))
  extra?.(frames)
  writePng(`${root}/sprites/${key}.png`, packStrip(frames))
  writeJson(`${root}/sprites/${key}.json`, atlasJson(key, w, h, animations))
  return frames
}

const strips = {
  goblin: writeCharacter('goblin', 24, 24, drawGoblin),
  imp: writeCharacter('imp', 24, 24, drawImp),
  moonbat: writeCharacter('moonbat', 24, 24, drawBat),
  sulkcap: writeCharacter('sulkcap', 32, 32, drawSulk),
  bogtyrant: writeCharacter('bogtyrant', 48, 48, drawBoss),
  squire: writeCharacter('squire', 24, 24, drawSquire),
  castle: writeCharacter(
    'castle',
    64,
    80,
    (pix, framePose) => drawCastle(pix, framePose, false),
    { ...STANDARD_ANIMS, damaged: { start: 18, length: 4, repeat: -1 } },
    (frames) => {
      for (let i = 0; i < 5; i++) {
        const pix = new Pix(64, 80)
        drawCastleCollapse(pix, i)
        outline(pix)
        plantFeet(pix)
        frames[13 + i] = pix
      }
      for (let i = 0; i < 4; i++) {
        const pix = new Pix(64, 80)
        drawCastle(pix, pose({ bob: i % 2 ? -1 : 0, step: i }), true)
        outline(pix)
        plantFeet(pix)
        frames.push(pix)
      }
    },
  ),
}

writePng(`${root}/bg/field.png`, drawField())
writePng(`${root}/bg/book.png`, drawBook())
writePng(`${root}/ui/parchment.png`, drawPanel(PAL.parchment, PAL.parchmentDeep, PAL.parchment))
writePng(`${root}/ui/wood.png`, drawPanel(PAL.wood, [58, 36, 24, 255], [107, 68, 44, 255]))
writePng(`${root}/ui/button.png`, drawButton(false, false))
writePng(`${root}/ui/button_down.png`, drawButton(true, false))
writePng(`${root}/ui/button_dim.png`, drawButton(false, true))
for (const icon of ['gold', 'heart', 'skull', 'crown', 'sword', 'briar', 'bolt', 'flag']) {
  writePng(`${root}/ui/icon_${icon}.png`, drawIcon(icon))
}

const cloud = new Pix(48, 20)
cloud.fillEllipse(16, 10, 14, 8, [255, 255, 255, 230])
cloud.fillEllipse(30, 12, 12, 7, [255, 255, 255, 230])
cloud.fillEllipse(18, 14, 10, 4, [210, 228, 236, 200])
writePng(`${root}/bg/cloud.png`, cloud)

const briar = new Pix(32, 16)
for (let x = 2; x < 30; x++) {
  const y = 10 + Math.round(Math.sin(x / 3) * 2)
  briar.set(x, y, PAL.treeDark)
  briar.set(x, y + 1, PAL.tree)
  if (x % 5 === 0) briar.set(x, y - 2, PAL.cloth)
}
outline(briar)
writePng(`${root}/ui/briar.png`, briar)

writeFont(`${root}/font/pebble.png`, `${root}/font/pebble.xml`)

writeJson(`${root}/manifest.json`, {
  characters: Object.keys(strips),
  images: [
    { key: 'field', path: 'bg/field.png' },
    { key: 'book', path: 'bg/book.png' },
    { key: 'cloud', path: 'bg/cloud.png' },
    { key: 'parchment', path: 'ui/parchment.png' },
    { key: 'wood', path: 'ui/wood.png' },
    { key: 'button', path: 'ui/button.png' },
    { key: 'button_down', path: 'ui/button_down.png' },
    { key: 'button_dim', path: 'ui/button_dim.png' },
    { key: 'briar', path: 'ui/briar.png' },
    ...['gold', 'heart', 'skull', 'crown', 'sword', 'briar', 'bolt', 'flag'].map((name) => ({
      key: `icon_${name}`,
      path: `ui/icon_${name}.png`,
    })),
  ],
  font: { key: 'pebble', image: 'font/pebble.png', xml: 'font/pebble.xml' },
})

writePng(resolve('art/contact-sheet.png'), contactSheet(strips))
console.log('art written')

function contactSheet(all: Record<string, Pix[]>): Pix {
  const order = ['goblin', 'imp', 'moonbat', 'squire', 'sulkcap', 'bogtyrant', 'castle']
  const scale = 3
  let height = 4
  for (const key of order) height += all[key][0].h * scale + 6
  const width = 18 * 48 * scale
  const out = new Pix(width, height)
  out.fillRect(0, 0, width, height, [28, 22, 32, 255])
  let y = 4
  for (const key of order) {
    const frames = all[key]
    const fh = frames[0].h
    frames.forEach((frame, index) => blitScaled(out, frame, 4 + index * (frame.w * scale + 2), y, scale))
    y += fh * scale + 6
  }
  return out
}

function blitScaled(dst: Pix, src: Pix, ox: number, oy: number, scale: number): void {
  for (let y = 0; y < src.h; y++) {
    for (let x = 0; x < src.w; x++) {
      const c = src.get(x, y)
      if (c[3] === 0) continue
      dst.fillRect(ox + x * scale, oy + y * scale, scale, scale, c)
    }
  }
}
