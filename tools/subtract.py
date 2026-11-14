"""Cut layers out of raw/full.png by difference against in-place removal edits.

Usage: python -I tools/subtract.py art/<name> [--variant <tag>=<file.png>[,...]]

Expects in art/<name>/raw/:
  full.png      the approved full body
  body.png      Flux edit: head, hair, weapon arm (and back gear) erased  -> used as the body layer
  no-arm.png    Flux edit: the weapon arm removed, rest unchanged        -> arm  = full where it differs
  no-head.png   Flux edit: head and all hair removed                     -> head = diff minus the back hair
  no-hair.png   Flux edit: only the back hair removed (head kept)        -> hair-back = no-head where it differs from body
  no-back.png   optional: back gear removed                              -> back = full where it differs
  --variant shield=full-shield.png : a full body with a different weapon -> arm-shield = that image where it
                                     differs from no-arm.png (the Choir variants)

Flux klein keeps the composition when it removes a part, so these differences are pixel-exact
cut-outs of the original drawing. Writes the layer PNGs (trimmed, 2 px pad), crops.json, and
rig.json with every layer in place (pivots as in fitlayer.py).
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage

folder = sys.argv[1]
raw = os.path.join(folder, "raw")
stage = 190.0
variants = {}
if "--variant" in sys.argv:
    for kv in sys.argv[sys.argv.index("--variant") + 1].split(","):
        k, v = kv.split("="); variants[k] = v

def load(name):
    p = os.path.join(raw, name)
    return np.asarray(Image.open(p).convert("RGB")).astype(np.int16) if os.path.exists(p) else None

def diff_mask(a, b, thr=42, min_px=300):
    """Where two edits differ: per-pixel max channel difference, cleaned up."""
    diff = np.abs(a - b).max(axis=2)
    # a strong change, or light content (silver hair, ivory armour) that turned into plain background
    d = (diff > thr) | ((diff > 12) & (b.min(axis=2) >= 250) & (a.min(axis=2) < 250))
    d = ndimage.binary_opening(d, iterations=1)
    d = ndimage.binary_closing(d, iterations=3)
    d = ndimage.binary_fill_holes(d)
    lab, n = ndimage.label(d)
    if n:
        sizes = ndimage.sum(d, lab, range(1, n + 1))
        keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= min_px])
        d = keep
    return d

def nonwhite(a, tol=4):
    """Content pixels. The threshold is tight because white-silver hair and ivory armour sit close to
    the pure white background; Gemini and Flux backgrounds are 254-255."""
    return a.min(axis=2) < 255 - tol

def save_layer(name, rgb, mask, pad=2):
    """Write rgb masked by mask (soft 1 px edge), trimmed; return crop box."""
    m = mask.astype(np.float32)
    soft = ndimage.gaussian_filter(m, 0.7)
    alpha = np.clip(soft * 255, 0, 255)
    alpha[~ndimage.binary_dilation(mask, iterations=1)] = 0
    ys, xs = np.where(alpha > 0)
    if not len(xs):
        print(f"  {name}: empty mask, skipped"); return None
    h, w = mask.shape
    x0, x1 = max(xs.min() - pad, 0), min(xs.max() + pad + 1, w)
    y0, y1 = max(ys.min() - pad, 0), min(ys.max() + pad + 1, h)
    out = np.dstack([np.clip(rgb, 0, 255).astype(np.uint8), alpha.astype(np.uint8)])[y0:y1, x0:x1]
    Image.fromarray(out, "RGBA").save(os.path.join(folder, name + ".png"), optimize=True)
    box = (int(x0), int(y0), int(x1 - x0), int(y1 - y0))
    print(f"  {name:12s} crop x={box[0]:4d} y={box[1]:4d} w={box[2]:4d} h={box[3]:4d}  ({int(mask.sum())} px)")
    return box

full, body, no_arm, no_head, no_hair, no_back = (load(n) for n in ["full.png", "body.png", "no-arm.png", "no-head.png", "no-hair.png", "no-back.png"])
crops = {}
m_arm = diff_mask(full, no_arm) & nonwhite(full)
m_back = (diff_mask(full, no_back) & nonwhite(full) & ~m_arm) if no_back is not None else None
m_headhair = diff_mask(full, no_head) & nonwhite(full)
m_hairvis = diff_mask(full, no_hair) & nonwhite(full)
# head = everything the no-head edit removed, except the back hair BELOW the chin (hair beside the face
# above the chin moves with the head). The chin is the bottom of the face's skin region.
def skin_bottom(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = (r > 225) & (g > 190) & (g < 238) & (b > 170) & (b < 228) & (r - b > 18) & m_headhair
    lab, n = ndimage.label(m)
    if not n: return None
    sizes = ndimage.sum(m, lab, range(1, n + 1)); face = lab == (int(np.argmax(sizes)) + 1)
    ys = np.where(face)[0]; return int(ys.max())
chin = skin_bottom(full)
below = np.zeros_like(m_headhair)
if chin is not None: below[chin + 6:, :] = True
else: below[:] = True
m_head = m_headhair & ~m_arm & ~(m_hairvis & below)
m_head = ndimage.binary_opening(m_head, iterations=2)
print(f"  chin row {chin}")
# back hair: what the no-hair edit removed (the hair visible around the head and body), minus arm and back gear
m_hairfull = (m_hairvis | (m_headhair & below)) & ~ndimage.binary_dilation(m_arm, iterations=2) & ~ndimage.binary_dilation(m_head, iterations=1)
# back hair is behind the body by definition, so anything the body layer covers is not hair (this also
# discards an edit that recoloured the armour instead of only removing hair)
m_hairfull &= ~ndimage.binary_erosion(nonwhite(body), iterations=2)
if m_back is not None: m_hairfull &= ~ndimage.binary_dilation(m_back, iterations=2)
# keep the biggest connected pieces of each mask (drops stray edit noise)
def biggest(m, n_keep=3):
    lab, n = ndimage.label(m)
    if n <= n_keep: return m
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    top = np.argsort(sizes)[::-1][:n_keep] + 1
    return np.isin(lab, top)

def drop_specks(m, min_px=300):
    lab, n = ndimage.label(m)
    if not n: return m
    sizes = ndimage.sum(m, lab, range(1, n + 1))
    return np.isin(lab, [i + 1 for i, sz in enumerate(sizes) if sz >= min_px])
crops["body"] = save_layer("body", body, drop_specks(nonwhite(body) & ~ndimage.binary_dilation(m_head, iterations=2)))
m_head = biggest(m_head, 2)
crops["head"] = save_layer("head", full, m_head)
Image.fromarray((m_head * 255).astype(np.uint8)).save(os.path.join(raw, "head-mask.png"))  # for tools/expr.py
crops["arm"] = save_layer("arm", full, biggest(m_arm, 2))
crops["hair-back"] = save_layer("hair-back", full, biggest(m_hairfull, 3))
if m_back is not None and m_back.sum() > 2500: crops["back"] = save_layer("back", full, biggest(m_back, 3))
elif m_back is not None: print("  back: too small, the body layer keeps the back gear")
for tag, file in variants.items():
    v = load(file)
    if v is None: print(f"  variant {tag}: {file} missing"); continue
    mv = diff_mask(v, no_arm) & nonwhite(v)
    crops["arm-" + tag] = save_layer("arm-" + tag, v, biggest(mv, 2))
crops = {k: v for k, v in crops.items() if v}
json.dump(crops, open(os.path.join(folder, "crops.json"), "w"), indent=1)

# rig: everything is in place at scale 1 in raw pixels
bx, by, bw, bh = crops["body"]; hx, hy, hw, hh = crops["head"]
feet = by + bh; top = min(hy, crops["hair-back"][1] if "hair-back" in crops else hy)
S = stage / (feet - top); cx = bx + bw / 2
place = lambda fx, fy: [round((fx - cx) * S, 1), round((fy - feet) * S, 1)]
pivots = {"body": (0.5, 0.52), "head": (0.5, 0.97), "arm": (0.9, 0.08), "hair-back": (0.5, 0.0), "back": (0.5, 0.5)}
keymap = {"body": "body", "head": "head", "arm": "arm", "hair-back": "hairBack", "back": "back"}
rig = {"name": os.path.basename(os.path.normpath(folder)), "stageHeight": stage, "armRest": 0, "order": [], "parts": {}, "expressions": {}}
if "--no-mirror" in sys.argv: rig["mirrored"] = False  # art already faces right
for key, box in crops.items():
    if key.startswith("arm-"): continue
    x, y, w, h = box
    fx, fy = pivots[key]
    rig["parts"][keymap[key]] = {"file": key + ".png", "scale": round(S, 4), "pivot": [round(w * fx), round(h * fy)], "pos": place(x + w * fx, y + h * fy)}
rig["order"] = [k for k in ["back", "hairBack", "body", "head", "arm"] if k in rig["parts"]]
rig["expressions"] = {k: f for k, f in [("eyesClosed", "head-eyes-closed.png"), ("mouthOpen", "head-mouth-open.png"), ("angry", "head-angry.png")]
                      if os.path.exists(os.path.join(folder, f))}
json.dump(rig, open(os.path.join(folder, "rig.json"), "w"), indent=2)
print(f"char height {feet - top} px, S={S:.4f}; wrote rig.json")
