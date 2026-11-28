"""TapKeep Gemini stills art pack (Art lane).

Slices / adapts art/gemini-stills/*.png into public/assets, and draws
missing kit pieces on the locked cohesion palette (docs/ui-cohesion.md).

Usage:
  python3 tools/art/gemini_pack.py
"""
from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[2]
STILLS = ROOT / 'art' / 'gemini-stills'
OUT = ROOT / 'public' / 'assets'

# Locked C tokens from ui-cohesion / theme.ts
C = dict(
    outline=(0x2A, 0x1A, 0x14, 255),
    hud=(0x34, 0x20, 0x19, 255),
    woodDark=(0x4A, 0x2E, 0x22, 255),
    woodMid=(0x6E, 0x46, 0x30, 255),
    woodLight=(0x9A, 0x6A, 0x44, 255),
    leather=(0xC8, 0x92, 0x5C, 255),
    parchShadow=(0xB5, 0xA0, 0x7A, 255),
    parch=(0xD8, 0xCC, 0xA2, 255),
    parchLight=(0xEC, 0xE2, 0xC2, 255),
    cream=(0xF8, 0xF0, 0xDA, 255),
    gold=(0xEA, 0xB5, 0x44, 255),
    goldDark=(0xB0, 0x7A, 0x24, 255),
    red=(0xCC, 0x3A, 0x2E, 255),
    rust=(0x84, 0x40, 0x30, 255),
    toggleOn=(0x8E, 0xC3, 0x2E, 255),
    steel=(0xBA, 0xB4, 0xAA, 255),
    steelDark=(0x6F, 0x6A, 0x6A, 255),
    iron=(0x48, 0x40, 0x3E, 255),
    night=(0x14, 0x0E, 0x14, 255),
    sky=(0xAA, 0xCC, 0xDF, 255),
    skyDeep=(0x7C, 0x9C, 0xC0, 255),
    grass=(0x7C, 0x9A, 0x5A, 255),
    grassDark=(0x4E, 0x6E, 0x46, 255),
    grassLight=(0xA4, 0xBA, 0x76, 255),
    goblin=(0x6F, 0xBF, 0x45, 255),
    goblinDark=(0x3D, 0x8A, 0x30, 255),
    mountain=(0x9A, 0xA0, 0xA8, 255),
    mountainDark=(0x6E, 0x74, 0x80, 255),
    path=(0xA8, 0x78, 0x48, 255),
    pathDark=(0x7A, 0x52, 0x30, 255),
    cloud=(0xFF, 0xFF, 0xFF, 255),
    cloudShade=(0xD5, 0xE8, 0xF0, 255),
    sun=(0xFF, 0xE0, 0x8A, 255),
    sunCore=(0xFF, 0xF6, 0xD0, 255),
    flowerR=(0xCC, 0x3A, 0x2E, 255),
    flowerY=(0xEA, 0xB5, 0x44, 255),
    flowerB=(0x7C, 0x9C, 0xC0, 255),
)


def ensure(p: Path) -> Path:
    p.parent.mkdir(parents=True, exist_ok=True)
    return p


def load_still(name: str) -> Image.Image:
    path = STILLS / f'{name}.png'
    if not path.exists():
        raise SystemExit(f'missing still plate: {path}')
    return Image.open(path).convert('RGBA')


def crop(im: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    return im.crop(box)


def punch_hud(im: Image.Image, top=28, bottom=40) -> Image.Image:
    """Clear top/bottom HUD strips so scene art can sit under Code chrome."""
    out = im.copy()
    px = out.load()
    w, h = out.size
    for y in range(top):
        for x in range(w):
            px[x, y] = (0, 0, 0, 0)
    for y in range(h - bottom, h):
        for x in range(w):
            px[x, y] = (0, 0, 0, 0)
    return out


def make_transparent_bg(im: Image.Image, thresh=18) -> Image.Image:
    """Turn near-black / solid dark backgrounds transparent."""
    out = im.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and r <= thresh and g <= thresh and b <= thresh:
                px[x, y] = (0, 0, 0, 0)
    return out


def chroma_sky(im: Image.Image) -> Image.Image:
    """Knock out sky blues / soft greys for logo / prop cutouts."""
    out = im.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if not a:
                continue
            # sky blues
            if b > r + 15 and b > g - 5 and b > 120 and r < 200:
                px[x, y] = (0, 0, 0, 0)
                continue
            # pale cloud / washed parchment-sky
            if r > 200 and g > 200 and b > 190 and abs(r - g) < 25 and abs(g - b) < 35:
                px[x, y] = (0, 0, 0, 0)
    return out


def atlas(frames: dict[str, Image.Image], cols: int | None = None, pad=1) -> tuple[Image.Image, dict]:
    names = list(frames.keys())
    if not names:
        raise ValueError('empty atlas')
    fw = max(im.width for im in frames.values())
    fh = max(im.height for im in frames.values())
    n = len(names)
    cols = cols or max(1, math.ceil(math.sqrt(n)))
    rows = math.ceil(n / cols)
    sheet = Image.new('RGBA', (cols * (fw + pad) - pad, rows * (fh + pad) - pad), (0, 0, 0, 0))
    meta_frames = {}
    for i, name in enumerate(names):
        im = frames[name]
        cx = (i % cols) * (fw + pad)
        cy = (i // cols) * (fh + pad)
        # center smaller frames
        ox = cx + (fw - im.width) // 2
        oy = cy + (fh - im.height) // 2
        sheet.paste(im, (ox, oy), im)
        meta_frames[name] = {
            'frame': {'x': cx, 'y': cy, 'w': fw, 'h': fh},
            'rotated': False,
            'trimmed': False,
            'spriteSourceSize': {'x': 0, 'y': 0, 'w': fw, 'h': fh},
            'sourceSize': {'w': fw, 'h': fh},
        }
    return sheet, meta_frames


def write_atlas(path_png: Path, path_json: Path, frames: dict[str, Image.Image], *, key: str, note: str, cols=None):
    sheet, meta_frames = atlas(frames, cols=cols)
    ensure(path_png)
    sheet.save(path_png)
    payload = {
        'frames': meta_frames,
        'meta': {
            'app': 'tools/art/gemini_pack.py',
            'image': path_png.name,
            'format': 'RGBA8888',
            'size': {'w': sheet.width, 'h': sheet.height},
            'scale': '1',
            'atlas': key,
            'note': note,
            'palette': 'TapKeep C tokens (ui-cohesion.md)',
        },
    }
    ensure(path_json).write_text(json.dumps(payload, indent=1) + '\n')
    print('wrote', path_png.relative_to(ROOT), len(frames), 'frames')


def px(draw_or_im, x, y, c):
    if isinstance(draw_or_im, Image.Image):
        if 0 <= x < draw_or_im.width and 0 <= y < draw_or_im.height:
            draw_or_im.putpixel((x, y), c)
    else:
        draw_or_im.point((x, y), fill=c)


def fill_ellipse(im: Image.Image, cx, cy, rx, ry, c):
    px_ = im.load()
    for y in range(int(cy - ry), int(cy + ry) + 1):
        for x in range(int(cx - rx), int(cx + rx) + 1):
            if 0 <= x < im.width and 0 <= y < im.height:
                dx = (x + 0.5 - cx) / max(0.5, rx)
                dy = (y + 0.5 - cy) / max(0.5, ry)
                if dx * dx + dy * dy <= 1:
                    px_[x, y] = c


def draw_cloud(im, x, y, r):
    fill_ellipse(im, x, y, r, r * 0.55, C['cloud'])
    fill_ellipse(im, x + r * 0.65, y + 2, r * 0.65, r * 0.45, C['cloud'])
    fill_ellipse(im, x - r * 0.45, y + 3, r * 0.5, r * 0.35, C['cloudShade'])


def draw_tree(im, x, y, r, pine=False):
    # trunk
    for ty in range(y, y + int(r * 0.9)):
        for tx in range(x - 1, x + 2):
            px(im, tx, ty, C['woodDark'])
    if pine:
        for i, rr in enumerate((r, r * 0.75, r * 0.5)):
            cy = y - int(i * r * 0.35)
            for row in range(int(rr)):
                half = int((1 - row / max(1, rr)) * rr)
                for xx in range(x - half, x + half + 1):
                    px(im, xx, cy - int(rr) + row, C['grassDark'] if row > rr * 0.6 else C['grass'])
    else:
        fill_ellipse(im, x, y, r, r * 0.8, C['grassDark'])
        fill_ellipse(im, x - 2, y - 3, r * 0.7, r * 0.6, C['grass'])
        fill_ellipse(im, x - r * 0.3, y - r * 0.35, r * 0.3, r * 0.25, C['grassLight'])


def draw_ruin(im, x, y, w=18, h=28):
    """Castle ruin with clear stone contrast vs mountain fill (still 01)."""
    stone = C['steelDark']
    stoneLight = C['steel']
    mortar = C['iron']
    for yy in range(y - h, y):
        for xx in range(x, x + w):
            # brick blocks
            if (xx // 3 + yy // 3) % 2:
                c = stoneLight if (xx + yy) % 7 else stone
            else:
                c = mortar
            px(im, xx, yy, c)
    # dark outline
    for yy in range(y - h, y):
        px(im, x, yy, C['outline'])
        px(im, x + w - 1, yy, C['outline'])
    for xx in range(x, x + w):
        px(im, xx, y - 1, C['outline'])
    # crenellations
    for i in range(0, w, 4):
        for yy in range(y - h - 4, y - h):
            for xx in range(x + i, min(x + i + 2, x + w)):
                px(im, xx, yy, stone)
                px(im, xx, y - h - 4, C['outline'])
    # broken top gap
    gap = x + w // 2
    for yy in range(y - h - 2, y - h + 6):
        for xx in range(gap - 1, gap + 2):
            px(im, xx, yy, (0, 0, 0, 0))
    # vine
    for i in range(8):
        px(im, x + 2 + (i % 2), y - 8 - i * 2, C['grassDark'])
        px(im, x + w - 3, y - 6 - i * 2, C['grass'])


def flower(im, x, y, c):
    px(im, x, y, c)
    px(im, x - 1, y, c)
    px(im, x + 1, y, c)
    px(im, x, y - 1, c)
    px(im, x, y + 1, C['grassDark'])


def draw_menu_goblin() -> Image.Image:
    """Small path goblin matching still-01 critter (for field composite)."""
    im = Image.new('RGBA', (40, 48), (0, 0, 0, 0))
    # body
    fill_ellipse(im, 18, 28, 10, 12, C['goblin'])
    fill_ellipse(im, 18, 28, 7, 9, C['goblinDark'])
    # head
    fill_ellipse(im, 18, 14, 9, 8, C['goblin'])
    px(im, 14, 13, C['outline'])
    px(im, 22, 13, C['outline'])
    # ears
    for y in range(6, 14):
        px(im, 8, y, C['goblinDark'])
        px(im, 28, y, C['goblinDark'])
    px(im, 7, 8, C['goblin'])
    px(im, 29, 8, C['goblin'])
    # shield + axe
    for y in range(20, 36):
        for x in range(26, 34):
            if abs(x - 30) + (y - 20) // 2 < 8:
                px(im, x, y, C['woodLight'] if y < 26 else C['woodMid'])
    for y in range(16, 38):
        px(im, 10, y, C['woodDark'])
    px(im, 9, 16, C['steel'])
    px(im, 11, 16, C['steel'])
    px(im, 8, 17, C['steel'])
    px(im, 12, 17, C['steel'])
    return outline_auto(im)


def draw_menu_layers() -> dict[str, Image.Image]:
    """Continuous meadow (no strip tiling) — denser flowers + castle ruins for still 01."""
    W, H = 640, 360
    sky = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for y in range(0, 200):
        t = y / 200
        c = tuple(int(C['skyDeep'][i] + (C['sky'][i] - C['skyDeep'][i]) * t) for i in range(3)) + (255,)
        for x in range(W):
            sky.putpixel((x, y), c)
    # sun + soft halo
    fill_ellipse(sky, 560, 48, 34, 34, (*C['sun'][:3], 90))
    fill_ellipse(sky, 560, 48, 26, 26, C['sun'])
    fill_ellipse(sky, 560, 48, 14, 14, C['sunCore'])
    draw_cloud(sky, 90, 48, 22)
    draw_cloud(sky, 210, 36, 16)
    draw_cloud(sky, 360, 55, 20)
    draw_cloud(sky, 480, 42, 14)
    draw_cloud(sky, 300, 28, 12)

    mountains = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    peaks = [(40, 170, 90), (140, 155, 110), (280, 165, 100), (420, 150, 120), (560, 160, 95)]
    for cx, base, amp in peaks:
        for x in range(cx - amp, cx + amp):
            h = int(amp * (1 - abs(x - cx) / amp) ** 1.2)
            for y in range(base - h, base):
                shade = C['mountainDark'] if (x + y) % 7 == 0 else C['mountain']
                px(mountains, x, y, shade)
    # Fill under peaks so no sky strip leaks between mountains and hills
    mp = mountains.load()
    for x in range(W):
        top = None
        for y in range(80, 178):
            if mp[x, y][3]:
                top = y
                break
        if top is not None:
            fill_c = mp[x, top]
            for y in range(top, 178):
                if not mp[x, y][3]:
                    mp[x, y] = fill_c

    # Design: multiple castle ruins across the ridge
    draw_ruin(mountains, 100, 168, 16, 34)
    draw_ruin(mountains, 250, 162, 14, 28)
    draw_ruin(mountains, 360, 158, 18, 32)
    draw_ruin(mountains, 470, 160, 22, 42)
    draw_ruin(mountains, 545, 155, 14, 26)

    hills = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    # Continuous hill band so no sky strip shows between mountains and meadow
    for y in range(155, 210):
        for x in range(W):
            wave = int(10 * math.sin(x * 0.02) + 6 * math.sin(x * 0.05 + 1))
            if y >= 175 + wave:
                c = C['grass'] if y > 185 + wave // 2 else C['grassLight']
                j = ((x * 5 + y) % 7) - 3
                px(hills, x, y, tuple(max(0, min(255, c[i] + j)) for i in range(3)) + (255,))
    for cx, cy, rx, ry in ((110, 195, 100, 28), (320, 200, 130, 32), (520, 192, 110, 26)):
        fill_ellipse(hills, cx, cy, rx, ry, C['grass'])
        fill_ellipse(hills, cx - 10, cy - 4, rx * 0.7, ry * 0.7, C['grassLight'])
    for tx, ty, r, pine in ((60, 178, 16, True), (95, 172, 12, True), (150, 170, 20, False),
                            (240, 182, 14, True), (400, 174, 18, False), (450, 170, 12, True),
                            (520, 168, 22, True), (580, 176, 15, False)):
        draw_tree(hills, tx, ty, r, pine=pine)

    meadow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for y in range(200, 280):
        band = C['grassLight'] if y < 230 else C['grass']
        for x in range(W):
            # micro texture — continuous, not tiled strips
            j = ((x * 7 + y * 3) % 9) - 4
            c = tuple(max(0, min(255, band[i] + (j if i < 2 else j // 2))) for i in range(3)) + (255,)
            meadow.putpixel((x, y), c)
    for i in range(180):
        x = (i * 53) % W
        y = 210 + (i * 17) % 60
        px(meadow, x, y, C['grassDark'] if i % 3 else C['grassLight'])
    # Design: dense flower field (still 01 midground) — irregular scatter, not rows
    flower_cols = (C['flowerR'], C['flowerY'], C['flowerB'], C['cream'], C['flowerR'], C['flowerY'])
    for i in range(320):
        # LCG scatter so blooms don't form modular horizontal stripes
        x = (i * 1103515245 + 12345) % (W - 24) + 12
        y = 212 + ((i * 214013 + 2531011) % 58)
        # thin out near outpost / goblin zones slightly
        if x < 110 and y > 245:
            continue
        if x > 520 and y > 250:
            continue
        flower(meadow, x, y, flower_cols[i % len(flower_cols)])
        # occasional denser cluster
        if i % 11 == 0:
            flower(meadow, min(W - 4, x + 3), min(275, y + 2), flower_cols[(i + 1) % len(flower_cols)])
            flower(meadow, max(4, x - 2), max(210, y - 3), flower_cols[(i + 2) % len(flower_cols)])

    path = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for y in range(270, H):
        for x in range(W):
            path.putpixel((x, y), C['path'] if (x + y * 3) % 11 else C['pathDark'])
    for mx, my in ((120, 300), (280, 310), (450, 295), (520, 315), (360, 305)):
        fill_ellipse(path, mx, my, 10, 5, C['pathDark'])
        fill_ellipse(path, mx - 2, my - 1, 4, 2, C['leather'])

    # composite field (no UI) — continuous painter, never strip-tiled
    field = Image.new('RGBA', (W, H), C['skyDeep'])
    for layer in (sky, mountains, hills, meadow, path):
        field.alpha_composite(layer)

    outpost = draw_outpost()
    field.paste(outpost, (36, 210), outpost)
    sign = draw_signpost()
    field.paste(sign, (200, 235), sign)
    goblin = draw_menu_goblin()
    field.paste(goblin, (530, 268), goblin)

    sun = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
    fill_ellipse(sun, 24, 24, 18, 18, (*C['sun'][:3], 180))
    fill_ellipse(sun, 24, 24, 12, 12, C['sun'])
    fill_ellipse(sun, 24, 24, 7, 7, C['sunCore'])

    cloud = Image.new('RGBA', (64, 28), (0, 0, 0, 0))
    draw_cloud(cloud, 22, 14, 14)
    draw_cloud(cloud, 42, 16, 10)

    return {
        'menu_sky': sky,
        'menu_mountains': mountains,
        'menu_hills': hills,
        'menu_meadow': meadow,
        'menu_path': path,
        'field': field,
        'sun': sun,
        'cloud': cloud,
        'prop_outpost': outpost,
        'prop_signpost': sign,
        'prop_menu_goblin': goblin,
    }


def draw_outpost() -> Image.Image:
    im = Image.new('RGBA', (72, 72), (0, 0, 0, 0))
    # posts / fence
    for x in (8, 20, 54, 64):
        for y in range(48, 68):
            px(im, x, y, C['woodDark'])
    for x in range(8, 65):
        px(im, x, 52, C['woodMid'])
        px(im, x, 60, C['woodMid'])
    # hut
    for y in range(28, 58):
        for x in range(22, 52):
            px(im, x, y, C['woodMid'] if (x + y) % 4 else C['woodDark'])
    # thatch
    for row in range(14):
        half = 18 - row
        for x in range(36 - half, 36 + half):
            px(im, x, 18 + row, C['goldDark'] if row % 3 else C['leather'])
    # door
    for y in range(40, 58):
        for x in range(32, 42):
            px(im, x, y, C['outline'])
    # flag
    for y in range(10, 40):
        px(im, 50, y, C['woodDark'])
    for y in range(10, 20):
        for x in range(51, 62):
            px(im, x, y, C['red'])
    return im


def draw_signpost() -> Image.Image:
    im = Image.new('RGBA', (28, 40), (0, 0, 0, 0))
    for y in range(8, 38):
        px(im, 12, y, C['woodDark'])
        px(im, 13, y, C['woodMid'])
    for y in range(10, 18):
        for x in range(4, 24):
            px(im, x, y, C['leather'] if y == 10 else C['woodLight'])
    # arrow tip
    for i in range(5):
        px(im, 24 + i, 13, C['woodLight'])
        px(im, 24 + i, 14 - (i > 2), C['woodMid'])
    return im


def icon16(draw_fn) -> Image.Image:
    im = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    draw_fn(im)
    return outline_auto(im)


def outline_auto(im: Image.Image, ink=None) -> Image.Image:
    ink = ink or C['outline']
    src = im.copy()
    px_ = im.load()
    sp = src.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            if sp[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and sp[nx, ny][3]:
                    px_[x, y] = ink
                    break
    return im


def crown_tree_icons() -> dict[str, Image.Image]:
    """Node glyphs for Scepter / Bulwark / Treasury (still 02)."""

    def sword(im):
        for i in range(9):
            px(im, 8, 2 + i, C['steel'])
        px(im, 7, 3, C['cream'])
        for x in range(5, 12):
            px(im, x, 10, C['gold'])
        px(im, 8, 12, C['woodDark'])
        px(im, 8, 13, C['woodDark'])

    def axes(im):
        for i in range(8):
            px(im, 5 + i, 4 + i, C['woodMid'])
            px(im, 10 - i, 4 + i, C['woodMid'])
        for x in range(3, 7):
            px(im, x, 3, C['steel'])
        for x in range(9, 13):
            px(im, x, 3, C['steel'])

    def arrows(im):
        for i in range(3):
            x = 4 + i * 4
            for y in range(3, 13):
                px(im, x, y, C['woodMid'])
            px(im, x, 3, C['steel'])
            px(im, x - 1, 4, C['steel'])
            px(im, x + 1, 4, C['steel'])

    def shield(im):
        for y in range(3, 13):
            for x in range(4, 12):
                if abs(x - 8) + (y - 3) // 2 < 6:
                    px(im, x, y, C['woodLight'] if y < 7 else C['woodMid'])
        px(im, 8, 7, C['gold'])

    def gear(im):
        fill_ellipse(im, 8, 8, 5, 5, C['steel'])
        fill_ellipse(im, 8, 8, 2, 2, C['iron'])
        for a in range(0, 360, 45):
            px(im, 8 + int(6 * math.cos(math.radians(a))), 8 + int(6 * math.sin(math.radians(a))), C['steelDark'])

    def crest(im):
        shield(im)
        for y in range(5, 10):
            px(im, 8, y, C['red'])
        for x in range(6, 11):
            px(im, x, 7, C['cream'])

    def swords(im):
        for i in range(8):
            px(im, 5 + i, 4 + i, C['steel'])
            px(im, 10 - i, 4 + i, C['steel'])
        px(im, 4, 11, C['gold'])
        px(im, 11, 11, C['gold'])

    def banner(im):
        for y in range(2, 14):
            px(im, 5, y, C['woodDark'])
        for y in range(3, 10):
            for x in range(6, 13):
                px(im, x, y, C['red'])
        px(im, 9, 6, C['gold'])

    def crown_shield(im):
        shield(im)
        for x in (5, 8, 11):
            px(im, x, 2, C['gold'])
        for x in range(5, 12):
            px(im, x, 3, C['gold'])

    def heart(im):
        for x, y in ((5, 5), (6, 4), (9, 4), (10, 5), (4, 6), (11, 6)):
            px(im, x, y, C['red'])
        for y in range(7, 11):
            for x in range(4 + (y - 7), 12 - (y - 7)):
                px(im, x, y, C['red'])
        px(im, 6, 6, C['cream'])

    def hammer(im):
        for y in range(4, 13):
            px(im, 8, y, C['woodMid'])
        for x in range(4, 13):
            px(im, x, 4, C['steelDark'])
            px(im, x, 5, C['steel'])

    def wall(im):
        for y in range(5, 13):
            for x in range(3, 13):
                px(im, x, y, C['mountain'] if ((x // 3) + (y // 3)) % 2 else C['mountainDark'])

    def watchtower(im):
        for y in range(4, 14):
            for x in range(5, 11):
                px(im, x, y, C['mountain'])
        for x in range(4, 12):
            px(im, x, 4, C['mountainDark'])
        px(im, 11, 3, C['red'])
        px(im, 12, 3, C['red'])

    def keep(im):
        watchtower(im)
        for y in range(8, 14):
            for x in range(3, 13):
                px(im, x, y, C['mountainDark'])

    def chest(im):
        for y in range(6, 13):
            for x in range(3, 13):
                px(im, x, y, C['woodMid'] if y < 9 else C['woodDark'])
        for x in range(3, 13):
            px(im, x, 8, C['gold'])
        px(im, 8, 8, C['goldDark'])

    def pouch(im):
        fill_ellipse(im, 8, 9, 5, 4, C['woodMid'])
        for x in range(5, 12):
            px(im, x, 6, C['gold'])
        px(im, 8, 5, C['goldDark'])

    def coins(im):
        fill_ellipse(im, 6, 9, 4, 4, C['goldDark'])
        fill_ellipse(im, 10, 7, 4, 4, C['gold'])
        px(im, 10, 6, C['cream'])

    def key(im):
        fill_ellipse(im, 6, 6, 3, 3, C['steel'])
        for x in range(8, 14):
            px(im, x, 6, C['steel'])
        px(im, 12, 7, C['steel'])
        px(im, 13, 8, C['steel'])

    def scroll(im):
        for y in range(4, 12):
            for x in range(4, 12):
                px(im, x, y, C['parchLight'])
        for y in (5, 7, 9):
            for x in range(5, 11):
                px(im, x, y, C['parchShadow'])
        for y in range(3, 13):
            px(im, 3, y, C['woodLight'])
            px(im, 12, y, C['woodLight'])

    def gold_key(im):
        fill_ellipse(im, 6, 6, 3, 3, C['gold'])
        for x in range(8, 14):
            px(im, x, 6, C['gold'])
        px(im, 12, 7, C['goldDark'])
        px(im, 13, 8, C['goldDark'])

    def deed(im):
        for y in range(3, 13):
            for x in range(4, 12):
                px(im, x, y, C['parch'])
        px(im, 8, 6, C['gold'])
        for y in (8, 10):
            for x in range(5, 11):
                px(im, x, y, C['woodMid'])

    makers = {
        'node_sword': sword,
        'node_axes': axes,
        'node_arrows': arrows,
        'node_shield': shield,
        'node_gear': gear,
        'node_crest': crest,
        'node_swords': swords,
        'node_banner': banner,
        'node_crown_shield': crown_shield,
        'node_heart': heart,
        'node_hammer': hammer,
        'node_wall': wall,
        'node_watchtower': watchtower,
        'node_keep': keep,
        'node_chest': chest,
        'node_pouch': pouch,
        'node_coins': coins,
        'node_key': key,
        'node_scroll': scroll,
        'node_gold_key': gold_key,
        'node_deed': deed,
    }
    return {name: icon16(fn) for name, fn in makers.items()}


def extra_ui_icons() -> dict[str, Image.Image]:
    def dice(im):
        for y in range(3, 13):
            for x in range(3, 13):
                px(im, x, y, C['red'])
        for p in ((5, 5), (10, 5), (7, 7), (5, 10), (10, 10)):
            px(im, p[0], p[1], C['cream'])

    def broken_heart(im):
        for x, y in ((5, 5), (6, 4), (9, 4), (10, 5), (4, 6), (11, 6)):
            px(im, x, y, C['red'])
        for y in range(7, 11):
            for x in range(4 + (y - 7), 12 - (y - 7)):
                px(im, x, y, C['red'])
        for y in range(5, 11):
            px(im, 8, y, C['outline'])
        px(im, 7, 8, C['outline'])
        px(im, 9, 7, C['outline'])

    def target(im):
        fill_ellipse(im, 8, 8, 6, 6, C['cream'])
        fill_ellipse(im, 8, 8, 4, 4, C['red'])
        fill_ellipse(im, 8, 8, 2, 2, C['cream'])
        px(im, 8, 8, C['outline'])
        for i in range(5):
            px(im, 11 + i, 4 - i // 2, C['woodMid'])

    def dice_pair(im):
        for y in range(4, 11):
            for x in range(2, 9):
                px(im, x, y, C['red'])
        for y in range(6, 13):
            for x in range(7, 14):
                px(im, x, y, C['parchLight'])
        px(im, 4, 6, C['cream'])
        px(im, 6, 8, C['cream'])
        px(im, 9, 8, C['woodDark'])
        px(im, 11, 10, C['woodDark'])

    return {
        'icon_dice': icon16(dice),
        'icon_dice_pair': icon16(dice_pair),
        'icon_heart_broken': icon16(broken_heart),
        'icon_target': icon16(target),
    }


def dice_props() -> dict[str, Image.Image]:
    """Still-06 scale: red/cream dice, wood cups, felt with gold stitching, bar flourishes."""

    def die(face_color, pip_color, value=5, size=16) -> Image.Image:
        im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
        m = max(2, size // 8)
        for y in range(m, size - m):
            for x in range(m, size - m):
                c = face_color
                if y == m or x == m:
                    c = tuple(min(255, v + 25) for v in face_color[:3]) + (255,)
                if y == size - m - 1 or x == size - m - 1:
                    c = tuple(max(0, v - 35) for v in face_color[:3]) + (255,)
                px(im, x, y, c)
        s = size / 16
        pips = {
            1: [(8, 8)],
            2: [(5, 5), (10, 10)],
            3: [(5, 5), (8, 8), (10, 10)],
            4: [(5, 5), (10, 5), (5, 10), (10, 10)],
            5: [(5, 5), (10, 5), (8, 8), (5, 10), (10, 10)],
            6: [(5, 4), (10, 4), (5, 8), (10, 8), (5, 12), (10, 12)],
        }[value]
        for x, y in pips:
            xx, yy = int(x * s), int(y * s)
            for dy in range(-1 if size >= 24 else 0, 2 if size >= 24 else 1):
                for dx in range(-1 if size >= 24 else 0, 2 if size >= 24 else 1):
                    px(im, xx + dx, yy + dy, pip_color)
        return outline_auto(im)

    def make_cup() -> Image.Image:
        im = Image.new('RGBA', (36, 28), (0, 0, 0, 0))
        for y in range(8, 26):
            for x in range(4, 32):
                px(im, x, y, C['woodMid'] if y < 14 else C['woodDark'])
        for x in range(2, 34):
            px(im, x, 8, C['leather'])
            px(im, x, 9, C['woodLight'])
        fill_ellipse(im, 30, 14, 4, 4, C['outline'])
        return outline_auto(im)

    cup = make_cup()
    cup_b = cup.transpose(Image.FLIP_LEFT_RIGHT)

    def make_felt(w=240, h=100) -> Image.Image:
        felt = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        for y in range(h):
            for x in range(w):
                if x < 3 or y < 3 or x >= w - 3 or y >= h - 3:
                    felt.putpixel((x, y), (0x2F, 0x5A, 0x2A, 255))
                else:
                    felt.putpixel((x, y), (0x4A, 0x8A, 0x4A, 255) if (x + y) % 11 else (0x3A, 0x6E, 0x3A, 255))
        # gold stitch border + corner circles (still 06)
        for x in range(4, w - 4):
            felt.putpixel((x, 4), C['gold'])
            felt.putpixel((x, h - 5), C['gold'])
            if x % 8 == 0:
                felt.putpixel((x, 5), C['goldDark'])
                felt.putpixel((x, h - 6), C['goldDark'])
        for y in range(4, h - 4):
            felt.putpixel((4, y), C['gold'])
            felt.putpixel((w - 5, y), C['gold'])
            if y % 8 == 0:
                felt.putpixel((5, y), C['goldDark'])
                felt.putpixel((w - 6, y), C['goldDark'])
        for cx, cy in ((10, 10), (w - 11, 10), (10, h - 11), (w - 11, h - 11)):
            fill_ellipse(felt, cx, cy, 2, 2, C['gold'])
            px(felt, cx, cy, C['cream'])
        return outline_auto(felt)

    felt_lg = make_felt(240, 100)
    felt = make_felt(96, 48)

    def flourish(flip=False) -> Image.Image:
        im = Image.new('RGBA', (48, 24), (0, 0, 0, 0))
        for t in range(20):
            px(im, 2 + t, 2, C['gold'])
            px(im, 2, 2 + t if 2 + t < 24 else 23, C['gold'])
            px(im, 3 + t, 3, C['goldDark'])
            if 3 + t < 24:
                px(im, 3, 3 + t, C['goldDark'])
        for t in range(8):
            px(im, 8 + t, 6, C['gold'])
            px(im, 6, 8 + t, C['gold'])
            px(im, 14, 4 + t, C['cream'])
            px(im, 4 + t, 14, C['cream'])
        return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im

    coins = Image.new('RGBA', (24, 16), (0, 0, 0, 0))
    for i, (cx, cy) in enumerate(((6, 10), (12, 8), (18, 10), (10, 12))):
        fill_ellipse(coins, cx, cy, 5, 4, C['gold'] if i % 2 == 0 else C['goldDark'])
        px(coins, cx, cy - 1, C['cream'])
    coins = outline_auto(coins)

    candle = Image.new('RGBA', (12, 20), (0, 0, 0, 0))
    fill_ellipse(candle, 6, 3, 2, 3, C['gold'])
    fill_ellipse(candle, 6, 2, 1, 2, C['cream'])
    for y in range(5, 16):
        for x in range(4, 9):
            candle.putpixel((x, y), C['cream'])
    for x in range(3, 10):
        candle.putpixel((x, 16), C['iron'])
        candle.putpixel((x, 17), C['steelDark'])
    candle = outline_auto(candle)

    lantern = Image.new('RGBA', (16, 22), (0, 0, 0, 0))
    for y in range(4, 18):
        for x in range(3, 13):
            lantern.putpixel((x, y), C['iron'] if x in (3, 12) or y in (4, 17) else C['gold'])
    px(lantern, 8, 2, C['steel'])
    px(lantern, 8, 3, C['steel'])
    fill_ellipse(lantern, 8, 10, 3, 4, C['sunCore'])
    lantern = outline_auto(lantern)

    frames = {}
    for v in range(1, 7):
        frames[f'dice_red_{v}'] = die(C['red'], C['cream'], v, 16)
        frames[f'dice_cream_{v}'] = die(C['parchLight'], C['woodDark'], v, 16)
        frames[f'dice_red_lg_{v}'] = die(C['red'], C['cream'], v, 32)
        frames[f'dice_cream_lg_{v}'] = die(C['parchLight'], C['woodDark'], v, 32)
    frames.update({
        'dice_cup': cup,
        'dice_cup_b': cup_b,
        'felt_mat': felt,
        'felt_mat_lg': felt_lg,
        'coin_stack': coins,
        'prop_candle': candle,
        'prop_lantern': lantern,
        'flourish_gold_left': flourish(False),
        'flourish_gold_right': flourish(True),
    })
    return frames


def chrome_still_frames() -> dict[str, Image.Image]:
    """Wave/settings/crown riveted chrome + notched slider knobs (stills 02–04)."""

    def modal_riveted() -> Image.Image:
        im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
        for y in range(32):
            for x in range(32):
                if x < 4 or x >= 28 or y < 4 or y >= 28:
                    px(im, x, y, C['woodDark'])
                elif x < 6 or x >= 26 or y < 6 or y >= 26:
                    px(im, x, y, C['woodMid'])
                else:
                    px(im, x, y, C['parchLight'])
        for y in range(6, 26):
            px(im, 6, y, C['cream'])
            px(im, 25, y, C['leather'])
        for x in range(6, 26):
            px(im, x, 6, C['cream'])
            px(im, x, 25, C['leather'])
        for cx, cy in ((3, 3), (28, 3), (3, 28), (28, 28)):
            px(im, cx, cy, C['cream'])
            px(im, cx - 1, cy, C['steelDark'])
            px(im, cx + 1, cy, C['steelDark'])
            px(im, cx, cy - 1, C['steelDark'])
            px(im, cx, cy + 1, C['steelDark'])
        for x, y in ((0, 0), (31, 0), (0, 31), (31, 31)):
            px(im, x, y, (0, 0, 0, 0))
        return im

    def frame_thick() -> Image.Image:
        """48×48 thick riveted metal/wood frame for Crown Tree (slice 12)."""
        im = Image.new('RGBA', (48, 48), (0, 0, 0, 0))
        for y in range(48):
            for x in range(48):
                if x < 10 or x >= 38 or y < 10 or y >= 38:
                    px(im, x, y, C['iron'] if (x + y) % 5 else C['steelDark'])
                elif x < 12 or x >= 36 or y < 12 or y >= 36:
                    px(im, x, y, C['woodDark'])
                else:
                    px(im, x, y, C['parchLight'] if y == 12 or x == 12 else C['parch'])
        for cx, cy in ((3, 3), (44, 3), (3, 44), (44, 44), (24, 3), (24, 44), (3, 24), (44, 24)):
            px(im, cx, cy, C['cream'])
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                px(im, cx + dx, cy + dy, C['steelDark'])
        for x, y in ((0, 0), (47, 0), (0, 47), (47, 47), (1, 0), (0, 1), (46, 0), (47, 1),
                     (0, 46), (1, 47), (46, 47), (47, 46)):
            px(im, x, y, (0, 0, 0, 0))
        return im

    def knob(notched=True, press=False) -> Image.Image:
        # Still-04: square metallic thumb with clear vertical center notch
        im = Image.new('RGBA', (14, 14), (0, 0, 0, 0))
        for y in range(1, 13):
            for x in range(1, 13):
                c = C['steel'] if y < 5 else (C['steelDark'] if y > 9 else C['leather'])
                if press:
                    c = tuple(max(0, v - 30) for v in c[:3]) + (255,)
                px(im, x, y, c)
        for x in range(14):
            px(im, x, 0, C['outline'])
            px(im, x, 13, C['outline'])
        for y in range(14):
            px(im, 0, y, C['outline'])
            px(im, 13, y, C['outline'])
        if notched:
            # deep vertical notch down the middle (still 04 thumb)
            for y in range(2, 12):
                px(im, 6, y, C['outline'])
                px(im, 7, y, C['iron'])
                px(im, 8, y, C['outline'])
            px(im, 5, 3, C['cream'])
            px(im, 9, 3, C['cream'])
        return im

    bar = Image.new('RGBA', (64, 16), (0, 0, 0, 0))
    for y in range(16):
        for x in range(64):
            px(bar, x, y, C['woodDark'] if y in (0, 15) or x in (0, 63) else C['woodMid'])
    for x in range(4, 64, 8):
        px(bar, x, 2, C['cream'])
        px(bar, x, 13, C['leather'])

    # riveted stat tile for wave-cleared (still 03)
    tile = Image.new('RGBA', (24, 24), (0, 0, 0, 0))
    for y in range(24):
        for x in range(24):
            if x < 2 or y < 2 or x >= 22 or y >= 22:
                px(tile, x, y, C['woodDark'])
            else:
                px(tile, x, y, C['parch'])
    for cx, cy in ((2, 2), (21, 2), (2, 21), (21, 21)):
        px(tile, cx, cy, C['cream'])

    track = Image.new('RGBA', (32, 6), C['gold'])

    def flourish(flip=False) -> Image.Image:
        im = Image.new('RGBA', (48, 24), (0, 0, 0, 0))
        for t in range(20):
            px(im, 2 + t, 2, C['gold'])
            px(im, 2, min(23, 2 + t), C['gold'])
            px(im, 3 + t, 3, C['goldDark'])
            px(im, 3, min(23, 3 + t), C['goldDark'])
        for t in range(8):
            px(im, 8 + t, 6, C['gold'])
            px(im, 6, 8 + t, C['gold'])
            px(im, 14, 4 + t, C['cream'])
            px(im, 4 + t, 14, C['cream'])
        return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im

    return {
        'modal_riveted': modal_riveted(),
        'frame_riveted': frame_thick(),
        'wood_bar_rivets': bar,
        'slider_knob_notched': knob(True, False),
        'slider_knob_notched_press': knob(True, True),
        'slider_track_gold': track,
        'stat_tile_riveted': tile,
        'flourish_gold_left': flourish(False),
        'flourish_gold_right': flourish(True),
    }


def slice_npcs(menu: Image.Image, tavern: Image.Image, dice: Image.Image) -> dict[str, Image.Image]:
    # Approximate crops from 640×360 still plates (tuned to stills 01/05/06).
    menu_goblin = chroma_sky(crop(menu, (500, 230, 580, 320)))
    dealer = chroma_sky(crop(dice, (220, 20, 420, 190)))
    # Prefer dark-bg punch for tavern NPCs
    spy = make_transparent_bg(crop(tavern, (500, 170, 620, 320)), thresh=40)
    # If chroma left opaque wood, also soft-key very dark wood behind cloak
    patron = make_transparent_bg(crop(tavern, (30, 170, 170, 320)), thresh=35)
    bartender = make_transparent_bg(crop(tavern, (250, 70, 400, 250)), thresh=35)
    return {
        'npc_menu_goblin': menu_goblin,
        'npc_dealer': dealer,
        'npc_spy': spy,
        'npc_patron_rich': patron,
        'npc_bartender_still': bartender,
    }


def improve_logo(menu: Image.Image) -> Image.Image:
    # Still 01 logo bbox ~208,33 – 396,85 at 640×360
    logo = chroma_sky(crop(menu, (200, 24, 420, 92)))
    # Also clear residual pale blues
    return logo


def merge_kit_icons(extra: dict[str, Image.Image]) -> None:
    """Append new frames onto ui_kit3 atlas without rewriting existing chrome."""
    kit_png = OUT / 'ui' / 'ui_kit3.png'
    kit_json = OUT / 'ui' / 'ui_kit3.json'
    # Prefer pristine kit from git when re-running so the sheet does not grow forever.
    import subprocess

    try:
        raw = subprocess.check_output(['git', 'show', 'HEAD:public/assets/ui/ui_kit3.png'])
        raw_json = subprocess.check_output(['git', 'show', 'HEAD:public/assets/ui/ui_kit3.json'])
        from io import BytesIO

        sheet = Image.open(BytesIO(raw)).convert('RGBA')
        data = json.loads(raw_json.decode())
    except Exception:
        sheet = Image.open(kit_png).convert('RGBA')
        data = json.loads(kit_json.read_text())
    frames = data['frames']
    missing = [n for n in extra if n not in frames]
    # overwrite existing gemini frames in place when present
    for name, im in extra.items():
        if name in frames:
            fr = frames[name]['frame']
            sheet.paste(im, (fr['x'], fr['y']), im)
    if not missing:
        sheet.save(kit_png)
        data['meta']['size'] = {'w': sheet.width, 'h': sheet.height}
        data['meta']['gemini'] = 'extended with dice/target/broken-heart icons from gemini_pack.py'
        kit_json.write_text(json.dumps(data, indent=1) + '\n')
        print('refreshed', kit_png.relative_to(ROOT), '(no new frames)')
        return
    x = 0
    y = sheet.height + 1
    row_h = 16
    need_w = max(sheet.width, len(missing) * 17 - 1)
    new_sheet = Image.new('RGBA', (need_w, y + row_h), (0, 0, 0, 0))
    new_sheet.paste(sheet, (0, 0), sheet)
    for name in missing:
        im = extra[name]
        new_sheet.paste(im, (x, y), im)
        frames[name] = {
            'frame': {'x': x, 'y': y, 'w': 16, 'h': 16},
            'rotated': False,
            'trimmed': False,
            'spriteSourceSize': {'x': 0, 'y': 0, 'w': 16, 'h': 16},
            'sourceSize': {'w': 16, 'h': 16},
        }
        x += 17
    data['meta']['size'] = {'w': new_sheet.width, 'h': new_sheet.height}
    data['meta']['gemini'] = 'extended with dice/target/broken-heart icons from gemini_pack.py'
    new_sheet.save(kit_png)
    kit_json.write_text(json.dumps(data, indent=1) + '\n')
    print('extended', kit_png.relative_to(ROOT), '+', missing)


def extend_stat_icons() -> None:
    """Add gate-damage (broken heart) + gold-earned coin to icons_stats."""
    path_png = OUT / 'ui' / 'icons_stats.png'
    path_json = OUT / 'ui' / 'icons_stats.json'
    import subprocess
    from io import BytesIO

    try:
        raw = subprocess.check_output(['git', 'show', 'HEAD:public/assets/ui/icons_stats.png'])
        raw_json = subprocess.check_output(['git', 'show', 'HEAD:public/assets/ui/icons_stats.json'])
        sheet = Image.open(BytesIO(raw)).convert('RGBA')
        data = json.loads(raw_json.decode())
    except Exception:
        sheet = Image.open(path_png).convert('RGBA')
        data = json.loads(path_json.read_text())
    frames = data['frames']

    def broken(im):
        for x, y in ((5, 5), (6, 4), (9, 4), (10, 5), (4, 6), (11, 6)):
            px(im, x, y, C['red'])
        for y in range(7, 11):
            for x in range(4 + (y - 7), 12 - (y - 7)):
                px(im, x, y, C['red'])
        for y in range(5, 11):
            px(im, 8, y, C['outline'])

    def coin(im):
        fill_ellipse(im, 8, 8, 5, 5, C['gold'])
        fill_ellipse(im, 8, 8, 3, 3, C['goldDark'])
        px(im, 7, 6, C['cream'])

    extras = {
        'icon_stat_gate_damage': icon16(broken),
        'icon_stat_gold_earned': icon16(coin),
    }
    missing = [n for n in extras if n not in frames]
    for name, im in extras.items():
        if name in frames:
            fr = frames[name]['frame']
            sheet.paste(im, (fr['x'], fr['y']), im)
    if not missing:
        sheet.save(path_png)
        path_json.write_text(json.dumps(data, indent=1) + '\n')
        print('refreshed', path_png.relative_to(ROOT), '(no new frames)')
        return
    x = sheet.width
    new_sheet = Image.new('RGBA', (x + 16 * len(missing), 16), (0, 0, 0, 0))
    new_sheet.paste(sheet, (0, 0), sheet)
    for name in missing:
        im = extras[name]
        new_sheet.paste(im, (x, 0), im)
        frames[name] = {'frame': {'x': x, 'y': 0, 'w': 16, 'h': 16}}
        x += 16
    data['meta']['size'] = {'w': new_sheet.width, 'h': 16}
    new_sheet.save(path_png)
    path_json.write_text(json.dumps(data, indent=1) + '\n')
    print('extended', path_png.relative_to(ROOT), '+', missing)


def main() -> None:
    menu = load_still('01-main-menu')
    crown = load_still('02-crown-tree')
    wave = load_still('03-wave-cleared')
    settings = load_still('04-settings')
    tavern = load_still('05-tavern-bar')
    dice = load_still('06-dice-gamble')

    layers = draw_menu_layers()
    for name in ('menu_sky', 'menu_mountains', 'menu_hills', 'menu_meadow', 'menu_path', 'field', 'sun', 'cloud'):
        ensure(OUT / 'bg' / f'{name}.png').parent.mkdir(parents=True, exist_ok=True)
        layers[name].save(OUT / 'bg' / f'{name}.png')
        print('wrote', f'bg/{name}.png')

    # Scene plates without HUD strips (Code draws HUD)
    ensure(OUT / 'bg' / 'tavern_hub.png')
    punch_hud(tavern, top=30, bottom=48).save(OUT / 'bg' / 'tavern_hub.png')
    ensure(OUT / 'bg' / 'dice_table.png')
    punch_hud(dice, top=30, bottom=56).save(OUT / 'bg' / 'dice_table.png')
    print('wrote bg/tavern_hub.png, bg/dice_table.png')

    # Full still plates for Art/Code reference (optional plates)
    plates = OUT / 'bg' / 'plates'
    plates.mkdir(parents=True, exist_ok=True)
    for name, im in (
        ('01_main_menu', menu),
        ('02_crown_tree', crown),
        ('03_wave_cleared', wave),
        ('04_settings', settings),
        ('05_tavern_bar', tavern),
        ('06_dice_gamble', dice),
    ):
        im.save(plates / f'{name}.png')
    print('wrote bg/plates/*')

    # Still-01 wordmark with crown on T + critter on P (Design gap #1)
    logo_still = improve_logo(menu)
    ensure(OUT / 'ui' / 'logo_still.png')
    logo_still.save(OUT / 'ui' / 'logo_still.png')
    logo_path = OUT / 'ui' / 'logo.png'
    # Prefer kit logo when it already has crown+critter; else use still crop
    if logo_path.exists():
        logo = make_transparent_bg(Image.open(logo_path).convert('RGBA'), thresh=20)
        # keep kit if it has green critter pixels; otherwise replace with still crop
        has_critter = any(
            p[1] > p[0] + 20 and p[1] > p[2] + 10 and p[3] > 200
            for p in logo.getdata()
        )
        if has_critter:
            logo.save(logo_path)
            print('wrote ui/logo.png (kit crown+critter), ui/logo_still.png')
        else:
            logo_still.save(logo_path)
            print('wrote ui/logo.png from still crop (crown+critter), ui/logo_still.png')
    else:
        logo_still.save(logo_path)
        print('wrote ui/logo.png from still crop')

    # Props + NPCs
    prop_frames = {
        'prop_outpost': layers['prop_outpost'],
        'prop_signpost': layers['prop_signpost'],
        'prop_menu_goblin': layers['prop_menu_goblin'],
        **dice_props(),
    }
    write_atlas(
        OUT / 'ui' / 'gemini_props.png',
        OUT / 'ui' / 'gemini_props.json',
        prop_frames,
        key='gemini_props',
        note='Menu props + still-scale dice/cups/felt stitch + flourishes (stills 01, 06)',
        cols=8,
    )
    # Dedicated dice atlas (Code PR #3 wiring)
    write_atlas(
        OUT / 'ui' / 'dice_props.png',
        OUT / 'ui' / 'dice_props.json',
        dice_props(),
        key='dice_props',
        note='Still-06 red/cream dice (16+32), cups, felt stitch, gold flourishes',
        cols=6,
    )
    # Riveted chrome + notched knobs (stills 02–04)
    chrome = chrome_still_frames()
    write_atlas(
        OUT / 'ui' / 'chrome_still.png',
        OUT / 'ui' / 'chrome_still.json',
        chrome,
        key='chrome_still',
        note='Thick riveted frames, notched slider knobs, footer rivets, gold flourishes',
        cols=4,
    )
    ensure(OUT / 'ui' / 'frame_riveted.png')
    chrome['frame_riveted'].save(OUT / 'ui' / 'frame_riveted.png')
    (OUT / 'ui' / 'frame_riveted.json').write_text(
        json.dumps(
            {
                'frames': {
                    'frame_riveted': {
                        'frame': {'x': 0, 'y': 0, 'w': 48, 'h': 48},
                        'rotated': False,
                        'trimmed': False,
                        'spriteSourceSize': {'x': 0, 'y': 0, 'w': 48, 'h': 48},
                        'sourceSize': {'w': 48, 'h': 48},
                    }
                },
                'meta': {
                    'image': 'frame_riveted.png',
                    'slices': {'frame_riveted': {'l': 12, 'r': 12, 't': 12, 'b': 12}},
                    'note': 'Thick riveted Crown Tree / modal frame (still 02)',
                },
            },
            indent=1,
        )
        + '\n'
    )

    npc_frames = slice_npcs(menu, tavern, dice)
    write_atlas(
        OUT / 'ui' / 'gemini_npcs.png',
        OUT / 'ui' / 'gemini_npcs.json',
        npc_frames,
        key='gemini_npcs',
        note='Menu goblin, tavern NPCs, dice dealer (stills 01, 05, 06)',
        cols=3,
    )

    write_atlas(
        OUT / 'ui' / 'icons_crown_tree.png',
        OUT / 'ui' / 'icons_crown_tree.json',
        crown_tree_icons(),
        key='icons_crown_tree',
        note='Crown Tree node glyphs — Scepter / Bulwark / Treasury (still 02)',
        cols=7,
    )

    merge_kit_icons(extra_ui_icons())
    extend_stat_icons()

    # Manifest for Code: path → still mapping
    manifest = {
        'still': {
            '01-main-menu': [
                'bg/field.png',
                'bg/menu_sky.png',
                'bg/menu_mountains.png',
                'bg/menu_hills.png',
                'bg/menu_meadow.png',
                'bg/menu_path.png',
                'bg/sun.png',
                'bg/cloud.png',
                'ui/logo.png',
                'ui/logo_still.png',
                'ui/gemini_props.png#prop_outpost',
                'ui/gemini_props.png#prop_signpost',
                'ui/gemini_npcs.png#npc_menu_goblin',
                'ui/ui_kit3.png#icon_play|icon_tree|icon_chest|icon_book|icon_chart|icon_gear',
            ],
            '02-crown-tree': [
                'ui/ui_kit3.png#modal|tile_norm|tile_gold|tile_lock|wood_frame|pip_*|icon_lock',
                'ui/icons_crown_tree.png',
            ],
            '03-wave-cleared': [
                'ui/ui_kit3.png#modal|wood_bar|icon_chest',
                'ui/icons_stats.png',
                'ui/ui_kit3.png#icon_heart_broken|icon_target',
                'ui/gemini_npcs.png#npc_menu_goblin',
            ],
            '04-settings': [
                'ui/ui_kit3.png#modal|icon_speaker|icon_note|icon_shake|icon_motion|icon_window',
                'ui/ui_kit2.png#slider_*|toggle_*',
            ],
            '05-tavern-bar': [
                'bg/tavern_hub.png',
                'ui/tavern_barkeep.png',
                'ui/gemini_npcs.png#npc_bartender_still|npc_spy|npc_patron_rich',
                'ui/ui_kit3.png#icon_mug|icon_scroll|icon_dice|icon_back|prop_candle',
            ],
            '06-dice-gamble': [
                'bg/dice_table.png',
                'ui/gemini_npcs.png#npc_dealer',
                'ui/gemini_props.png#dice_*|dice_cup|felt_mat|coin_stack|prop_candle|prop_lantern',
                'ui/ui_kit3.png#icon_dice|icon_dice_pair',
            ],
        }
    }
    ensure(OUT / 'gemini_manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print('wrote gemini_manifest.json')
    print('done')


if __name__ == '__main__':
    main()
