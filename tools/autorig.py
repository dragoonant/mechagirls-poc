"""First-pass rig.json for layers made by image EDIT of the approved full body.

Usage: python -I tools/autorig.py art/<name> [--stage 190]

Assumes body, head and arm were edited in place, so their raw pixels line up with raw/full.png
(Flux klein edit keeps the composition). back and hair-back are often re-centred and re-sized by
the model, so they get a size guess from the body and head boxes; tune them in the preview.
Reads crops.json written by tools/cutout.py. Writes rig.json only if none exists.
"""
import json, os, sys
import numpy as np
from PIL import Image


def skin_box(path):
    """Bounding box of skin-coloured pixels (face), or None."""
    a = np.asarray(Image.open(path).convert("RGB")).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    m = (r > 225) & (g > 190) & (g < 238) & (b > 170) & (b < 228) & (r - b > 18)
    ys, xs = np.where(m)
    if len(xs) < 200:
        return None
    return xs.min(), ys.min(), xs.max(), ys.max()

folder = sys.argv[1]
stage = float(sys.argv[sys.argv.index("--stage") + 1]) if "--stage" in sys.argv else 190.0
# layers the model kept in place (same size and position as the full body): --inplace hair-back,back
inplace = set(sys.argv[sys.argv.index("--inplace") + 1].split(",")) if "--inplace" in sys.argv else set()
crops = json.load(open(os.path.join(folder, "crops.json")))
name = os.path.basename(os.path.normpath(folder))
out = os.path.join(folder, "rig.json")
if os.path.exists(out):
    print("rig.json exists, not overwriting"); sys.exit(0)

bx, by, bw, bh = crops["body"]
hx, hy, hw, hh = crops["head"]
ax, ay, aw, ah = crops["arm"]
feet = by + bh                   # bottom of the body layer, in raw pixels
# The head is usually redrawn larger and re-centred: match it to the full body by the face box.
fs = skin_box(os.path.join(folder, "raw", "full.png"))
hs = skin_box(os.path.join(folder, "raw", "head.png"))
if fs and hs:
    head_rel = (fs[2] - fs[0]) / (hs[2] - hs[0])
    head_top_full = fs[1] - (hs[1] - hy) * head_rel            # head layer top mapped into the full image
    face_full = ((fs[0] + fs[2]) / 2, (fs[1] + fs[3]) / 2)
    face_head = ((hs[0] + hs[2]) / 2, (hs[1] + hs[3]) / 2)
else:
    head_rel, head_top_full = 1.0, hy
    face_full = face_head = None
top = head_top_full
S = stage / (feet - top)          # raw pixel -> stage pixel
cx = bx + bw / 2                  # character centre, raw x
print(f"head layer is {1 / head_rel:.2f}x the full-body head; char height {feet - top:.0f} px; S={S:.4f}")

def place(pivot_raw):
    """pivot in raw pixels -> stage pos (origin between the feet)."""
    return [round((pivot_raw[0] - cx) * S, 1), round((pivot_raw[1] - feet) * S, 1)]

parts = {}
# body: pivot at the hips (half way down the layer)
p = (bx + bw / 2, by + bh * 0.52)
parts["body"] = {"file": "body.png", "scale": round(S, 4), "pivot": [round(p[0] - bx), round(p[1] - by)], "pos": place(p)}
# head: pivot at the neck (bottom centre of the layer), placed by the face centre
if face_full:
    neck_head = (hx + hw / 2, hy + hh * 0.97)
    neck_full = (face_full[0] + (neck_head[0] - face_head[0]) * head_rel, face_full[1] + (neck_head[1] - face_head[1]) * head_rel)
    parts["head"] = {"file": "head.png", "scale": round(S * head_rel, 4), "pivot": [round(neck_head[0] - hx), round(neck_head[1] - hy)], "pos": place(neck_full)}
    head_w_full = hw * head_rel
    head_cx_full = face_full[0] + (hx + hw / 2 - face_head[0]) * head_rel
else:
    p = (hx + hw / 2, hy + hh * 0.97)
    parts["head"] = {"file": "head.png", "scale": round(S, 4), "pivot": [round(p[0] - hx), round(p[1] - hy)], "pos": place(p)}
    head_w_full, head_cx_full = hw, hx + hw / 2
# arm: pivot near the shoulder end. The weapon arm is on the viewer's left, so the shoulder is at the
# layer's top right; a shield held by the hand also pivots well there.
p = (ax + aw * 0.9, ay + ah * 0.08)
parts["arm"] = {"file": "arm.png", "scale": round(S, 4), "pivot": [round(p[0] - ax), round(p[1] - ay)], "pos": place(p)}
def inplace_part(key, file):
    x, y, w, h = crops[key]
    return {"file": file, "scale": round(S, 4), "pivot": [round(w / 2), round(h / 2)], "pos": place((x + w / 2, y + h / 2))}

# hair-back: scaled so it is a little wider than the head, top at the head top, centred on the head
if "hair-back" in inplace:
    parts["hairBack"] = inplace_part("hair-back", "hair-back.png")
elif "hair-back" in crops:
    _, _, w, h = crops["hair-back"]
    s = (head_w_full * 1.0) / w * S
    parts["hairBack"] = {"file": "hair-back.png", "scale": round(s, 4), "pivot": [round(w / 2), 0], "pos": place((head_cx_full, top))}
# back: guessed at half the body width, behind the far shoulder (viewer's right in the art)
if "back" in inplace:
    parts["back"] = inplace_part("back", "back.png")
elif "back" in crops:
    _, _, w, h = crops["back"]
    s = (bw * 0.55) / w * S
    parts["back"] = {"file": "back.png", "scale": round(s, 4), "pivot": [round(w / 2), round(h / 2)], "pos": place((bx + bw * 0.62, by + bh * 0.3))}

order = [k for k in ["back", "hairBack", "body", "head", "arm"] if k in parts]
expr = {k: f for k, f in [("eyesClosed", "head-eyes-closed.png"), ("mouthOpen", "head-mouth-open.png"), ("angry", "head-angry.png")]
        if os.path.exists(os.path.join(folder, f))}
rig = {"name": name, "stageHeight": stage, "armRest": 0, "order": order, "parts": parts, "expressions": expr}
json.dump(rig, open(out, "w"), indent=2)
print(json.dumps(rig, indent=1))
