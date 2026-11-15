"""Walkable grid for the overworld from the painted map (art/bg/raw/world.png).

Usage: python -I tools/walkmask.py

A cell (CELL px of the painting) is blocked when most of it is open sea (dark teal by colour), or
when it lies in one of the hand-drawn BLOCKED boxes (the drydock basin, the factory hall). Writes
src/walkgrid.json ({cell, cols, rows, bits} with one base64 bit per cell, 1 = walkable) and an overlay
PNG next to the candidates for a visual check.
"""
import base64, json, os
import numpy as np
from PIL import Image, ImageDraw

CELL = 16
SRC, OUT, PREVIEW = "art/bg/raw/world.png", "src/walkgrid.json", "art/bg/flux/world-walkgrid.png"
# image-pixel boxes (x0, y0, x1, y1) that are never walkable
BLOCKED = [(738, 522, 1240, 990), (1030, 140, 1470, 440)]

im = Image.open(SRC).convert("RGB"); a = np.asarray(im).astype(int)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
water = (b > r + 18) & (g > r + 8) & ((r + g + b) < 420)
H, W = water.shape; cols, rows = W // CELL, H // CELL
grid = np.ones((rows, cols), bool)
for cy in range(rows):
    for cx in range(cols):
        blk = water[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL]
        if blk.mean() > 0.5: grid[cy, cx] = False
        px, py = (cx + 0.5) * CELL, (cy + 0.5) * CELL
        for x0, y0, x1, y1 in BLOCKED:
            if x0 <= px < x1 and y0 <= py < y1: grid[cy, cx] = False
bits = np.packbits(grid.flatten().astype(np.uint8))
json.dump({"cell": CELL, "cols": cols, "rows": rows, "bits": base64.b64encode(bits.tobytes()).decode()}, open(OUT, "w"))
ov = im.copy(); d = ImageDraw.Draw(ov, "RGBA")
for cy in range(rows):
    for cx in range(cols):
        if not grid[cy, cx]: d.rectangle((cx * CELL, cy * CELL, (cx + 1) * CELL - 1, (cy + 1) * CELL - 1), fill=(255, 40, 40, 90))
ov.resize((W // 2, H // 2)).save(PREVIEW)
print(f"{cols}x{rows} cells, {grid.mean():.0%} walkable, wrote {OUT} ({os.path.getsize(OUT)} bytes) and {PREVIEW}")
