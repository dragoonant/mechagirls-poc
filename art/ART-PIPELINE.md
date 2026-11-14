# Art pipeline: Gemini layers to code-rigged "Live2D look"

This is the run sheet for the art step. It has to run from a Claude Code session on one of
the owner's own computers (Claude Desktop app, or `claude remote-control` in this folder), with
Chrome open, the Claude extension connected, and Google signed in. Cloud sessions cannot reach
Chrome. Say:

> Read art/ART-PIPELINE.md and generate Reveille.

## Style (every prompt starts with this)

Match `reference/style-reference-vanguard.webp` (copy it from the MacBook if missing):

> Character design of a mecha girl, full body. Proportions: roughly 2.5 heads tall, the head
> about two fifths of the total height, very large head and very large eyes, compact body. Heavy,
> dense dark gunmetal mechanical armour with layered panels, cables, bolts and vents. Glowing
> accent lights. Clean thick near-black outline, flat cel shading with one hard shadow tone and a
> bevelled rim light on armour. Three-quarter view facing the viewer's left, feet together,
> neutral standing pose. Plain pure white background, no shadow on the ground, full body in
> frame with margin, nothing cropped. Square image at the largest size.

Describe the figure in measurements like this. Do not use style labels (the owner's standing rule):
no "chibi", "SD", "super-deformed", "cute", "toy" or "cartoony" in any prompt.

Ask for a square or portrait image at the largest size Gemini offers. Always generate the full
character first, approve it, then generate the layers *from that approved image* ("same
character, same colours, same angle") so the parts match.

## Layers per character

The rig in `src/chibi.ts` draws five parts; the generated art replaces each with a PNG. Generate
these, each as its own image on white, same scale and angle as the approved full body:

| Layer | File | Contents | Pivot (for the rig) |
|---|---|---|---|
| back | `back.png` | back-mounted gear only: wing gatlings, thruster pack, shield on back, drone dock | shoulder blades |
| hair-back | `hair-back.png` | the hair that falls behind the head and body | top of head |
| body | `body.png` | torso, legs, boots, skirt, the non-weapon arm. No head. | hips |
| head | `head.png` | face, front hair, bangs, ears, head armour, eyes open, mouth closed | neck |
| arm | `arm.png` | weapon arm with the weapon, from shoulder | shoulder |

Extra small images for animation, same style, isolated on white:

- `eyes-closed.png` (the eye region only, for blinking)
- `mouth-open.png` (for the cut-in shout)
- `face-angry.png` (brows and eyes for the signature move)

Cut-out: `python -I tools/cutout.py art/<name>` (Pillow + numpy) flood-fills the white from the
corners with a 1 px feather, trims each layer and writes `crops.json`. Expression variants named
`head-*.png` are cropped with the head's box so they swap in place. Then write `rig.json`:

```json
{ "name": "reveille", "stageHeight": 190, "armRest": -0.8,
  "order": ["back", "hairBack", "body", "head", "arm"],
  "parts": { "head": { "file": "head.png", "scale": 0.1, "pivot": [381, 728], "pos": [0, -117] }, "...": {} },
  "expressions": { "eyesClosed": "head-eyes-closed.png", "mouthOpen": "head-mouth-open.png", "angry": "head-angry.png" } }
```

Each layer is generated at its own zoom, so every part has its own `scale` (layer pixels to stage
pixels), a `pivot` in trimmed-layer pixels and a `pos` on the stage (origin between the feet, art
facing the viewer's left; the loader mirrors it to face right). `armRest` pre-rotates the arm so
container rotation 0 points the weapon forward, which is what the choreography assumes. Preview
the fit against `raw/full.png` with `python -I tools/compose.py art/<name> out.png` and adjust.
`src/rig.ts` loads it; `makeChibi` in `src/main.ts` uses it whenever `art/<name>/rig.json` exists.

## The pipeline that works (2026-11-14, every character after Reveille)

1. **Concept in Gemini** (Claude in Chrome, one chat, Reveille's `raw/full.png` attached to the first
   message as the style reference, one prompt per character, exported with page script into
   `art/<name>/raw/full.png`). Gemini's quota is the scarce resource, so it only makes this one image.
   Body types are not humanoid (owner's call 2026-11-14): Palisade a squat tank bucket on treads,
   Tattoo a bird-legged walker, Taps a hover sled, Chorister a tall thin ball-jointed frame, Warden a
   barrel-bodied diving suit, Descant a jet form, Antiphon floating wings and shields.
2. **Removal edits in the local Flux Studio** (`tools/flux-gen.mjs edit`, FLUX.2 klein, ~6 s each):
   `no-arm` (weapon arm removed), `no-back` (back gear removed), `no-hair` (only the back hair
   removed), `no-head` (head and all hair removed), `body` (head, hair, weapon arm and back gear
   removed). Flux keeps the composition when it *removes* a part, so these line up with the concept
   pixel for pixel. Asking Flux (or Gemini) to draw a part *alone* does not work: it re-centres and
   re-sizes it.
3. **Cut by difference**: `python -I tools/subtract.py art/<name> [--no-mirror]` takes each layer
   from the original concept pixels where the removal edit differs (the body layer is the `body`
   edit itself), trims, writes `crops.json` and a complete `rig.json` with everything in place.
   Preview with `tools/compose.py`. `--no-mirror` for a concept that already faces right (Palisade).
4. **Expressions**: `python -I tools/expr.py art/<name> prepare` crops the head large; three Flux
   edits of that crop (eyes closed, shout, angry); `expr.py apply <tag> <png>` pastes each back and
   cuts it with the head's own mask, so the variants swap in place.
5. `python -I tools/shrink.py art/<name>`: halves the layer PNGs and palettises them, rewriting the
   rig to match (24 MB of layers for eight characters became 3 MB; the single-file build must stay
   under the 16 MB artifact limit). Re-cutting with `subtract.py` restores full size; shrink again.
6. Load the game: `src/rig.ts` picks `art/<name>/rig.json` up automatically.

Status 2026-11-14: all eight units have rigs this way (Reveille still from the original Gemini
layers). Expressions exist for Reveille, Palisade, Tattoo and Taps; the Choir is expressionless by
design. The Choir variants each have their own concept and folder (chorister, warden, descant,
antiphon); a boss can reuse one through `Def.art`.

Older tools kept for reference: `tools/cutout.py` + `tools/autorig.py` / `tools/fitlayer.py` (white
flood fill and template fitting for layers drawn separately; they were how Reveille was done).

## What worked for Reveille (2026-11-14)

- One Gemini chat (Pro, image generation) per character; full body first, then each layer as
  "Same character, same colours, same proportions, same three-quarter angle and same scale as the
  first full-body image: generate an image of ONLY ...". Back gear, back hair, body and head came
  out right first time. The body kept both arms; the weapon-arm layer draws over the extra one.
- Gemini would not draw a detached arm on request (it drew the whole character twice). What worked:
  ask for the headless body with the sword, then "Edit this last image: erase ... keep ONLY the right
  arm and the greatsword". Edits of an image keep its scale and position exactly, so the three
  expressions were made as edits of the head image and share its crop pixel for pixel.
- Gemini's download button is not needed: the images are `blob:` URLs, so a canvas copy and an
  anchor download from page script fetches each one. Raw 1024x1024 PNGs are kept in `raw/`.
- Whole character: about 12 prompts, 25 minutes.

## Characters, in order

Colours are the ones already in `src/main.ts` so the scene stays consistent.

1. **Reveille**, Vanguard, heroine. Pale lavender hair fading to deep crimson at the tips, long
   and loose, two short red horn-like antennae. Gunmetal `#2b2f38` armour, steel `#565d6b` trim,
   hot pink-red `#ff3b6b` lights. Weapon arm: oversized greatsword with a glowing edge. Back:
   two wing-mounted gatling guns. Small white mark on the chest plate: an unfinished insignia.
2. **Palisade**, Bulwark. Blue hair `#6f8fd6` to `#3c57a0`, short bob, one eye half covered.
   Armour `#2e3440`, trim `#687385`, cyan `#6fe3ff` lights. Weapon arm: tower shield taller than
   she is, with a glowing centre line. Back: a second folded shield plate.
3. **Tattoo**, Gunner. Orange hair `#f0a23c` to `#c45a1e` in a spiky high ponytail. Armour
   `#33302c`, trim `#6a6258`, amber `#ffc44d` lights. Weapon arm: long multi-barrel gatling with
   an ammo belt. Back: ammo drum and a folded bipod.
4. **Taps**, Tender. Mint hair `#9fe0c0` to `#4aa888`, long with a single braid. Armour `#2a3432`,
   trim `#5d7570`, green `#7dffb8` lights. Weapon arm: a short repair wand. Back: drone dock with
   two small round repair drones (also generate one drone alone as `drone.png`).
5. **The Choir** (shared design, four variants). White-silver hair `#f2f0ea` to `#d8cfae`, long
   and perfectly straight. Ivory armour `#e6e2d6` with old gold `#b89a4e` trim and warm gold
   `#ffe9a8` lights, a floating halo ring above the head, eyes glowing gold with no pupils,
   expressionless. Variants: Chorister (sword), Warden (tower shield), Descant (lance plus
   thruster wings, flying), Antiphon (staff with a ring head, taller halo).

## Dropping art into the scene

`src/chibi.ts` keeps the same five containers. The step after generation is a loader that reads
`art/<name>/rig.json`, builds sprites for each part with the listed pivots, and returns the same
`Chibi` shape so `src/main.ts` does not change. Add simple per-part motion there: breathing (body
scale y), hair-back swing lagging the body, blink by swapping the eyes, weapon-arm sway.
