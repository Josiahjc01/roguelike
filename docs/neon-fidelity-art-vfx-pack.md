# TapKeep — Neon Fidelity Art, Tavern Anims (#10) & Legacy Sanctum VFX (#19) Pack

**Applies Directly On Top Of:** `tapkeep-fresh-handoff.zip` (Git SHA `30753915d8eb750a46814d66e1d6809cb9fe53c7`, PR #26)  
**Covers:**
- **Item #10 — Tavern NPC & Candle Sprite Animations**
- **Item #19 — Legacy Sanctum Heavy VFX + Observatory Plate**
- **Item #29 — High-Fidelity 1× Nearest-Neighbor Remakes (`docs/neon-sprite-remake-list.md`)**

**Verification:** `content_lint.py` (clean) · `enemy_pack.py validate` (clean) · `npx tsc --noEmit` (0 errors) · `npx vite build` (109 modules) · `npx vitest run` (**27/27 files, 117/117 tests passing**)

## What's Included

1. **Item #10 — Tavern NPC & Candle Animations (`tavern_candles.png/.json`, `tavern_npcs_anim.png/.json`, `BootScene.ts`, `tavern.ts`):**
   - 4-frame flickering Nano Banana beeswax candle strip (`candle_0..3`, 24×24, `tavern_candles:flicker` at 6 fps) placed along the tavern counter & tables.
   - 12-frame breathing idle animation atlas (`tavern_bartender_idle_0..3`, `tavern_patron_rich_idle_0..3`, `tavern_spy_idle_0..3`, 96×128, 4 fps) preserving original `tavern_npcs.png/.json` frame names untouched.
   - Fully Reduced-Motion safe (freezes cleanly on frame 0 when Reduced Motion is enabled).
2. **Item #19 — Legacy Sanctum Heavy VFX (`legacy_sanctum.png`, `legacy_vfx.png/.json`, `BootScene.ts`, `legacy.ts`):**
   - Crisp 640×360 Nano Banana astral observatory plate (`legacy_sanctum.png`).
   - 8-frame rotating/pulsing golden-cyan astral star rune orb atlas (`orb_0..7`, 32×32, `legacy_vfx:pulse` at 8 fps) wired behind the Heart of Legacy + flanking observatory pillars (Reduced-Motion safe).
3. **Item #29 — Priority Fidelity Remakes (1× nearest-neighbor, hard pixel edges, zero soft AA blur):**
   - `public/assets/bg/field.png` (640×360, top sky snapped cleanly to unified `#aaccdf` `C.sky` token)
   - `public/assets/bg/field_twilight.png`, `field_swamp.png`, `field_night.png` (640×360 crisp nearest-neighbor plates)
   - `public/assets/ui/logo_still.png` (233×78 razor-sharp pixel wordmark)
   - `public/assets/bg/sun.png` (48×48), `cloud.png` (64×28 hard-edge alpha), `public/assets/ui/war_horn.png` (20×20)

## How to Apply

Unzip directly into your TapKeep repo root (overwriting matching paths) and run:
```bash
npx tsc --noEmit && npx vitest run && python3 tools/balance/content_lint.py
```

## Included Files
- `public/assets/bg/cloud.png`
- `public/assets/bg/field.png`
- `public/assets/bg/field_night.png`
- `public/assets/bg/field_swamp.png`
- `public/assets/bg/field_twilight.png`
- `public/assets/bg/sun.png`
- `public/assets/legacy/legacy_sanctum.png`
- `public/assets/legacy/legacy_vfx.json`
- `public/assets/legacy/legacy_vfx.png`
- `public/assets/ui/logo_still.png`
- `public/assets/ui/tavern_candles.json`
- `public/assets/ui/tavern_candles.png`
- `public/assets/ui/tavern_npcs_anim.json`
- `public/assets/ui/tavern_npcs_anim.png`
- `public/assets/ui/war_horn.png`
- `src/game/view/BootScene.ts`
- `src/game/view/screens/legacy.ts`
- `src/game/view/screens/tavern.ts`
- `test/neonFidelityArtPack.test.ts`
