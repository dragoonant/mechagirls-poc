# mechagirls-poc — DUSKFALL

A directed, side-view mecha-girl combat scene with a hand-built **Live2D-style puppet rig runtime**.
No image assets, no dependencies, no build step: open `index.html` in a browser (WebGL required).

## What's in it

- **Two original rigged units** — LYRA (Halberd Frame, thruster lance) and NOX (Siege Frame, rail cannon).
  SD (~3-head) proportions; each is ~45 art meshes on ~39 deformers with 12–14 physics pendulums.
- **A 25-second choreographed battle**: arrival, parried howitzer volley, three-hit rush combo,
  beam vs. hex barrier, ultimate cut-in (live close-up of the rig), dive finisher, victory.
- **Rig viewer** (`V` or the toolbar button): pose presets, parameter sliders (head turn, eyes, brows,
  mouth, limbs, wings), mesh/bone overlay, and drag-to-shake physics.

Controls: `Space` pause · `R` restart · `M` mesh overlay · `V` rig viewer · seek bar and 0.25×/0.5× speed.

## How the rig works

This is the same technique Live2D Cubism and Vanillaware-style 2D puppets use, implemented from scratch
(it does not read or write Cubism `.moc3` files):

1. **Art meshes** — each part is painted procedurally to its own texture (`src/girl.js`, helpers in
   `src/art.js`), then triangulated into a grid.
2. **Deformers** — every frame the vertices pass through: a local affine (eye open, mouth, brows),
   depth parallax for the head turn, a travelling cloth wave, then a rigid bone or smooth skinning
   along a bone chain (hair, cape, waist).
3. **Physics** — verlet pendulums drive hair, cloth and armour plates from their parent's motion.
4. **Parameters & poses** — a flat parameter set (`headX`, `eye`, `armF1`, `wing`, …) is tweened between
   named poses with idle layers (breathing, hover bob, blinking) on top (`src/char.js`).
5. **Rendering** — WebGL draws the deformed meshes; the result is composited into a 2D canvas with
   afterimages, water reflections, additive effects and the HUD (`src/scene.js`, `src/fx.js`, `src/bg.js`).

## Layout

| File | Role |
| --- | --- |
| `src/core.js` | math, easing, tweens, timeline |
| `src/rig.js` | mesh-deform rig runtime + WebGL renderer |
| `src/art.js` | procedural painting helpers |
| `src/girl.js` | skeleton + painted parts for both units |
| `src/char.js` | pose library, idle motion, afterimages |
| `src/bg.js`, `src/fx.js` | painted parallax stage, effects |
| `src/scene.js` | the directed battle, camera, HUD |
| `src/main.js` | app shell, playback, rig viewer |
| `tools/` | `build.js` (single-file bundle), Playwright screenshot helpers |

Append `?t=12.5` to freeze on a given second, `?mesh=1` for the overlay, `?viewer=lancer|siege` for the viewer.
