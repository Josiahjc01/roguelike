# TapKeep — Complete 25-Item Studio Roadmap Bundle (Waves 1–4)

**Applies Directly On Top Of:** `tapkeep-gemini-handoff.zip` (commit `2320f03f1a29ef5f72211b1a833423afdec88d26`)  
**Covers:** All 25 roadmap items (`#1` through `#25`) in a single drop-in archive.  
**Verification:** `npx tsc --noEmit` (0 errors) · `npx vite build` (104 modules, clean) · `npx vitest run` (**23/23 files, 102/102 tests passing**) · `python3 tools/art/enemy_pack.py validate` (clean)

## How to Apply

Unzip directly into your TapKeep repo root (overwriting matching paths) and run:
```bash
npx tsc --noEmit && npx vitest run && python3 tools/art/enemy_pack.py validate
```

## Included Files
- `README.md`
- `docs/STEAM_READINESS.md`
- `public/assets/castle/keep_archer.png`
- `public/assets/enemies/aegis_warden.json`
- `public/assets/enemies/aegis_warden.png`
- `public/assets/enemies/blight_nest.json`
- `public/assets/enemies/blight_nest.png`
- `public/assets/enemies/dread_colossus.json`
- `public/assets/enemies/dread_colossus.png`
- `public/assets/enemies/frenzy_raider.json`
- `public/assets/enemies/frenzy_raider.png`
- `src/game/data/effects.ts`
- `src/game/data/enemies.ts`
- `src/game/data/json/crown_prestige_tree.json`
- `src/game/data/json/economy.json`
- `src/game/data/json/environmental_effects.json`
- `src/game/data/json/legacy_prestige.json`
- `src/game/data/json/relics.json`
- `src/game/data/relics.ts`
- `src/game/data/scout.ts`
- `src/game/data/waves.ts`
- `src/game/events/types.ts`
- `src/game/save/save.ts`
- `src/game/sim/derive.ts`
- `src/game/sim/freshRun.ts`
- `src/game/sim/sim.ts`
- `src/game/view/BootScene.ts`
- `src/game/view/GameScene.ts`
- `src/game/view/game/autoNextPolicy.ts`
- `src/game/view/game/combatBars.ts`
- `src/game/view/game/hudFormat.ts`
- `src/game/view/game/overlayNav.ts`
- `src/game/view/relicChamber.ts`
- `src/game/view/screens/ascension.ts`
- `src/game/view/screens/bestiary.ts`
- `src/game/view/screens/shop.ts`
- `src/modules/ascension.ts`
- `src/modules/biomeRules.ts`
- `src/modules/buildIdentity.ts`
- `src/modules/hubSynergies.ts`
- `src/modules/legacyPrestige.ts`
- `test/atlas.test.ts`
- `test/contentCast.test.ts`
- `test/gameplayImprovements.test.ts`
- `test/recap.test.ts`
- `test/softWallLegacyHarness.test.ts`
- `test/wave1CombatDepth.test.ts`
- `test/wave2Systems.test.ts`
- `test/wave3BalanceAndAudit.test.ts`
- `test/wave4PolishAndArch.test.ts`
- `tools/art/enemy_pack.py`
- `tools/balance/telemetry_report.ts`
