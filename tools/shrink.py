"""Shrink a character's layer PNGs for the web build and rewrite rig.json to match.

Usage: python -I tools/shrink.py art/<name> [--factor 0.5] [--colors 256]

The source of truth stays in raw/ (the concept and the removal edits), so layers can be re-cut at
full size any time with tools/subtract.py. This halves the layer PNGs (they are drawn at about a
fifth of their size on the 1280x720 stage, so half resolution is still sharp at 2x device pixels)
and quantizes them to a palette, then scales every pivot and scale in rig.json so the rig does
not move. Records "shrunk" in rig.json and refuses to shrink twice.
"""
import json, os, sys
from PIL import Image

folder = sys.argv[1]
f = float(sys.argv[sys.argv.index("--factor") + 1]) if "--factor" in sys.argv else 0.5
colors = int(sys.argv[sys.argv.index("--colors") + 1]) if "--colors" in sys.argv else 256
rig_p = os.path.join(folder, "rig.json")
rig = json.load(open(rig_p))
if rig.get("shrunk"):
    print(folder, "already shrunk by", rig["shrunk"]); sys.exit(0)
files = {p["file"] for p in rig["parts"].values()} | set(rig.get("expressions", {}).values())
before = after = 0
for name in sorted(files):
    path = os.path.join(folder, name)
    if not os.path.exists(path) or name.startswith("../"): continue
    im = Image.open(path).convert("RGBA")
    before += os.path.getsize(path)
    small = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.LANCZOS)
    q = small.quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q.save(path, optimize=True)
    after += os.path.getsize(path)
for p in rig["parts"].values():
    p["scale"] = round(p["scale"] / f, 5)
    p["pivot"] = [round(p["pivot"][0] * f), round(p["pivot"][1] * f)]
rig["shrunk"] = f
json.dump(rig, open(rig_p, "w"), indent=2)
print(f"{folder}: {before / 1e6:.1f} MB -> {after / 1e6:.1f} MB")
