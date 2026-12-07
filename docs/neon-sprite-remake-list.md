# Neon remake list — fidelity hold (720p–4K)

Code keeps the internal buffer at **640×360** and integer-scales with nearest-neighbor so 720p / 1080p / 1440p / 4K stay crisp. Blurry stretch is avoided by preferring integer zoom; non-integer fit only kicks in when the window is smaller than 1×.

This list is for **Neon** art remakes. Cursor does not invent or redraw these packs.

## Priority remakes (stretch / soft edges at high zoom)

| Asset | Path | Why |
| --- | --- | --- |
| Meadow field plate | `public/assets/bg/field.png` | Full-bleed combat + menu fallback; soft edges blow up at 3×–4× |
| Twilight / swamp / night / storm plates | `public/assets/bg/field_*.png` | Same cover scale as field; biome swaps need matching crispness |
| Menu layered meadow | `public/assets/bg/menu_sky.png`, `menu_mountains.png`, `menu_hills.png`, `menu_meadow.png`, `menu_path.png` | Fallback stack when `field` is absent; sky tone should match single sky-blue token |
| Cloud + sun | `public/assets/bg/cloud.png`, `public/assets/bg/sun.png` | Animated in menu/combat; need hard pixel edges for drift/pulse |
| Logo wordmark | `public/assets/ui/logo_still.png` | Hero brand on title; soft AA reads blurry on 4K |
| Castle tiers | `public/assets/castle/castle_tiers.png` (+ JSON) | Large silhouette on the left; upscales every combat frame |
| Keep archer | `public/assets/castle/keep_archer.png` | Tiny battlement figure; 1px errors explode at 4× |
| Enemy atlases (all) | `public/assets/enemies/*.png` | Core combat readability; especially 24×24 grunts |
| UI kits | `public/assets/ui/ui_kit2.png`, `ui_kit3.png` | Buttons/tabs/bars; pressed/hover frames must stay pixel-aligned |
| Chrome still / riveted frame | `public/assets/ui/chrome_still.png`, `frame_riveted.png` | Modals and wood bars |
| Tavern / dice interiors | `public/assets/bg/tavern_interior.png`, `tavern_hub.png`, `dice_interior.png`, `dice_table.png` | Full mid-band plates |
| Tavern NPC stills | `public/assets/ui/tavern_npcs.png` | Hover targets; idle frames left to Neon anim pack (#10) |
| War horn icon | `public/assets/ui/war_horn.png` | Bottom-bar ability chip |
| Bitmap UI font | `public/assets/ui/font_ui.png` (+ XML) | Gamewide text; Code prefers this over Silkscreen canvas text |
| Legacy sanctum plate | `public/assets/legacy/legacy_sanctum.png` | Heavy VFX/art still Neon-owned (#19) |

## Pipeline notes for Neon

1. Author at **integer multiples** of display size (1× art for 640×360 buffer).
2. Export **PNG + nearest** (no bilinear mip / soft matte).
3. Keep pivots / atlas JSON frame names stable so Code can swap without remaps.
4. Sky fills should use **one** sky blue (`theme` `C.sky` / `#aaccdf`); avoid a second competing blue in menu vs combat plates.
5. Leave tavern NPC/candle **animation strips** and Legacy Sanctum **heavy VFX** as separate Neon packs (playtest #10 / #19) — not part of this Cursor pass.

## Out of scope here

- Music (Josiah)
- Inventing new art packs beyond this remake list
- Procedural SFX (already Code-owned)
