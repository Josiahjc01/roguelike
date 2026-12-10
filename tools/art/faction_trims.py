#!/usr/bin/env python3
"""
TapKeep Must #7 — Faction Trim Kits Generator
Generates per-faction recolor + hard-pixel prop trim atlas variants for
Goblin Court, Spore Cabal, and Iron Legion from the PR #31 enemy masters,
plus the standalone faction_trims.png/.json prop overlay atlas and a
side-by-side QA comparison sheet.

Usage:
  python3 tools/art/faction_trims.py
"""
import json
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
ENEMIES_DIR = os.path.join(REPO, "public", "assets", "enemies")
OUT_DIR = os.path.join(ENEMIES_DIR, "factions")
QA_DIR = os.path.join(REPO, "docs", "qa")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(QA_DIR, exist_ok=True)

INK = (0x2a, 0x1a, 0x14, 255)
CREAM = (0xf8, 0xf0, 0xda, 255)

REPRESENTATIVE = {
    "goblin_court": ["goblin_grunt", "goblin_sprinter", "frenzy_raider"],
    "spore_cabal": ["mushroom_shaman", "briar_mite", "hex_channeler"],
    "iron_legion": ["goblin_shieldbearer", "iron_warden", "aegis_warden"],
}

# Target stepped luminance ramps per faction (preserving #2a1a14 ink & #f8f0da cream hit flash)
FACTION_RAMPS = {
    "goblin_court": {
        "dark":   (0x3a, 0x4c, 0x26),
        "mid":    (0x62, 0x84, 0x42),
        "light":  (0x98, 0xb8, 0x62),
        "accent": (0xcc, 0x3a, 0x2e),  # scrap crimson banner cloth
        "trim":   (0xea, 0xb5, 0x44),  # scrap brass clasp
    },
    "spore_cabal": {
        "dark":   (0x3e, 0x22, 0x4e),
        "mid":    (0x74, 0x42, 0x8c),
        "light":  (0x3e, 0xa8, 0x98),  # fungal teal highlight
        "accent": (0x9c, 0xf4, 0xd8),  # hard-step biolight (no soft glow)
        "trim":   (0xc4, 0x74, 0xd8),
    },
    "iron_legion": {
        "dark":   (0x48, 0x40, 0x3e),
        "mid":    (0x6f, 0x6a, 0x6a),
        "light":  (0xba, 0xb4, 0xaa),
        "accent": (0xea, 0xb5, 0x44),  # brass rivets & trim
        "trim":   (0xcc, 0x3a, 0x2e),  # crimson warrant wax seal
    },
}

def recolor_cell_for_faction(cell_rgba, faction, is_hit_flash=False, is_death=False, frame_idx=0):
    arr = np.array(cell_rgba).copy()
    mask = arr[:, :, 3] == 255
    if not mask.any() or is_hit_flash:
        return Image.fromarray(arr, "RGBA")

    r = arr[:, :, 0].astype(np.float32)
    g = arr[:, :, 1].astype(np.float32)
    b = arr[:, :, 2].astype(np.float32)
    lum = (0.299 * r + 0.587 * g + 0.114 * b)

    # Protect pure outline (#2a1a14) and pure cream flash (#f8f0da)
    is_ink = mask & (lum < 48)
    is_cream = mask & (r > 235) & (g > 225) & (b > 200)
    paintable = mask & (~is_ink) & (~is_cream)

    ramp = FACTION_RAMPS[faction]
    # Blend 55% toward the faction's stepped luminance ramp so the base enemy silhouette/anatomy stays readable
    target = np.zeros_like(arr[:, :, :3], dtype=np.float32)
    t_dark = np.array(ramp["dark"], dtype=np.float32)
    t_mid = np.array(ramp["mid"], dtype=np.float32)
    t_light = np.array(ramp["light"], dtype=np.float32)

    low_m = paintable & (lum < 95)
    mid_m = paintable & (lum >= 95) & (lum < 165)
    hi_m = paintable & (lum >= 165)

    target[low_m] = t_dark
    target[mid_m] = t_mid
    target[hi_m] = t_light

    blend = 0.58
    for ch in range(3):
        arr[paintable, ch] = np.clip(
            arr[paintable, ch] * (1.0 - blend) + target[paintable, ch] * blend,
            0, 255
        ).astype(np.uint8)

    # Add hard-pixel faction prop trim on live frames (not death/flash)
    if not is_death:
        ys, xs = np.where(mask)
        top_y, bot_y = int(ys.min()), int(ys.max())
        left_x, right_x = int(xs.min()), int(xs.max())
        h, w = arr.shape[:2]

        if faction == "goblin_court":
            # Crude red-and-gold war scrap pennant on upper-right back
            px = min(w - 4, right_x)
            py = max(2, top_y - 2)
            # Pole
            for dy in range(0, 6):
                if py + dy < h:
                    arr[py + dy, max(0, px - 1)] = INK
                    arr[py + dy, px] = (0x9a, 0x6a, 0x44, 255)
            # Fluttering 3x2 crimson scrap cloth
            flutter = 1 if (frame_idx % 2 == 1) else 0
            for dx in range(1, 4):
                tx = min(w - 1, px + dx)
                ty = max(0, min(h - 2, py + (flutter if dx > 1 else 0)))
                arr[ty, tx] = (*ramp["accent"], 255)
                arr[ty + 1, tx] = (*ramp["trim"], 255) if dx == 1 else (*ramp["accent"], 255)

        elif faction == "spore_cabal":
            # 2 crisp hard-pixel biolight spore motes floating near crown (zero soft glow)
            m1x = max(1, left_x + 1)
            m1y = max(1, top_y - 2 + (frame_idx % 2))
            m2x = min(w - 2, right_x - 1)
            m2y = max(1, top_y - 1 + ((frame_idx + 1) % 2))
            for mx, my in [(m1x, m1y), (m2x, m2y)]:
                arr[my, mx] = (*ramp["accent"], 255)
                if my + 1 < h and arr[my + 1, mx, 3] == 0:
                    arr[my + 1, mx] = INK

        elif faction == "iron_legion":
            # Brass shoulder rivet stud + crimson wax warrant seal on torso/shield edge
            rx = min(w - 3, (left_x + right_x) // 2 + 2)
            ry = max(2, top_y + (bot_y - top_y) // 3)
            arr[ry, rx] = (*ramp["accent"], 255)
            arr[ry, rx + 1] = (0xb0, 0x7a, 0x24, 255)
            if ry + 2 < h:
                arr[ry + 2, rx] = (*ramp["trim"], 255)
                arr[ry + 2, rx + 1] = INK

    return Image.fromarray(arr, "RGBA")

def build_faction_atlases():
    manifest = []
    for faction, keys in REPRESENTATIVE.items():
        for art_key in keys:
            src_png = os.path.join(ENEMIES_DIR, f"{art_key}.png")
            src_json = os.path.join(ENEMIES_DIR, f"{art_key}.json")
            im = Image.open(src_png).convert("RGBA")
            with open(src_json) as f:
                jd = json.load(f)

            out_key = f"{art_key}__{faction}"
            out_im = Image.new("RGBA", im.size, (0, 0, 0, 0))
            new_frames = {}

            for idx, (fname, fmeta) in enumerate(jd["frames"].items()):
                r = fmeta["frame"]
                cell = im.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"]))
                # Detect cream hit-flash frame (late hit frame) or death frame
                is_hit = "_hit_" in fname
                is_death = "_death_" in fname
                # Check if mostly cream
                carr = np.array(cell)
                cmask = carr[:, :, 3] == 255
                is_flash = is_hit and cmask.any() and (
                    ((carr[cmask, 0] > 230) & (carr[cmask, 1] > 220)).mean() > 0.45
                )
                trimmed = recolor_cell_for_faction(cell, faction, is_hit_flash=is_flash, is_death=is_death, frame_idx=idx)
                out_im.paste(trimmed, (r["x"], r["y"]), trimmed)
                new_fname = fname.replace(f"{art_key}_", f"{out_key}_", 1)
                new_frames[new_fname] = fmeta

            out_png_path = os.path.join(OUT_DIR, f"{out_key}.png")
            out_json_path = os.path.join(OUT_DIR, f"{out_key}.json")
            out_im.save(out_png_path)
            out_json = {
                "frames": new_frames,
                "meta": {
                    "app": "TapKeep faction_trims.py (Must #7)",
                    "image": f"{out_key}.png",
                    "format": "RGBA8888",
                    "size": {"w": out_im.width, "h": out_im.height},
                    "scale": "1",
                    "faction": faction,
                    "baseArtKey": art_key,
                },
            }
            with open(out_json_path, "w") as f:
                json.dump(out_json, f, indent=2)
            manifest.append((faction, art_key, out_key, len(new_frames)))
            print(f"  Built {out_key} ({out_im.width}x{out_im.height}, {len(new_frames)} frames)")
    return manifest

def build_prop_overlay_atlas():
    # 7 standalone 16x16 hard-pixel prop overlays (112x16 horizontal strip)
    props = [
        "court_banner",
        "court_scrap_pauldron",
        "cabal_spore_cap",
        "cabal_motes",
        "legion_brass_pauldron",
        "legion_warrant_seal",
        "legion_shield_boss",
    ]
    sheet = Image.new("RGBA", (16 * len(props), 16), (0, 0, 0, 0))
    frames = {}

    def draw_outlined(draw_fn):
        cell = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        d = ImageDraw.Draw(cell)
        draw_fn(d)
        arr = np.array(cell)
        m = arr[:, :, 3] > 0
        dil = ndimage.binary_dilation(m, structure=np.array([[0,1,0],[1,1,1],[0,1,0]]))
        arr[dil & (~m)] = INK
        return Image.fromarray(arr, "RGBA")

    # 1. court_banner
    def d_banner(d):
        d.line([(4, 2), (4, 14)], fill=(0x9a, 0x6a, 0x44, 255), width=2)
        d.polygon([(5, 3), (13, 4), (11, 7), (13, 10), (5, 10)], fill=(0xcc, 0x3a, 0x2e, 255))
        d.rectangle([5, 3, 7, 10], fill=(0xea, 0xb5, 0x44, 255))
    # 2. court_scrap_pauldron
    def d_scrap(d):
        d.rectangle([3, 5, 12, 11], fill=(0x6e, 0x46, 0x30, 255))
        d.rectangle([4, 6, 11, 9], fill=(0x9a, 0x6a, 0x44, 255))
        d.point([(5, 7), (10, 7)], fill=(0xea, 0xb5, 0x44, 255))
        d.line([(3, 11), (12, 11)], fill=(0x7c, 0x9a, 0x5a, 255))
    # 3. cabal_spore_cap
    def d_cap(d):
        d.chord([2, 4, 13, 13], 180, 360, fill=(0x74, 0x42, 0x8c, 255))
        d.rectangle([6, 9, 9, 13], fill=(0xd4, 0xbe, 0x94, 255))
        d.point([(5, 6), (8, 5), (10, 7)], fill=(0x9c, 0xf4, 0xd8, 255))
    # 4. cabal_motes
    def d_motes(d):
        for mx, my, col in [(4, 4, (0x9c,0xf4,0xd8,255)), (10, 6, (0x4e,0xc4,0xb0,255)), (6, 11, (0x9c,0xf4,0xd8,255)), (12, 11, (0xc4,0x74,0xd8,255))]:
            d.rectangle([mx, my, mx+1, my+1], fill=col)
    # 5. legion_brass_pauldron
    def d_pauldron(d):
        d.pieslice([2, 4, 13, 14], 180, 360, fill=(0xba, 0xb4, 0xaa, 255))
        d.line([(3, 9), (12, 9)], fill=(0xea, 0xb5, 0x44, 255), width=2)
        d.point([(5, 7), (10, 7)], fill=(0xea, 0xb5, 0x44, 255))
    # 6. legion_warrant_seal
    def d_seal(d):
        d.rectangle([5, 8, 10, 14], fill=(0xf8, 0xf0, 0xda, 255))
        d.ellipse([4, 3, 11, 10], fill=(0xcc, 0x3a, 0x2e, 255))
        d.rectangle([6, 5, 9, 8], fill=(0xea, 0xb5, 0x44, 255))
    # 7. legion_shield_boss
    def d_boss(d):
        d.ellipse([3, 3, 12, 12], fill=(0x6f, 0x6a, 0x6a, 255))
        d.ellipse([5, 5, 10, 10], fill=(0xea, 0xb5, 0x44, 255))
        d.point([(7, 7)], fill=(0xf8, 0xf0, 0xda, 255))

    fns = [d_banner, d_scrap, d_cap, d_motes, d_pauldron, d_seal, d_boss]
    for idx, (name, fn) in enumerate(zip(props, fns)):
        cell = draw_outlined(fn)
        sheet.paste(cell, (idx * 16, 0), cell)
        frames[name] = {
            "frame": {"x": idx * 16, "y": 0, "w": 16, "h": 16},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": 16, "h": 16},
            "sourceSize": {"w": 16, "h": 16},
            "pivot": {"x": 0.5, "y": 0.5},
        }
    sheet.save(os.path.join(OUT_DIR, "faction_trims.png"))
    with open(os.path.join(OUT_DIR, "faction_trims.json"), "w") as f:
        json.dump({
            "frames": frames,
            "meta": {
                "app": "TapKeep faction_trims.py (Must #7)",
                "image": "faction_trims.png",
                "format": "RGBA8888",
                "size": {"w": sheet.width, "h": sheet.height},
                "scale": "1",
            },
        }, f, indent=2)
    print(f"  Built faction_trims.png/.json ({len(props)} prop overlays)")

def build_qa_comparison_strip():
    # Side-by-side 3x comparison: Base Master vs Faction Trim for all 9 representatives + 7 props
    w = 9 * 108 + 24
    h = 340
    board = Image.new("RGBA", (w, h), (34, 28, 24, 255))
    d = ImageDraw.Draw(board)
    col = 0
    for faction, keys in REPRESENTATIVE.items():
        for art_key in keys:
            x = 12 + col * 108
            base = Image.open(os.path.join(ENEMIES_DIR, f"{art_key}.png")).convert("RGBA").crop((0, 0, 32, 32))
            fac = Image.open(os.path.join(OUT_DIR, f"{art_key}__{faction}.png")).convert("RGBA").crop((0, 0, 32, 32))
            board.alpha_composite(base.resize((96, 96), Image.Resampling.NEAREST), (x, 20))
            board.alpha_composite(fac.resize((96, 96), Image.Resampling.NEAREST), (x, 130))
            col += 1
    # Bottom row: 7 prop overlays at 3x
    props_im = Image.open(os.path.join(OUT_DIR, "faction_trims.png")).convert("RGBA")
    for i in range(7):
        p = props_im.crop((i*16, 0, (i+1)*16, 16)).resize((48, 48), Image.Resampling.NEAREST)
        board.alpha_composite(p, (20 + i * 64, 255))
    out_qa = os.path.join(QA_DIR, "faction_trims_comparison.png")
    board.save(out_qa)
    print(f"  Saved {out_qa}")

if __name__ == "__main__":
    print("Building MUST #7: Faction Trim Kits ...")
    build_faction_atlases()
    build_prop_overlay_atlas()
    build_qa_comparison_strip()
