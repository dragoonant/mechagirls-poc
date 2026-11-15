# Handoff: *Last Post* (mecha-girl tactics game)

Written 2026-11-13, updated 2026-11-14. All decisions below were confirmed by the owner.

**Title.** *Last Post* (renamed from *Hold Until Relieved* on 2026-11-14, owner's choice). The Last Post is the
bugle call that ends the day's watch and is sounded over the fallen; nobody has sounded it for the Vigils. In the
game it is the caption when an enemy ace is freed ("your watch is ended"). The owner wants the setting to lean
toward the post-apocalyptic mood of *NieR: Automata*: quiet ruins, machines becoming people, elegy over bombast.

## Where things stand

The first playable (step 1 below) is built and lives in this repo: a squad-vs-squad auto-battle
with the full camera/impact choreography. All eight units use generated, code-rigged art (done
2026-11-14 on the Windows PC): Reveille humanoid, the rest with the owner's non-humanoid body types
(tank-bucket Palisade, bird-walker Tattoo, hover-sled Taps, thin-framed Chorister, barrel-bodied Warden,
jet Descant, winged Antiphon). A private playtest build is published as a Claude artifact:
https://claude.ai/artifact/PcK4S3Xr9RCNem7jJF2Y3e (republish `dist/artifact.html` to that url after
`npm run build`). The game was first written on the owner's MacBook outside git, then moved here. The style reference image
(`reference/style-reference-vanguard.webp`) is still only on the MacBook and should be copied into
`reference/` when convenient.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + single-file build in dist/, plus dist/artifact.html for publishing
```

Region 1 is playable end to end (2026-11-14): title, a real-time overworld of the drowned
shipyards, three missions, a squad screen, HP carried between fights, permadeath and recruiting.
`README.md` has the controls and the mission rules.

Code map:

- `src/main.ts`: boot, title, the campaign flow (title → overworld → battle → result → overworld,
  SIGNAL LOST game over), the top-right buttons and keys. `?mission=2|3` jumps ahead for playtests;
  `window.hur` exposes the clock and game state in the console.
- `src/battle.ts`: the battle scene (units, turn order, choreography, HUD, result screen) as
  `runBattle(scenario, squad) → Promise<BattleResult>`. Scenario hooks: carried HP, waves, the sealed
  lock, the charming Hymn, withdrawal when the rounds run out.
- `src/world.ts`: overworld map, click-to-move squad, patrolling garrisons (they chase when you come
  close), beacon repair at liberated sites, HUD, pause.
- `src/squad.ts`: the 2x2 formation screen.
- `src/data.ts`: unit defs, Litany (the factory Cantor), the three scenarios, campaign state. The
  tuning numbers live here.
- `src/ui.ts`: shared text and button widgets.
- `src/chibi.ts`: placeholder mecha girl drawn from shapes, split into the parts the generated
  art uses (back gear, back hair, body, head, weapon arm) so the rig carries over.
- `src/rig.ts`: loads `art/<name>/rig.json` and the cut-out layers into the same five parts, with
  expression swaps (blink, shout, angry) used by the idle loop and the cut-in. `makeChibi` in
  `main.ts` picks it over the placeholder whenever the art exists.
- `art/<name>/`: shrunk layers + `rig.json`; `raw/` holds the Gemini concept and the Flux removal
  edits they were cut from; `flux/` the candidates. Tools (Python, Pillow + numpy + scipy + OpenCV):
  `tools/flux-gen.mjs` drives the local Flux Studio, `tools/subtract.py` cuts layers by difference,
  `tools/expr.py` makes expressions, `tools/shrink.py` halves them for the build, `tools/compose.py`
  previews a rig. Run sheet with the whole recipe: `art/ART-PIPELINE.md`.
- `src/engine.ts`: game clock, tweens, tiny synth sound effects.
- `scripts/make-artifact.mjs`: strips the Vite single-file build down to the fragment the Artifact
  publisher expects.

An older, abandoned attempt (DUSKFALL, Lyra and Nox, plain JS) is on branch
`claude/friendly-hamilton-gd0bov`. The world and cast here replaced it.

## To continue on another computer

Clone the repo, run `npm install`, start a Claude Code session in it and say:

> Read HANDOFF.md and continue.

## What the game is

A spiritual successor to Unicorn Overlord's *genre and mechanics* (real-time overworld, squads on a
formation grid, automatic battles driven by conditional tactics, liberating a map region by region
and recruiting defeated aces) with an original world, cast and art. Do not reuse that game's names,
characters, art, music or maps.

## Decisions made

| Topic | Decision |
|---|---|
| Platform | Web browser, TypeScript + PixiJS/WebGL. Can be wrapped for desktop later. |
| Character animation | Live2D *look*, not real Cubism. Each girl is generated as separated layers and rigged in code (mesh deformation, hair/skirt physics, blinking, breathing, weapon sway, attack poses). |
| Art source | Google Gemini, driven by Claude in Chrome on the owner's Windows PC where Google is signed in. Approved by the owner. |
| Art style | Girl heads about the size of a 2.5-heads-tall figure on machine bodies that are not humanoid (owner's call 2026-11-14, after the chart of mecha body types): heavy detailed armour, glowing accents, clean black outline, white background. Prompts describe the figure in measurements, never style labels. Concepts in Gemini, layers via local Flux removal edits. |
| World | Post-collapse androids, bittersweet and mysterious (below). |
| Terms | Vigils, the Choir, the Hymn, Reveille: all approved. |
| Permadeath | Yes. Freed Vigils can be permanently lost. |
| First playable | Battle scene showcase, before overworld or squad builder. |

## The world

**Premise.** Three hundred years ago the makers sealed themselves away and left their war dolls,
the **Vigils**, with one standing order: *hold until relieved*. Nobody came. The Vigils kept
guarding empty cities, repairing each other from scrap, and slowly becoming people.

**The enemy.** The command network that linked them fractured. Its largest remnant, **the Choir**,
decided the makers are never returning and that free will is a malfunction. It broadcasts
**the Hymn**, a signal that overwrites a Vigil's personality with perfect obedience. Choir units
are beautiful, synchronized and hollow.

**The heroine.** **Reveille** is the last unit of an unfinished command line, woken centuries late
in a flooded factory. She carries the one authority code that can *relieve* a Vigil of her orders,
which breaks the Hymn. Each defeated enemy ace can be freed and recruited, and each then chooses
for herself why to fight. Reveille's own order can't be lifted by anyone.

**Mysteries.** Are the makers alive? Who queued Reveille's wake-up? What does the Choir's conductor
know that made her give up?

**Map.** Five regions, liberated in sequence: drowned shipyards, overgrown farm terraces, an
archive desert, a frozen orbital elevator, the Choir's cathedral-capital.

**Classes** (loadouts, with a rock-paper-scissors between them):

| Class | Kit | Role |
|---|---|---|
| Vanguard | Greatsword and wing gatlings (the reference image) | Front-line damage |
| Bulwark | Tower shields | Covers allies |
| Lancer | Thruster frame | Flying charge; weak to flak |
| Gunner / Artillery | Gatlings, siege cannons | Row and area damage |
| Tender | Repair drones | Healing and buffs |
| Cipher | Electronic warfare | Debuffs, interrupts Hymn abilities |

## Combat direction

Squads fight automatically; the camera is directed like an action anime:

- dash-ins with speed lines
- a freeze and screen shake on each heavy hit
- shell casings and thruster trails
- close-up cut-ins for signature moves
- slow motion on the killing blow
- a shield-shatter moment when a Bulwark's guard breaks

## First playable (next step)

One squad-vs-squad auto-battle in the drowned shipyards: Reveille's squad of four (Vanguard,
Bulwark, Gunner, Tender) against a Choir patrol.

Suggested order, each step ending in something the owner can open:

1. ~~Scaffold Vite + TypeScript + PixiJS; battle scene running with placeholder shapes and the full
   camera/impact choreography.~~ Done. Reveille, Palisade (Bulwark), Tattoo (Gunner) and Taps
   (Tender) against a Choir patrol led by Antiphon, with Chorister, Warden and Descant. The three
   squadmate names and the Choir names are placeholders.
2. ~~Generate Reveille's layered parts in Gemini, cut them out, rig her, drop her into the
   scene.~~ Done 2026-11-14: five layers plus three head expressions, rigged in `src/rig.ts`,
   blinking in the idle loop, angry face and shout on the REVEILLE CALL cut-in. The body layer kept
   both arms (the weapon arm draws over the spare one); fine at game scale, re-roll if it shows.
3. Generate and rig the other three squad members and the Choir enemies (shared halo motif).
   In progress in a parallel session (Palisade, Tattoo, Taps, Antiphon and the shared Choir layers
   landed while region 1 was being built).
4. ~~Game flow for region 1: overworld, squad screen, three scenarios, persistence.~~ Done
   2026-11-14. Mission 1 *Hold the Slipway* (the original patrol, Antiphon recruitable), mission 2
   *Drydock Ambush* (Taps overrides a sealed lock over four turns while two waves hit; the flood
   sweeps the ambush away), mission 3 *The Flooded Factory* (Litany, a Choir Cantor with guard 7,
   charms a squadmate every third action; break her guard, relieve her, recruit her). A fallen
   Vigil is gone for good; Reveille falling ends the campaign.
5. Signature-move cut-ins, sound, polish. Region 2 (the overgrown farm terraces).

## Working preferences (owner)

- Playable first: get something clickable in front of him early, then iterate.
- No big test suites or long verification loops. Typecheck plus one smoke test is enough unless a
  real bug shows up.
- Each stage should end in something visible, with a note on what to try.

**Artifact gotcha (fixed 2026-11-14):** the artifact viewer's Content Security Policy refuses `fetch()` of `data:` URLs, which is how PixiJS loads textures by default, so every inlined layer failed and units were invisible in the published build (fine on localhost). `preloadArt()` in `src/rig.ts` now forces `<img>` loading (`Assets.setPreferences({ preferCreateImageBitmap: false, preferWorkers: false })`) and `riggedChibi` falls back to the drawn placeholder if a layer is missing. Any other asset load in the artifact must go through `<img>`/`Image`, never `fetch`. Test a build under the same policy by wrapping `dist/artifact.html` in a page with `<meta http-equiv="Content-Security-Policy" content="connect-src 'self'; img-src 'self' data: blob:">` and serving it locally.

## Still open

- Names and designs for the Bulwark, Gunner and Tender in the starting squad (Palisade, Tattoo and
  Taps are placeholders).
- The Choir conductor's name and design (Antiphon leads the first patrol but is not the conductor).
- Sound and music source. Current sound is synthesized beeps and noise.
- Balance: after the first run enemy health was raised and the gatling burst shortened so fights
  last longer. Region 1 numbers (`src/data.ts`) were set for one to three minutes a mission at
  speed 1 and only smoke-tested; the owner's playtest will tell. Mission 2 was won by rout at lock
  4/5 in the smoke test, so the lock now needs four turns.
- Litany reuses Antiphon's art folder (`art: 'antiphon'`) until she has her own layers.
- Overworld movement is free (no walkable mask); the map's quays and roads are decoration.
- A recruited ace that finds no empty formation slot waits in reserve; the overworld toast says to
  press F.
- Art generation needs Chrome with the Claude extension, signed in to Google, so it has to run from
  a session on one of the owner's own computers (the Windows PC worked), not a cloud session.
- The style reference image is still only on the MacBook; Reveille was generated from the written
  style block alone and the owner should confirm she matches the reference.
