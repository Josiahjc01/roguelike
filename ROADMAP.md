# Tapkeep roadmap

Phase 1 is the tap loop, a small data-driven shop, a small meta tree, original pixel art, the dev bench, and the `Big` number seam. Later phases should add content through the data files, not by rewriting combat.

## Phase 2 — the tree gets wide

- Grow `src/game/data/upgrades.ts` and `src/game/data/meta.ts` into a large branchy tree. Prerequisites and effects are already data.
- More hand upgrades (tap flat, tap percent, crit). Castle and yard effects stay support: they buy time or a sliver of a tap, they do not swing for you.
- When a single rank bonus no longer fits in a safe integer, store that effect amount as `Big` too. `derive()` already emits `Big` for tap damage and max HP.
- In-run build identities: a crit tapper, a briar tapper, a poor tapper who bought the gate. Still no auto-attacker.
- Fill `src/game/data/relics.ts` and raise `RunSim.luck`. Wave clear already calls `rollRelicDrop`, and held relics already flow through `derive()` as run-only modifiers. Phase 1 ships an empty catalog, so nothing drops yet.

## Phase 3 — more horde, more meadows

- New enemy defs in `src/game/data/enemies.ts` plus a matching atlas key. The dev menu spawns whatever is in that list.
- Biome backgrounds beside `public/assets/bg/field.png`. The battlefield stays 640×360.
- Bosses on a longer cadence, with one extra mechanic each (a slam, a split, a shield) expressed as data, not a new scene.
- Elite size (32×32) is already in the atlas contract.

## Phase 4 — sound and feel

- Music and tap/hit/gate stingers. Keep them behind an interface the way Steam is, so mute is a setting next to the rattle slider.
- Another pass on `src/game/data/juice.json` only. Do not hardcode shake or hitstop in the sim.
- Screen reader labels for the shop and meta nodes. The game is already pointer-driven, so keyboard and switch access can sit on the same controls.

## Phase 5 — Steam, balance, telemetry

- Replace `createSteamClient()` with a real Steamworks binding. Achievements for waves, crowns, and boss kills already have a method to call.
- Optional `SaveBackend` that prefers `readCloud` / `writeCloud` and falls back to local storage. The save document already serializes crowns as `Big` text.
- Run telemetry: the wave CSV columns (`kill_time_s`, `gold_earned`, `castle_damage_taken`) are the seed of a balance export. Aggregate them, do not add a second economy.
- Re-tune `src/game/balance.ts` and `src/modules/waveScaling.ts` against `test/freshRun.test.ts` whenever counts or costs change. A fresh run stays 5 to 7 minutes. Each later run, after spending crowns on the crown tree, stays 3 to 4.5 minutes longer than the previous one.
