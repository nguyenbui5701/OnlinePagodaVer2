"""Quantify the paired clean WebGL screenshots. Usage: python verify-pixels.py."""
import json
import math
from pathlib import Path

from PIL import Image, ImageChops

directory = Path(__file__).resolve().parent


def frame(name):
    image = Image.open(directory / f"{name}.png").convert("RGB")
    assert image.size == (720, 1280), name
    return image


def difference(a, b):
    diff = ImageChops.difference(a, b)
    pixels = list(diff.getdata())
    return {
        "changedPixels": sum(max(pixel) > 0 for pixel in pixels),
        "overThreshold4": sum(max(pixel) > 4 for pixel in pixels),
        "maxChannelDelta": max(map(max, pixels)),
        "region": diff.getbbox(),
    }


gallery = json.loads((directory / "gallery.json").read_text(encoding="utf-8"))
assert not gallery["errors"]
assert len(gallery["offParity"]["identicalPng"]) == 6
moon = frame("moon-full")
# This rectangle is entirely above the actual canopy at the controlled phase pose.
sky = (0, 0, 720, 140)
stationary = difference(moon.crop(sky), frame("moon-later").crop(sky))
assert stationary["changedPixels"] == 0, stationary
transitions = []
for sample in gallery["anchoring"]:
    x, y = sample["expectedMoonPx"]
    rendered = frame(sample["name"])
    # The full illuminated disc is distinctly more luminous than the surrounding sky.
    pixels = [(col, row) for row in range(round(y) - 44, round(y) + 45)
              for col in range(round(x) - 44, round(x) + 45)
              if min(rendered.getpixel((col, row))) >= 150]
    assert len(pixels) > 1200, sample["name"]
    centroid = [sum(point[axis] + .5 for point in pixels) / len(pixels) for axis in (0, 1)]
    offset = math.dist(centroid, (x, y))
    assert offset < 2.5, (sample["name"], offset)
    transitions.append({"name": sample["name"], "centroid": centroid, "predictionErrorPx": offset})

phase_counts = {}
expected_x, expected_y = gallery["anchoring"][0]["expectedMoonPx"]
for phase in ("crescent", "gibbous", "full"):
    image = frame(f"moon-{phase}")
    patch = image.crop((round(expected_x)-42, round(expected_y)-42, round(expected_x)+43, round(expected_y)+43))
    phase_counts[phase] = sum(min(pixel) >= 150 for pixel in patch.getdata())
assert phase_counts["crescent"] < phase_counts["gibbous"] < phase_counts["full"]
root = difference(frame("roots-existing"), frame("roots-enhanced"))
mountain = difference(frame("mountains-off"), frame("mountains-subtle"))
assert root["overThreshold4"] > 100 and root["region"][1] > 795, root
assert mountain["overThreshold4"] > 100 and 470 < mountain["region"][1] < mountain["region"][3] < 720, mountain
print(json.dumps({"skyTimeParity": stationary, "worldMoonProjection": transitions, "litMoonPixels": phase_counts,
                  "rootMist": root, "mountainMist": mountain}, indent=2))
