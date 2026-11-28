# Tapkeep v3: UI rebuild

Every screen was rebuilt in the parchment-and-wood style (cream modal, chunky dark-brown titles, wood folder tabs,
framed icon tiles, level pips, brown/gold/grey price buttons, slim scrollbars).

## Screens (each one reachable from the UI and from Dev menu > SCREENS)
- Main menu (MetaScene): Play/Resume, New run (confirm), Crown Tree, Relics, Bestiary, Feats, Stats, Settings, Quit (desktop only).
- HUD: wood top bar (gold, crowns, gems, castle HP bar, wave, kills, pause), wood frame, bottom bar with 4 quick-buy slots and the held-relic strip.
- Shop with Tap / Castle / Environment / Run Stats tabs, Tavern / Lab / Relics buttons, and Next wave.
- Wave recap with count-up, Relic splash, Relic Chamber (hover lift, inspect with live before/after stats), Relic Collection (x/24, silhouettes).
- Tavern (barkeep, loan, settle, spy) and Research Lab.
- Settings: master/SFX/music volume, screenshake (default 25%), reduced motion, damage numbers, window scale, fullscreen, show FPS, reset save with confirm. All saved.
- Feats (18), Bestiary (9 enemies), Stats, Pause (Esc), Retreat and Save & quit confirms, Game over with Try again.

## New code
- src/game/view/kit3.ts: UI toolkit. src/game/view/screens/*: one drawer per screen. src/game/view/runLauncher.ts.
- public/assets/ui/ui_kit3.png/json: original pixel art, made by tools/art/ui_kit3.py.
- electron: IPC for fullscreen, window scale and quit.

## Fixes
- Upgrade prereqs are objects ({id, level}): they had been treated as strings, so upgrades with a prereq could never be bought.
- 'cap'/'ratio' curve effects gave NaN stats (Shingles, Moat, Bomb Shelter, Frenzy Bell). They now use diminishing/exponential curves.
- Research effects were all null because their stat names were never mapped. They now apply, and the wave gate is enforced.
- Environmental effects had no way to buy them. Added a gem currency (every 5th wave plus bosses) and 3 seeded offers per 5-wave block.

# v4: typography
- New original pixel font `font_ui` (tools/art/font_ui.py → public/assets/ui/font_ui.png + 3 BMFont XMLs):
  mixed case, 7px caps / 5px x-height / 2px descenders, 1px letter gaps, digits and `& ; > < " = [ ] * # _`.
  Weights: regular (body), bold (baked strokes, names/buttons), title (bold + baked 1px dark outline, used at an exact 2x).
- Colours: body ink #5a3a28, names #4a2e22, titles light-brown fill #a8743e inside the dark outline, cream on wood with a 1px dark drop shadow.
- No forced uppercase; integer font scales only; button/badge text re-centred; badges get more padding.
- Crown Tree hint text now depends on the node's state (fully upgraded / buy the parent node first / tap the node again / N more crowns).
- The old font_letters files are no longer shipped (the originals stay in /workspace/art/ui).
