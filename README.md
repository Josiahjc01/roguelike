# Tapkeep

Tapkeep is a tap-first incremental castle defense. Goblins march in from the right. You tap them. Anything that reaches the gate bites it. Between waves you spend gold. When the gate falls, crowns buy permanent buffs for the next run.

The in-game name lives in one constant, `GAME_TITLE` in `src/game/config.ts`. The title screen and the browser tab read it. This README, `index.html`, and `package.json` use the same name.

## Play

```bash
npm install
npm run dev
```

Open the printed local URL. The game buffer is **640×360** and stays that size. Settings can pick Auto, 1×, 2×, 3×, or 4×, which only changes how the window is scaled. On a large window Auto integer-scales with nearest-neighbor filtering. On a phone narrower than 640 CSS pixels it scales to fit, still nearest-neighbor, so the whole gate stays on screen. Landscape is the comfortable way to play. Touch and mouse both use pointer events. Nothing important is hover-only.

A fresh run, tapping about four times a second and buying only hand upgrades, is tuned to last 5 to 7 minutes. Each later run that spends its crowns on the crown tree lasts 3 to 4.5 minutes longer than the one before it. Castle walls, research, tavern loans, and collectibles reset every run. Only crowns and the crown tree carry over. The shop opens only after a wave is cleared, and only after the wave-results parchment: tap accuracy, wasted taps, kills by enemy with their sprites, and gold gained. Continue opens the shop. You cannot buy during a wave. Lifetime stats are a separate screen.

## Desktop

```bash
npm run desktop
```

Builds the web bundle and opens it in Electron. `npm run build:desktop` produces an unpacked Electron directory under `release/`.

Steam achievements and cloud saves go through `src/steam/Steamworks.ts`. Phase 1 always uses the stub. Saves currently use `localStorage` behind `SaveBackend` in `src/game/save/storage.ts`.

## Checks

```bash
npm run typecheck
npm test
npm run lint:content
npm run build
```

`lint:content` runs `tools/balance/content_lint.py` (enemy/relic/crown integrity plus orphan `public/assets` check). Vitest also covers orphans in `test/orphanAssets.test.ts`.

## Data

| What | Where |
| --- | --- |
| Title and internal resolution | `src/game/config.ts` |
| Combat tuning and the first-run target | `src/game/balance.ts` |
| Enemies | `src/game/data/enemies.ts` |
| In-run upgrades | `src/game/data/upgrades.ts` |
| Permanent meta nodes | `src/game/data/meta.ts` |
| Wave composition | `src/game/data/waves.ts` |
| Hit flash, particles, shake, hitstop | `src/game/data/juice.json` |
| Big numbers (HP, damage, gold, crowns, costs) | `src/game/num/Big.ts` |
| Procedural SFX presets | `src/game/audio/sfx.ts` |
| Relic catalog (empty until Phase 2) | `src/game/data/relics.ts` |
| Settings, stats, feats, walls, tavern, lab, wave curve | `src/modules/` |

`Big` wraps [break_eternity.js](https://github.com/Patashu/break_eternity.js). Saves store crowns with `Big.toJSON()`. The UI prints `999`, `1.2K`, `3.4M`, then scientific notation (`1.23e16`).

Combat emits `onHit`, `onCrit`, `onKill`, `onMiss`, `onCastleDamaged`, `onPurchase`, `onUiClick`, `onWaveStart`, `onWaveEnd`, and `onRunEnd` on `src/game/events/bus.ts`. Settings, feats, walls, the tavern, and the lab use the same bus (`onSettingsChanged`, `onAchievement`, `onRequestCastleUpgrade`, `onRequestTavernLoan`, `onRequestResearch`). Juice and the sound board listen. Neither lives inside the damage formula. Screenshake is off on taps. Castle hits and boss deaths nudge the battlefield by 1–2 pixels, multiplied by the rattle slider (including off). Sound is synthesized in the repo (square, saw, sine, and noise), with a small pitch jitter each play. The sound slider is saved next to the rattle slider.

Gold is run state. Crowns and the crown tree are the meta save. Castle walls, research ranks, tavern debt, and collectibles reset when a run ends. Rolls in a run use the one seeded generator on `RunSim`.

## Art

Runtime files live under `public/assets/` by domain: `enemies/`, `castle/`, `bg/`, `ui/`, `relics/`, `legacy/`, `fonts/`. Source plates for the Gemini packer stay in `art/gemini-stills/` (not shipped as plates). Every file under `public/assets` must be loaded from `BootScene` or CSS, or listed in the orphan allowlist — do not reintroduce retired scaffolding (`bg/plates/`, `gemini_manifest.json`, old `ui/gemini_*` / `ui/castle` scraps).

Enemy atlases are JSON Hash + horizontal PNG strips. Pivot is bottom-center. Standard frames, at 10 fps: idle 4, walk 6, hit 2, a white flash frame, death 5. Sizes: 24×24 grunts, 32×32 elites, 48×48 bosses, 64×80 castle. Gameplay asks for animations by name (`goblin_grunt:walk`). Pack/validate with `tools/art/enemy_pack.py`; hub stills with `tools/art/gemini_pack.py`.

The UI font is Pebble (bitmap) plus Silkscreen for CSS. No third-party sprite packs.

## Dev menu

Backtick or F1, or the **Dev** button (needed on a phone). New commands are `registerDevCommand()` calls in `src/game/dev/commands.ts`. The panel lays itself out.

Included: gold and crowns (including a 1.5M gold button so the formatter is visible), wave jump, skip to the shop, spawn any enemy or the boss, god mode, instakill, tap damage, crit chance, time scale 0.25×–4×, unlock or reset upgrades and meta, wipe save, FPS, hitboxes, QA auto-tap (not a player upgrade), and a per-wave CSV. `kill_time_s` is seconds from the wave start to the latest kill. `gold_earned` and `castle_damage_taken` are that wave only, serialized with `Big` so large values survive.

## Layout

| Area | Owns |
| --- | --- |
| `src/game/sim` | Headless run simulation |
| `src/game/view` | Phaser scenes (`BootScene`, `GameScene`, `MetaScene`, …) |
| `src/game/view/screens` | Overlay UIs (shop, tavern, settings, …) |
| `src/game/view/game` | In-run HUD helpers |
| `src/game/data` (+ `json/`) | Catalogs and balance JSON |
| `src/modules` | Feature systems on the event bus (`bind.ts` wires them) |
| `src/game/audio`, `save`, `events`, `dev` | SFX, persistence, bus, QA bench |
| `public/assets` | Shipped art loaded at boot |
| `art/` | Source plates / packer inputs (not a second runtime tree) |
| `tools/art`, `tools/balance` | Packers and content lint |
| `test/` | Vitest (includes orphan-asset guard) |
| `docs/` | Integration notes; play/tune pointers stay in this README |
| `electron/` | Desktop shell |

Ownership rule of thumb: **data** describes content, **modules** apply rules on the bus, **view/screens** draw and call modules, **BootScene** is the only place that registers shipped asset paths.

## Data / Art Enemy Atlas Toolchain (`tools/art/enemy_pack.py`)

Use `tools/art/enemy_pack.py` to scaffold, pack, and CI-validate enemy sprite sheets (24×24 grunts, 32×32 elites/summoners, 48×48 bosses):

```bash
# Scaffold a stub enemy pack (PNG + Phaser JSON Hash with idle/walk/hit/death + optional special)
python3 tools/art/enemy_pack.py scaffold <enemy_id> --size 32 --special

# Pack a Nano Banana / raster character image into an animated horizontal strip + JSON Hash
python3 tools/art/enemy_pack.py pack <enemy_id> <input_image> --size 48 --special --flip-x

# Validate all enemies in economy.json (frame counts, pivot (0.5, 1), PNG/JSON bounds, special_0..2 requirement)
python3 tools/art/enemy_pack.py validate
```
