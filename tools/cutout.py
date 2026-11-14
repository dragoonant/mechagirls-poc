"""Cut generated layers out of their white background and trim them.

Usage:  python -I tools/cutout.py art/<name>
Reads   art/<name>/raw/*.png (Gemini output on pure white)
Writes  art/<name>/<layer>.png (RGBA, trimmed, 2 px padding) and prints the crop offsets.

Needs Pillow and numpy. The background is removed by a flood fill from the four corners, so
enclosed white areas (eye highlights, the chest insignia) are kept. Edge pixels get a 1 px feather.
"""
import json, os, sys
from collections import deque

import numpy as np
from PIL import Image, ImageFilter

TOL = 28  # how far from pure white a pixel may be and still count as background
HOLE = 2500  # enclosed white regions larger than this (px) are removed as well


def cutout(path: str, pad: int = 2):
    im = Image.open(path).convert("RGBA")
    a = np.asarray(im).astype(np.int16)
    h, w = a.shape[:2]
    whiteish = (a[:, :, :3].min(axis=2) >= 255 - TOL)
    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for y, x in ((0, 0), (0, w - 1), (h - 1, 0), (h - 1, w - 1)):
        if whiteish[y, x] and not bg[y, x]:
            bg[y, x] = True
            q.append((y, x))
    while q:
        y, x = q.popleft()
        for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= ny < h and 0 <= nx < w and whiteish[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))
    # enclosed white areas bigger than HOLE px (a blank face behind a hair layer) are background too;
    # small ones (eye highlights, the chest insignia) stay
    from scipy import ndimage
    enclosed = whiteish & ~bg
    lab, n = ndimage.label(enclosed)
    if n:
        sizes = ndimage.sum(enclosed, lab, range(1, n + 1))
        for i, sz in enumerate(sizes, 1):
            if sz > HOLE:
                bg |= lab == i
    # alpha: background 0, content 255, with a soft edge from a 1 px blur of the mask
    mask = Image.fromarray(((~bg) * 255).astype(np.uint8))
    soft = mask.filter(ImageFilter.GaussianBlur(0.7))
    alpha = np.asarray(soft).astype(np.int16)
    # inside the flood-filled background keep alpha 0 so the blur never bleeds white outwards
    alpha[bg & (alpha < 128)] = 0
    rgb = a[:, :, :3].copy()
    # un-premultiply the white fringe on edge pixels so the feather does not look pale
    edge = (alpha > 0) & (alpha < 255)
    f = (alpha[edge] / 255.0)[:, None]
    rgb[edge] = np.clip((rgb[edge] - 255 * (1 - f)) / np.maximum(f, 0.05), 0, 255)
    out = np.dstack([rgb, alpha]).astype(np.uint8)
    ys, xs = np.where(alpha > 0)
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, w)
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, h)
    return out, (int(x0), int(y0), int(x1 - x0), int(y1 - y0))


def main():
    folder = sys.argv[1]
    raw = os.path.join(folder, "raw")
    crops = {}
    files = sorted(f for f in os.listdir(raw) if f.lower().endswith(".png") and f != "full.png")
    # expression variants (head-*.png) share the head's crop box so they swap in place
    files.sort(key=lambda f: (f != "head.png", f))
    for f in files:
        out, box = cutout(os.path.join(raw, f))
        name = os.path.splitext(f)[0]
        base = name.split("-")[0]
        if name != base and base in crops:
            box = crops[base]
        x0, y0, bw, bh = box
        Image.fromarray(out[y0:y0 + bh, x0:x0 + bw]).save(os.path.join(folder, f), optimize=True)
        crops[name] = box
        print(f"{name:18s} crop x={box[0]:4d} y={box[1]:4d} w={box[2]:4d} h={box[3]:4d}")
    with open(os.path.join(folder, "crops.json"), "w") as fh:
        json.dump(crops, fh, indent=1)


if __name__ == "__main__":
    main()
