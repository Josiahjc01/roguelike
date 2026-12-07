#!/usr/bin/env python3
"""
TapKeep Relic Set Threshold Draft Generator (#43)
Proposes balanced 2-piece and 4-piece set threshold effects with cap suggestions
from the member relics in relics.json. Outputs JSON draft only (no runtime dependency).
"""
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

CAP_SUGGESTIONS = {
    "executeShatter": 0.8,
    "hornEchoDmg": 12.0,
    "critSlowAura": 0.35,
    "onKillGoldPulse": 1.2,
    "bossPhaseShatter": 8.0,
    "nestBurnAura": 0.6,
    "pierce": 0.65,
    "interest": 0.25,
}


def draft_thresholds() -> dict:
    rd = json.loads((ROOT / "src/game/data/json/relics.json").read_text())
    by_id = {r["id"]: r for r in rd["items"]}
    drafts = []
    for rset in rd.get("sets", []):
        kinds = Counter()
        for pid in rset["pieces"]:
            for eff in by_id.get(pid, {}).get("effects", []):
                kinds[eff["kind"]] += 1
        top = [k for k, _ in kinds.most_common(2)]
        drafts.append(
            {
                "setId": rset["id"],
                "memberCount": len(rset["pieces"]),
                "dominantKinds": top,
                "suggestedCaps": {k: CAP_SUGGESTIONS[k] for k in top if k in CAP_SUGGESTIONS},
            }
        )
    return {"drafts": drafts}


if __name__ == "__main__":
    print(json.dumps(draft_thresholds(), indent=2))
    sys.exit(0)
