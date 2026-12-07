import { ENEMIES } from '../../data/enemies'
import { session } from '../../session'
import { atlases } from '../assets'
import { Btn, C, card, divider, modal, scrollList, txt } from '../kit3'
import type { ScreenCtx } from './common'

let selected = ENEMIES[0]?.id ?? ''

const TACTIC_TIP: Record<string, string> = {
  goblin_grunt: 'Frontline raider — build Tap Damage early to clear packs fast.',
  goblin_sprinter: 'Fast & fragile — tap immediately before it slips past your cursor!',
  shieldbearer: 'Heavy shield blocks 50% damage — buy Shield Cracker to pierce it.',
  bomb_goblin: 'Explodes on gate contact — snipe first or invest in Bomb Shelter.',
  mushroom_shaman: 'Channels green heal rings to backline allies — snipe it early!',
  bat_swarm: 'Flies right over your Moat — pair quick taps with Bat Nets.',
  ogre_brute: 'Armored elite bruiser — save Royal War Horn [Q] or crits to melt it.',
  goblin_king: 'Wave 10/40 Boss — drops a guaranteed Relic on your first victory!',
  mossy_siege_troll: 'Wave 20/50 Boss — heavy armored slammer; stack Giant\'s Bane & crits.',
  mole_burrower: 'Digs under moat & briars — armored dirt clod; pierce or raw taps melt it.',
  iron_warden: 'Armored flier over moat/briar — late soft-wall refresher; pierce helps.',
  wraith_queen: 'Wave 30/70 Boss — silence aura mutes War Horn; save burst for the mute window.',
  dread_colossus: 'Wave 40/80 Boss — Phase 1 cyan shield (Armor Pierce shreds fast); shatter spawns 2 escorts & unlocks gate-slam.',
  blight_nest: 'Mid-wave summoner — spawns sprinters on a timer until destroyed; burst it down early.',
  aegis_warden: 'Regenerating armored elite — restores HP every few seconds; pair Pierce with War Horn bursts.',
  frenzy_raider: 'Enrages below 50% HP for a fierce speed & bite spike — finish it before it reaches the gate!',
}

const ROW_H = 52
const COLS = 3

/** Bestiary: scrollable grid + detail footer (tabs no longer overlap the card list). */
export function drawBestiary(ctx: ScreenCtx): void {
  const { scene, root, ui } = ctx
  const save = session.save?.data
  const seen = new Set(save?.discovered ?? [])
  const f = modal(scene, root, ui, { w: 520, h: 330, title: 'Bestiary', onClose: ctx.close })
  root.add(txt(scene, f.right - 20, f.y + 14, `${ENEMIES.filter((e) => seen.has(e.id)).length}/${ENEMIES.length}`, 'bold').setOrigin(1, 0))

  const listTop = f.top + 4
  const listH = ROW_H * 4
  const cw = Math.floor((f.w - 34 - 8) / COLS)
  const ch = ROW_H - 4
  const rows = Math.ceil(ENEMIES.length / COLS)

  scrollList(scene, root, ui, {
    id: 'bestiary',
    x: f.left,
    y: listTop,
    w: f.w - 34,
    h: listH,
    rowH: ROW_H,
    count: rows,
    render: (rowIndex, y, c) => {
      for (let col = 0; col < COLS; col++) {
        const i = rowIndex * COLS + col
        const enemy = ENEMIES[i]
        if (!enemy) continue
        const x = f.left + col * (cw + 4)
        const known = seen.has(enemy.id)
        card(scene, c, x, y, cw, ch)
        if (enemy.id === selected) {
          const ring = scene.add.graphics()
          ring.lineStyle(1, C.gold, 1).strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1)
          c.add(ring)
        }
        const art = atlases(scene).get(enemy.artKey)
        if (art) {
          const sprite = scene.add.sprite(x + 20, y + ch - 4, enemy.artKey, `${enemy.artKey}_idle_0`).setOrigin(0.5, 1)
          const big = art.frameHeight > 40
          sprite.setScale(big ? 0.55 : 0.78)
          if (known) sprite.play(`${enemy.artKey}:idle`)
          else sprite.setTintFill(0x6e5a48)
          c.add(sprite)
        }
        const textX = x + 38
        const textW = cw - 44
        const shortName = known ? enemy.name.replace(/^Goblin\s+/i, '').slice(0, 11) : '???'
        c.add(txt(scene, textX, y + 4, shortName, 'bold', known ? C.woodDark : C.steelDark).setMaxWidth(textW))
        const kills = save?.killsByType[enemy.id] ?? 0
        c.add(scene.add.image(textX, y + 18, 'icons', 'icon_skull').setOrigin(0, 0).setScale(0.7))
        c.add(txt(scene, textX + 14, y + 19, known ? String(kills) : '-', 'body', C.woodMid))
        c.add(txt(scene, textX, y + 32, known ? enemy.title : 'Not yet seen', 'body', C.woodMid).setMaxWidth(textW))
        ui.add({
          x,
          y,
          w: cw,
          h: ch,
          onPress: () => {
            selected = enemy.id
            ctx.redraw()
          },
        })
      }
    },
  })

  const by = listTop + listH + 4
  divider(scene, root, f.left, by, f.w - 24)
  const sel = ENEMIES.find((e) => e.id === selected)
  if (sel) {
    const known = seen.has(sel.id)
    const tip = TACTIC_TIP[sel.id] ?? sel.blurb
    const fac = sel.faction.replace('_', ' ')
    const ctr = sel.counters.join('/')
    const line = known
      ? `${sel.name} [${fac} · Counter: ${ctr}]: ${tip}`
      : `???: Defeat or meet one in battle to unlock field notes. Appears from wave ${sel.unlockWave}.`
    root.add(txt(scene, f.left, by + 4, line, 'body').setMaxWidth(f.w - 24))
  }
  new Btn(scene, root, ui, f.x + f.w / 2 - 70, f.y + f.h - 26, 140, 20, { label: 'Close', onPress: ctx.close })
}
