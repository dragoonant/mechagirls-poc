"""Fit cut-out layers back onto raw/full.png by template matching, and write rig.json.

Usage: python -I tools/fitlayer.py art/<name> [--stage 190] [--only head,arm] [--scales 0.3,1.3]

For each layer (body, head, arm, hair-back, back) the trimmed RGBA PNG is searched for in the full
body at a range of scales (masked normalized cross-correlation, OpenCV). The best scale and
position give the layer's stage scale, pivot and pos, so layers the model re-sized or re-centred
still land where they belong. Pivots: body hips, head neck, arm shoulder (top right of the layer),
hair-back top centre, back centre. Prints the match score per layer; below about 0.35 means it
probably did not find the part (check the preview).
A layer that is an exact crop reports 'in place'; others report the edge correlation of the best fit.
"""
import json, os, sys
import cv2
import numpy as np

folder = sys.argv[1]
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
stage = float(arg("--stage", 190))
only = arg("--only", "").split(",") if "--only" in sys.argv else None
lo, hi = (float(v) for v in arg("--scales", "0.3,1.3").split(","))
crops = json.load(open(os.path.join(folder, "crops.json")))
name = os.path.basename(os.path.normpath(folder))

full = cv2.imread(os.path.join(folder, "raw", "full.png"), cv2.IMREAD_COLOR)
D = 2  # search at half resolution
full_s = cv2.resize(full, (full.shape[1] // D, full.shape[0] // D), interpolation=cv2.INTER_AREA)
Hf, Wf = full_s.shape[:2]
def edges(bgr): return cv2.GaussianBlur(cv2.Canny(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), 50, 140), (0, 0), 1.5).astype(np.float32)
full_e = edges(full_s)

def rms_at(rgb, a, x, y):
    """RMS colour difference of the layer laid at (x, y) in the full body at scale 1, over its opaque pixels."""
    h, w = a.shape
    if x < 0 or y < 0 or x + w > full.shape[1] or y + h > full.shape[0]: return 999
    m = a > 160
    if m.sum() < 50: return 999
    d = full[y:y + h, x:x + w].astype(np.float32) - rgb.astype(np.float32)
    return float(np.sqrt((d[m] ** 2).mean()))

def fit(key, layer_png):
    rgba = cv2.imread(layer_png, cv2.IMREAD_UNCHANGED)
    rgb, a = rgba[:, :, :3], rgba[:, :, 3]
    # 1. most layers are literal crops of the full body: test the layer at its own crop offset first
    cx, cy = crops[key][0], crops[key][1]
    r = rms_at(rgb, a, cx, cy)
    if r < 38:
        return ("in place", 1.0, (cx, cy))
    # 2. otherwise the model re-sized and re-centred it: edge correlation over scales (half resolution)
    white = rgb.copy(); white[a < 128] = 255
    best = (-1, None, None)
    for sc in np.arange(lo, hi + 1e-9, 0.02):
        w, h = int(round(rgb.shape[1] * sc / D)), int(round(rgb.shape[0] * sc / D))
        if w < 6 or h < 6 or w > Wf or h > Hf: continue
        t = edges(cv2.resize(white, (w, h), interpolation=cv2.INTER_AREA))
        m = cv2.dilate((cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA) > 100).astype(np.float32), np.ones((5, 5), np.float32))
        if t.sum() < 1: continue
        res = cv2.matchTemplate(full_e, t, cv2.TM_CCORR_NORMED, mask=m)
        res[~np.isfinite(res)] = 0
        _, mx, _, loc = cv2.minMaxLoc(res)
        score = mx + 0.03 * sc  # slight preference for the larger explanation on ties
        if score > best[0]: best = (score, sc, (loc[0] * D, loc[1] * D))
    return (f"ncc {best[0]:.2f}", best[1], best[2])  # scale (layer px -> full px), top-left in full

layers = {"body": "body.png", "head": "head.png", "arm": "arm.png", "hair-back": "hair-back.png", "back": "back.png"}
fits = {}
for key, f in layers.items():
    if key not in crops or (only and key not in only): continue
    how, s, (x, y) = fit(key, os.path.join(folder, f))
    fits[key] = (how, s, x, y)
    print(f"{key:10s} {how:10s} scale {s:.2f}  at ({x}, {y})")

# character frame: feet = bottom of the fitted body, centre = body centre
score, bs, bxf, byf = fits["body"] if "body" in fits else (0, 1, crops["body"][0], crops["body"][1])
bw, bh = crops["body"][2], crops["body"][3]
feet = byf + bh * bs
cx = bxf + bw * bs / 2
hs = fits["head"] if "head" in fits else None
top = hs[3] if hs else byf
S = stage / (feet - top)
place = lambda fx, fy: [round((fx - cx) * S, 1), round((fy - feet) * S, 1)]

out = os.path.join(folder, "rig.json")
rig = json.load(open(out)) if os.path.exists(out) else {"name": name, "stageHeight": stage, "armRest": 0, "order": [], "parts": {}, "expressions": {}}
rig["stageHeight"] = stage
keymap = {"body": "body", "head": "head", "arm": "arm", "hair-back": "hairBack", "back": "back"}
pivots = {  # fraction of the trimmed layer, (x, y)
    "body": (0.5, 0.52), "head": (0.5, 0.97), "arm": (0.9, 0.08), "hair-back": (0.5, 0.0), "back": (0.5, 0.5)}
for key, (score, s, x, y) in fits.items():
    _, _, w, h = crops[key]
    px, py = w * pivots[key][0], h * pivots[key][1]
    rig["parts"][keymap[key]] = {"file": layers[key], "scale": round(s * S, 4), "pivot": [round(px), round(py)],
                                 "pos": place(x + px * s, y + py * s)}
rig["order"] = [k for k in ["back", "hairBack", "body", "head", "arm"] if k in rig["parts"]]
rig["expressions"] = {k: f for k, f in [("eyesClosed", "head-eyes-closed.png"), ("mouthOpen", "head-mouth-open.png"), ("angry", "head-angry.png")]
                      if os.path.exists(os.path.join(folder, f))}
json.dump(rig, open(out, "w"), indent=2)
print(f"char height {feet - top:.0f} px, S={S:.4f}; wrote {out}")
