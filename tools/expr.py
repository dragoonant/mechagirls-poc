"""Expression variants for a head cut out by tools/subtract.py.

  python -I tools/expr.py art/<name> prepare
      writes raw/head-crop.png: the head's box from full.png, padded and upscaled so Flux edits it
      in place, plus raw/head-crop.json with the box.
  node tools/flux-gen.mjs edit art/<name>/flux "<edit prompt>" --image art/<name>/raw/head-crop.png --tag eyes-closed
  python -I tools/expr.py art/<name> apply eyes-closed art/<name>/flux/eyes-closed-1.png
      scales the edit back down, pastes it over full.png at the box and cuts the head out again with
      the same mask and crop as head.png, so the variant swaps in place.
"""
import json, os, sys
import numpy as np
from PIL import Image

folder, cmd = sys.argv[1], sys.argv[2]
raw = os.path.join(folder, "raw")
meta_p = os.path.join(raw, "head-crop.json")
full = Image.open(os.path.join(raw, "full.png")).convert("RGB")
crops = json.load(open(os.path.join(folder, "crops.json")))
hx, hy, hw, hh = crops["head"]

if cmd == "prepare":
    pad = int(max(hw, hh) * 0.18)
    side = max(hw, hh) + 2 * pad
    cx, cy = hx + hw // 2, hy + hh // 2
    x0, y0 = max(0, cx - side // 2), max(0, cy - side // 2)
    x1, y1 = min(full.width, x0 + side), min(full.height, y0 + side)
    crop = full.crop((x0, y0, x1, y1))
    up = 1024 / max(crop.size)
    out = crop.resize((round(crop.width * up), round(crop.height * up)), Image.LANCZOS)
    out.save(os.path.join(raw, "head-crop.png"))
    json.dump({"box": [x0, y0, x1, y1], "size": [out.width, out.height]}, open(meta_p, "w"))
    print("wrote head-crop.png", out.size, "box", [x0, y0, x1, y1])
elif cmd == "apply":
    tag, src = sys.argv[3], sys.argv[4]
    meta = json.load(open(meta_p)); x0, y0, x1, y1 = meta["box"]
    ed = Image.open(src).convert("RGB").resize((x1 - x0, y1 - y0), Image.LANCZOS)
    canvas = full.copy(); canvas.paste(ed, (x0, y0))
    mask = np.asarray(Image.open(os.path.join(raw, "head-mask.png")).convert("L")) > 127
    rgb = np.asarray(canvas).astype(np.uint8)
    alpha = np.asarray(Image.open(os.path.join(folder, "head.png")).convert("RGBA"))[:, :, 3]
    out = np.dstack([rgb[hy:hy + hh, hx:hx + hw], alpha])
    Image.fromarray(out, "RGBA").save(os.path.join(folder, f"head-{tag}.png"), optimize=True)
    print(f"wrote head-{tag}.png")
