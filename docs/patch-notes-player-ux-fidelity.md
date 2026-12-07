# TapKeep patch notes — player UX & fidelity

Shipped on `main` (Cursor lane playtest batch). Neon remake list: [`docs/neon-sprite-remake-list.md`](./neon-sprite-remake-list.md) (also in repo `docs/neon-sprite-remake-list.md`).

## What changed for players

1. **Main menu** — livelier motion (staggered settle, gold breath line, animated sun + faster clouds).
2. **720p–4K crisp scale** — integer nearest-neighbor zoom; buffer stays 640×360. Neon remake list documents soft assets.
3. **Crown Tree + Legacy** — drag / scroll pan; Crown footer reserved so nodes no longer cover detail text.
4. **FPS limiter** — runtime changes now flip Phaser `hasFpsLimit` (was broken after boot).
5. **Text** — prefers bitmap UI fonts; Silkscreen fallback at resolution 1 (less blur).
6. **Bestiary** — scrollable grid; detail footer separated from cards.
7. **Wave cleared** — left player stats / right defeated; wider modal fills the screen.
8. **Buttons** — clearer push-in press (squash + 2px content shift).
9. **Tavern** — NPC hover info bubbles; no full-screen flash on tab redraw; loans W10 / spy W13 / gamble W15.
10. **Gamble** — typed wager prompt + always-available Rules popup.
11. **Spy** — clear SUCCESS / FAIL outcome text.
12. **Lab** — research *studies* for waves (basic ~1–2, longer later) before the rank applies; Back to shop works.
13. **Enemy HP bars** — thicker, outlined, easier to read.
14. **In-wave progress bar** on the bottom strip.
15. **Hub synergies** — what they do + how to keep them (shop footer + Stats tab).
16. **Sky** — one sky-blue token; moving clouds; animated sun.
17. **Bottom bar** — richer combat detail line.
18. **Settings sliders** — smooth knob drag without full-screen redraw.
19. **Shop tab** — “Keep” label → **Castle**.
20. **War Horn** — locked until first boss kill; unlock splash explains it.
21. **Unlock splashes** — loans / spy / gamble / horn when each gate opens.

## Left for Neon

- Tavern NPC / candle sprite anims (#10)
- Legacy Sanctum heavy VFX (#19)
- Remakes listed in `neon-sprite-remake-list.md`

## Prefs honored

- No invented music
- Major screenshots only (none required for this wiring pass)
- Merged to `main`
