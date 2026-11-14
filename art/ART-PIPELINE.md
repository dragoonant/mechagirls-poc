# Art pipeline: Gemini layers to code-rigged "Live2D look"

This is the run sheet for the art step. It has to run from a Claude Code session on one of
Anthony's own computers (Claude Desktop app, or `claude remote-control` in this folder), with
Chrome open, the Claude extension connected, and Google signed in. Cloud sessions cannot reach
Chrome. Say:

> Read art/ART-PIPELINE.md and generate Reveille.

## Style (every prompt starts with this)

Match `reference/style-reference-vanguard.webp` (copy it from the MacBook if missing):

> SD chibi mecha girl, roughly 2.5 heads tall, very large head and eyes, small body. Heavy,
> dense dark gunmetal mechanical armour with layered panels, cables, bolts and vents. Glowing
> accent lights. Clean thick near-black outline, flat cel shading with one hard shadow tone and a
> bevelled rim light on armour. Three-quarter view facing the viewer's left, feet together,
> neutral standing pose. Plain pure white background, no shadow on the ground, full body in
> frame with margin, nothing cropped.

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

Cut-out: remove the white with a flood fill from the corners plus a 1px feather, save PNG with
alpha, trim to content, and write the pivot in pixels into `art/<name>/rig.json`:

```json
{ "scale": 0.22, "parts": { "back": [210, 160], "hairBack": [240, 60], "body": [240, 420],
  "head": [240, 300], "arm": [300, 330] } }
```

`scale` maps the image's pixels to the 1280x720 stage so the girl is about 190 px tall, the
height of the placeholder.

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
