# Rev2 validation fixes (Game Dev, 2026-11-26)
Blockers: meta.ts array effects + {id,level} prereqs; modulePages TAVERN_DEBT import; tsc cleanups (sim.ts dead check/unused import, continueRun wired).
Features wired: Resume button + stale snapshot cleared on New run; Second Wind revive (40% HP); Royal Waymark/Charter start wave (60% skipped gold); relic splash after won wave; Relic Chamber (shop) + relic collection (main menu) using chest_chamber; relic spin/bob/sparkle with juice.relic timings, tap-to-collect, no collect after death.
UI: ui_kit2 buttons/panels, font_letters ink/cream, icons atlas HUD, icons_stats recap rows with count-up, tavern barkeep, compact crown tree, shop Tap/Castle pages, shop header bug.
Removed placeholders (moved to /workspace/studio-rev/removed-placeholders): sprites/*, manifest.json, font/pebble, ui icon_*/parchment/wood/button*.
Kept (no final art yet): bg/field, bg/cloud, bg/book, ui/briar.
Tests: retargeted keenTap -> cr_royal_seal/cr_sc_might; wave-1 crowns test -> wave 2 (economy.json pays 0 at W=1).
Known: freshRun pacing tests fail (run 1 = 8.5-10.5 min vs 5-7); Gem Purse has no gem currency to grant.
QA hook: window.__tapkeep only when URL has ?qa.
