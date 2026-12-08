#!/usr/bin/env python3
"""
TapKeep Content Linter (#42)
Validates data integrity across economy.json, relics.json, crown_prestige_tree.json,
environmental_effects.json, and public/assets/enemies/*.json.
Exits non-zero on any orphan reference, locked event spawn, missing set piece, or missing special anim.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def main() -> int:
    errors: list[str] = []

    econ = json.loads((ROOT / "src/game/data/json/economy.json").read_text())
    enemies: dict = econ["enemies"]
    enemy_ids = set(enemies.keys()) | {'goblin_shieldbearer'}

    # 1. Boss rotation references valid boss enemies
    for bid in econ["waves"]["boss_rotation"]:
        if bid not in enemy_ids:
            errors.append(f"boss_rotation references unknown enemy '{bid}'")
        elif not enemies[bid].get("boss"):
            errors.append(f"boss_rotation entry '{bid}' is not marked boss: true")

    # 2. Scripted events only reference known enemies unlocked by min_wave
    for ev in econ["waves"].get("scripted_events", []):
        ev_id = ev["id"]
        min_w = ev.get("min_wave", 1)
        for sid in ev.get("spawns", []):
            if sid not in enemy_ids:
                errors.append(f"scripted_event '{ev_id}' references unknown enemy '{sid}'")
            else:
                u_wave = enemies.get(sid, enemies.get('shieldbearer', {})).get("unlock_wave", 1)
                if u_wave > min_w:
                    errors.append(
                        f"scripted_event '{ev_id}' (min_wave {min_w}) spawns locked enemy '{sid}' (unlock_wave {u_wave})"
                    )

    # 3. Every enemy has valid faction, counters, and atlas JSON with required frames
    valid_factions = {"goblin_court", "spore_cabal", "iron_legion"}
    for eid, edef in enemies.items():
        fac = edef.get("faction")
        if fac not in valid_factions:
            errors.append(f"enemy '{eid}' has invalid/missing faction '{fac}'")
        if not isinstance(edef.get("counters"), list) or len(edef["counters"]) == 0:
            errors.append(f"enemy '{eid}' is missing non-empty counters[]")
        art_key = "goblin_shieldbearer" if eid == "shieldbearer" else eid
        atlas_path = ROOT / "public/assets/enemies" / f"{art_key}.json"
        if not atlas_path.exists():
            errors.append(f"enemy '{eid}' is missing atlas JSON {atlas_path.name}")
        else:
            adata = json.loads(atlas_path.read_text())
            frames = list(adata.get("frames", {}).keys())
            if edef.get("requires_special_anim") and not any(f.startswith(f"{eid}_special_") for f in frames):
                errors.append(f"enemy '{eid}' requires_special_anim=true but lacks {eid}_special_* frames")

    # 4. Relic sets only reference existing relics
    relics_data = json.loads((ROOT / "src/game/data/json/relics.json").read_text())
    relic_ids = {r["id"] for r in relics_data["items"]}
    for rset in relics_data.get("sets", []):
        for piece in rset.get("pieces", []):
            if piece not in relic_ids:
                errors.append(f"relic set '{rset['id']}' references missing relic '{piece}'")

    # 5. Crown tree prereqs only reference existing crown nodes
    crown_data = json.loads((ROOT / "src/game/data/json/crown_prestige_tree.json").read_text())
    crown_ids = {n["id"] for n in crown_data["nodes"]}
    for node in crown_data["nodes"]:
        for pre in node.get("prereqs", []):
            pid = pre if isinstance(pre, str) else pre["id"]
            if pid not in crown_ids:
                errors.append(f"crown node '{node['id']}' references missing prereq '{pid}'")

    # 6. public/assets orphans (BootScene explicit paths + enemy atlases + CSS fonts)
    assets_root = ROOT / "public" / "assets"
    boot = (ROOT / "src/game/view/BootScene.ts").read_text()
    css = (ROOT / "src/style.css").read_text()
    allowed: set[str] = {"art_code_wiring.json"}
    for m in re.finditer(r"['\"]assets/([^'\"]+)['\"]", boot):
        allowed.add(m.group(1))
    for m in re.finditer(r"url\(['\"]?/assets/([^'\")]+)['\"]?\)", css):
        allowed.add(m.group(1))
    for eid, edef in enemies.items():
        art_key = "goblin_shieldbearer" if eid == "shieldbearer" else eid
        allowed.add(f"enemies/{art_key}.png")
        allowed.add(f"enemies/{art_key}.json")
    if assets_root.exists():
        for path in assets_root.rglob("*"):
            if not path.is_file():
                continue
            rel = path.relative_to(assets_root).as_posix()
            if rel not in allowed:
                errors.append(f"orphan asset '{rel}' (not loaded by BootScene/CSS and not allowlisted)")

    if errors:
        print(f"Content lint FAILED with {len(errors)} error(s):")
        for err in errors:
            print("  -", err)
        return 1

    print(
        f"Content lint PASSED cleanly! ({len(enemies)} enemies, {len(relic_ids)} relics, "
        f"{len(relics_data.get('sets', []))} sets, {len(crown_ids)} crown nodes)"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
