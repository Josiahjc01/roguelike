#!/usr/bin/env python3
"""
TapKeep Enemy Atlas & Content Toolchain (Item #10)

Commands:
  python3 tools/art/enemy_pack.py pack <id> --src <img_path> --size <24|32|48> [--flip-x] [--special]
  python3 tools/art/enemy_pack.py scaffold <id> --size <24|32|48> [--special]
  python3 tools/art/enemy_pack.py validate
"""
import argparse
import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parents[2]
ENEMIES_DIR = ROOT / "public" / "assets" / "enemies"
ECON_PATH = ROOT / "src" / "game" / "data" / "json" / "economy.json"

CORE_ANIMS = [
    ("idle", 4),
    ("walk", 6),
    ("hit", 3),
    ("death", 5),
]
SPECIAL_ANIM = ("special", 3)


def chroma_key_and_fit(src_path: Path, size: int, flip_x: bool = False) -> Image.Image:
    im = Image.open(src_path).convert("RGBA")
    if flip_x:
        im = im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    w, h = im.size
    px = im.load()
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if r > 175 and b > 175 and g < 115 and (r - g) > 75 and (b - g) > 75:
                px[x, y] = (0, 0, 0, 0)
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    pad = max(2, size // 12)
    target = size - pad * 2
    im.thumbnail((target, target), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - im.width) // 2
    oy = size - im.height - 1
    out.paste(im, (ox, max(0, oy)), im)
    # Remove magenta fringe pixels
    opx = out.load()
    for y in range(size):
        for x in range(size):
            r, g, b, a = opx[x, y]
            if a < 90 or (r > 155 and b > 155 and g < 105 and (r - g) > 55):
                opx[x, y] = (0, 0, 0, 0)
    return out


def make_stub_sprite(size: int, seed_name: str) -> Image.Image:
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(out)
    h = sum(ord(c) for c in seed_name)
    body = (90 + (h * 37) % 120, 110 + (h * 53) % 110, 95 + (h * 71) % 120, 255)
    outline = (42, 26, 20, 255)
    pad = max(3, size // 6)
    draw.rectangle([pad, pad, size - pad - 1, size - 2], fill=body, outline=outline)
    eye_y = pad + size // 4
    draw.rectangle([pad + 3, eye_y, pad + 5, eye_y + 2], fill=(255, 240, 140, 255))
    return out


def transform_frame(base: Image.Image, dx: int = 0, dy: int = 0, sx: float = 1.0, sy: float = 1.0, flash: float = 0.0, alpha: float = 1.0, glow: tuple[int, int, int] | None = None) -> Image.Image:
    size = base.width
    nw = max(1, round(size * sx))
    nh = max(1, round(size * sy))
    scaled = base.resize((nw, nh), Image.Resampling.NEAREST)
    frame = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - nw) // 2 + dx
    oy = size - nh + dy
    frame.paste(scaled, (ox, oy), scaled)
    if flash > 0 or alpha < 1.0 or glow is not None:
        px = frame.load()
        for y in range(size):
            for x in range(size):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if flash > 0:
                    r = min(255, int(r + (255 - r) * flash))
                    g = min(255, int(g + (246 - g) * flash))
                    b = min(255, int(b + (220 - b) * flash))
                if glow is not None:
                    r = min(255, int(r * 0.65 + glow[0] * 0.35))
                    g = min(255, int(g * 0.65 + glow[1] * 0.35))
                    b = min(255, int(b * 0.65 + glow[2] * 0.35))
                a = max(0, min(255, int(a * alpha)))
                px[x, y] = (r, g, b, a)
    return frame


def build_strip(enemy_id: str, base: Image.Image, include_special: bool) -> tuple[Image.Image, dict]:
    size = base.width
    anims = list(CORE_ANIMS) + ([SPECIAL_ANIM] if include_special else [])
    frames_out: list[tuple[str, Image.Image]] = []

    for anim, count in anims:
        for i in range(count):
            name = f"{enemy_id}_{anim}_{i}"
            if anim == "idle":
                dy = -1 if i in (1, 2) else 0
                sy = 1.03 if i == 1 else (0.98 if i == 3 else 1.0)
                fr = transform_frame(base, dy=dy, sy=sy)
            elif anim == "walk":
                dy = -2 if i in (1, 4) else (-1 if i in (2, 5) else 0)
                dx = -1 if i in (1, 2) else (1 if i in (4, 5) else 0)
                sx = 1.04 if i in (0, 3) else 0.97
                sy = 0.96 if i in (0, 3) else 1.04
                fr = transform_frame(base, dx=dx, dy=dy, sx=sx, sy=sy)
            elif anim == "hit":
                dx = 2 if i == 0 else (1 if i == 1 else 0)
                flash = 0.85 if i == 0 else (0.45 if i == 1 else 0.15)
                fr = transform_frame(base, dx=dx, sx=0.92, sy=1.08, flash=flash)
            elif anim == "death":
                t = i / max(1, count - 1)
                sy = max(0.25, 1.0 - t * 0.72)
                sx = 1.0 + t * 0.22
                alpha = max(0.15, 1.0 - t * 0.82)
                fr = transform_frame(base, dy=int(t * 2), sx=sx, sy=sy, alpha=alpha)
            else:  # special
                dy = -2 if i == 1 else (-1 if i == 0 else 0)
                sx = 1.08 if i == 2 else 0.95
                sy = 0.94 if i == 2 else 1.08
                fr = transform_frame(base, dy=dy, sx=sx, sy=sy, glow=(120, 230, 255))
            frames_out.append((name, fr))

    strip_w = size * len(frames_out)
    strip = Image.new("RGBA", (strip_w, size), (0, 0, 0, 0))
    atlas_frames: dict = {}
    for idx, (fname, fr) in enumerate(frames_out):
        x = idx * size
        strip.paste(fr, (x, 0), fr)
        atlas_frames[fname] = {
            "frame": {"x": x, "y": 0, "w": size, "h": size},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": size, "h": size},
            "sourceSize": {"w": size, "h": size},
            "pivot": {"x": 0.5, "y": 1},
        }

    atlas = {
        "frames": atlas_frames,
        "meta": {
            "app": "tapkeep-enemy-pack",
            "version": "1.0",
            "image": f"{enemy_id}.png",
            "format": "RGBA8888",
            "size": {"w": strip_w, "h": size},
            "scale": "1",
        },
    }
    return strip, atlas


def save_pack(enemy_id: str, strip: Image.Image, atlas: dict, out_dir: Path = ENEMIES_DIR) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    png_path = out_dir / f"{enemy_id}.png"
    json_path = out_dir / f"{enemy_id}.json"
    strip.save(png_path, optimize=True)
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(atlas, f, indent=2)
        f.write("\n")
    print(f"Wrote {png_path} ({png_path.stat().st_size} bytes) & {json_path} ({len(atlas['frames'])} frames)")


def validate_all(out_dir: Path = ENEMIES_DIR) -> list[str]:
    errors: list[str] = []
    econ = json.loads(ECON_PATH.read_text(encoding="utf-8"))
    enemies = econ.get("enemies", {})
    key_map = {"shieldbearer": "goblin_shieldbearer"}

    for econ_key, cfg in enemies.items():
        art_key = key_map.get(econ_key, econ_key)
        png_path = out_dir / f"{art_key}.png"
        json_path = out_dir / f"{art_key}.json"
        if not png_path.is_file():
            errors.append(f"Missing PNG for {art_key}: {png_path}")
            continue
        if not json_path.is_file():
            errors.append(f"Missing JSON for {art_key}: {json_path}")
            continue
        im = Image.open(png_path)
        data = json.loads(json_path.read_text(encoding="utf-8"))
        meta_size = data.get("meta", {}).get("size", {})
        if meta_size.get("w") != im.width or meta_size.get("h") != im.height:
            errors.append(f"{art_key}: PNG size {im.size} != JSON meta.size {meta_size}")
        frames = data.get("frames", {})
        required = list(CORE_ANIMS)
        if cfg.get("requires_special_anim"):
            required.append(SPECIAL_ANIM)
        for anim, count in required:
            for i in range(count):
                fn = f"{art_key}_{anim}_{i}"
                if fn not in frames:
                    errors.append(f"{art_key}: missing frame {fn}")
                    continue
                piv = frames[fn].get("pivot", {})
                if piv.get("x") != 0.5 or piv.get("y") != 1:
                    errors.append(f"{art_key}/{fn}: pivot {piv} != (0.5, 1)")
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description="TapKeep enemy atlas pack/scaffold/validate CLI")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_pack = sub.add_parser("pack", help="Pack a Nano Banana image into an animated enemy atlas")
    p_pack.add_argument("id")
    p_pack.add_argument("--src", required=True)
    p_pack.add_argument("--size", type=int, choices=[24, 32, 48], default=32)
    p_pack.add_argument("--flip-x", action="store_true")
    p_pack.add_argument("--special", action="store_true")
    p_pack.add_argument("--out-dir", default=str(ENEMIES_DIR))

    p_scaf = sub.add_parser("scaffold", help="Scaffold a valid stub enemy pack")
    p_scaf.add_argument("id")
    p_scaf.add_argument("--size", type=int, choices=[24, 32, 48], default=32)
    p_scaf.add_argument("--special", action="store_true")
    p_scaf.add_argument("--out-dir", default=str(ENEMIES_DIR))

    p_val = sub.add_parser("validate", help="Validate all enemy atlases against economy.json")
    p_val.add_argument("--out-dir", default=str(ENEMIES_DIR))

    args = parser.parse_args()
    if args.cmd == "pack":
        base = chroma_key_and_fit(Path(args.src), args.size, flip_x=args.flip_x)
        strip, atlas = build_strip(args.id, base, include_special=args.special)
        save_pack(args.id, strip, atlas, Path(args.out_dir))
        return 0
    if args.cmd == "scaffold":
        base = make_stub_sprite(args.size, args.id)
        strip, atlas = build_strip(args.id, base, include_special=args.special)
        save_pack(args.id, strip, atlas, Path(args.out_dir))
        return 0
    if args.cmd == "validate":
        errs = validate_all(Path(args.out_dir))
        if errs:
            for e in errs:
                print("ERROR:", e, file=sys.stderr)
            return 1
        print("All enemy atlases validated cleanly!")
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
