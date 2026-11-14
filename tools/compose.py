"""Preview a rig: python -I tools/compose.py art/<name> [out.png]
Draws the layers from rig.json at 3x next to raw/full.png scaled to the same height."""
import json, os, sys
from PIL import Image

folder = sys.argv[1]
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(folder, "preview.png")
rig = json.load(open(os.path.join(folder, "rig.json")))
Z = 3
W, H = 420 * Z, 300 * Z
ox, oy = 150 * Z, 285 * Z
canvas = Image.new("RGBA", (W, H), (70, 74, 84, 255))
for key in rig["order"]:
    p = rig["parts"][key]
    im = Image.open(os.path.join(folder, p["file"])).convert("RGBA")
    s = p["scale"] * Z
    im = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS)
    px, py = p["pivot"][0] * s, p["pivot"][1] * s
    x = ox + p["pos"][0] * Z - px
    y = oy + p["pos"][1] * Z - py
    canvas.alpha_composite(im, (round(x), round(y)))
full = Image.open(os.path.join(folder, "raw", "full.png")).convert("RGBA")
fs = rig["stageHeight"] * Z / 944
full = full.resize((round(full.width * fs), round(full.height * fs)), Image.LANCZOS)
canvas.alpha_composite(full, (round(310 * Z - full.width / 2), round(oy - 1000 * fs)))
# ground line
for x in range(W):
    canvas.putpixel((x, oy), (255, 255, 255, 120))
canvas.save(out)
print("wrote", out, canvas.size)
