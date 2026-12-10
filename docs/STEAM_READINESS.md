# TapKeep — Steam Readiness & Shipping Research Guide (#23)

This document maps TapKeep's current architecture (Phaser 3.90 + TypeScript + Vite + Electron, 640×360 logical buffer, `SaveData` v5) to everything required for a clean Steam Next Fest demo and full Steam launch.

---

## 1. Steamworks SDK & Electron Integration

- **Recommended Bridge:** `steamworks.js` (Rust/N-API native addon for Electron) initialized in Electron's main process **before** `BrowserWindow` creation so the Steam Overlay hooks cleanly into Chromium/ANGLE. Declared as an `optionalDependency` so installs/CI still succeed when the native addon cannot load.
- **Shipped skeleton (code):**
  - `electron/main.cjs` — `try/catch` `steamworks.init(TAPKEEP_STEAM_APP_ID || 480)`; IPC for unlock / overlay / id / language / cloud.
  - `electron/preload.cjs` — `window.tapkeepShell.steam` bridge.
  - `src/steam/Steamworks.ts` — `createSteamClient()` with safe browser/Vitest no-ops.
  - `src/steam/bindSteam.ts` — `onAchievement` → unlock + boot replay of `save.data.achievements`; overlay poll pauses `RunSim`.
- **IPC Surface (`preload.cjs`):** Expose a narrow read/write bridge:
  - `steam.unlockAchievement(id: string)` → maps 1-to-1 from `src/modules/achievements.ts` IDs.
  - `steam.isOverlayEnabled()` → auto-pause `RunSim` (`sim.paused = true`) while the overlay is up.
  - `steam.getSteamId()` / `steam.getLanguage()` → display/telemetry hooks.
- **Dev Fallback:** Keep `steam_appid.txt` (480 for Spacewar testing, replaced by your real AppID before Depot upload) out of production bundles (gitignored) and gracefully no-op in browser/Vitest/non-Steam portable builds.

---

## 2. Steam Cloud Saves (`SaveData` v5)

- **Save Path:** Configure Electron `app.getPath('userData')` (`%APPDATA%/TapKeep/save.json` on Windows, `~/.config/TapKeep/save.json` on Linux/Steam Deck) as the Auto-Cloud root in Steamworks → *Steam Cloud*.
- **Conflict Safety:**
  - `SaveData` v5 already runs deterministic schema migrations (`v1 → v5`) with Crown refunds and `sanitizeAscensionMods`.
  - Add a `savedAt` ISO/epoch timestamp and atomic write (`save.json.tmp` → rename) in the Electron storage backend so sudden crashes or Steam Cloud syncs never truncate JSON.
- **Quota:** Keep save payloads under 64 KB (current JSON is ~4–8 KB); never store telemetry CSV dumps in the Cloud-synced directory.

---

## 3. Steam Achievements Mapping

- Wire `session.bus.on('onAchievement', ({ id }) => window.steam?.unlockAchievement(id))` in `BootScene.ts`.
- Create matching API names in Steamworks Partner Portal for every achievement in `src/modules/achievements.ts`, plus 64×64 color (unlocked) and grayscale (locked) pixel-art icons exported with `#2a1a14` outlines.
- On boot, replay already-earned local `save.data.achievements` to Steamworks so offline play syncs seamlessly on reconnect.

---

## 4. Storefront & Library Art Assets (Required Dimensions)

Export crisp, upscaled pixel art (nearest-neighbor integer scaling, zero blurry bilinear smudges) for:
- **Header Capsule:** `920×430`
- **Small Capsule:** `462×174`
- **Main Capsule:** `1232×706`
- **Vertical Capsule:** `748×896`
- **Library Capsule:** `600×900` (with logo clearly readable at thumbnail size)
- **Library Hero:** `3840×1240` + **Library Logo:** `1280×720` transparent PNG
- **Screenshots:** Minimum 5 at `1920×1080` (3× integer scale of `640×360`) showing: (1) mid-wave combat with Keep Archers & War Horn, (2) Dread Colossus Phase 1 shield / Phase 2 split, (3) Shop Doctrine fork, (4) Relic Chamber Set-Chase HQ, (5) Legacy Sanctum & Ascension Ladder.

---

## 5. Steam Deck & Input Verification

- **Resolution:** Native `1280×800` (2× integer scale of `640×360` = `1280×720` with clean 40px top/bottom letterbox or centered viewport).
- **Input:** TapKeep's pointer-first loop works well with Steam Deck **Touchscreen** and **Right Trackpad as Mouse**, plus keyboard shortcuts (`Q` War Horn, `F` Speed, `A` Auto-Next, `1–4` Shop Tabs, `Space/Enter` Next Wave, `Esc` Pause/Back). Ship an official Steam Input layout mapping `A` = Click, `RT` = Rapid Tap, `LB/RB` = Shop Tabs, `Y` = War Horn (`Q`), `Start` = Pause.
- **Linux Build:** Ship a native Linux x64 AppImage/tarball depot alongside Windows x64 so Steam Deck runs natively without Proton overhead (or test cleanly under Proton Experimental).

---

## 6. Demo vs. Full Build & Pre-Launch QA Checklist

- **Demo Scope (Next Fest):** Cap runs at Wave 20 (Goblin King + Siege Troll) with Save Transfer enabled (`SaveData` v5 seamlessly imports into the Full AppID).
- **Windows Signing:** Sign the Electron `.exe` with an EV or Azure Trusted Signing certificate to avoid Windows SmartScreen warnings for streamers and press.
- **Automated Gate Before Every Steam Depot Push:**
  1. `npx tsc --noEmit` (0 errors)
  2. `npx vite build` (clean production bundle)
  3. `npx vitest run` (all suites green, including `freshRun.test.ts` 5–7 min pacing & `softWallLegacyHarness.test.ts`)
  4. `python3 tools/art/enemy_pack.py validate` (all atlases valid)
  5. `npx tsx tools/balance/telemetry_report.ts --seeds 3 --max-wave 80` (spot-check W1–80 kill-time & clear-rate bands)
