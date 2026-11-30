"""Check the 720x1280 three-way captures and report the affected root area."""
import json
from pathlib import Path

from PIL import Image, ImageChops

folder = Path(__file__).resolve().parent
receipt = json.loads((folder / "compare.json").read_text(encoding="utf-8"))
assert not receipt["errors"]


def open_frame(name):
    frame = Image.open(folder / f"{name}.png").convert("RGB")
    assert frame.size == (720, 1280), name
    return frame


shots = {}
for shot in ("HERO_WIDE", "UNDER_TREE_GOLD"):
    base = open_frame(f"existing-{shot}")
    assert not ImageChops.difference(base, open_frame(f"candidate-existing-{shot}")).getbbox()
    comparables = [receipt["results"][variant][shot] for variant in ("existing", "reviewed", "refined")]
    assert all(state["pose"] == comparables[0]["pose"] and state["time"] == comparables[0]["time"]
               for state in comparables)
    findings = {}
    for variant in ("reviewed", "refined"):
        diff = ImageChops.difference(base, open_frame(f"{variant}-{shot}"))
        bounds = diff.getbbox()
        assert bounds and bounds[1] > 790, (shot, variant, bounds)
        findings[variant] = {"region": bounds, "pixelsWithChannelDeltaOver4": sum(max(p) > 4 for p in diff.getdata())}
    growth = findings["refined"]["pixelsWithChannelDeltaOver4"] / findings["reviewed"]["pixelsWithChannelDeltaOver4"]
    assert growth > 1.5, (shot, findings)
    shots[shot] = {"existingParity": True, "affectedAreaRatio": growth, **findings}
print(json.dumps(shots, indent=2))
