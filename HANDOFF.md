# Handoff: *Hold Until Relieved* (mecha-girl tactics game)

Written 2026-11-13, updated 2026-11-14. All decisions below were confirmed by Anthony.

## Where things stand

The first playable (step 1 below) is built and lives in this repo: a squad-vs-squad auto-battle
with placeholder shape art and the full camera/impact choreography. It was first written on
Anthony's MacBook outside git, then moved here. The style reference image
(`reference/style-reference-vanguard.webp`) is still only on the MacBook and should be copied into
`reference/` when convenient.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + single-file build in dist/, plus dist/artifact.html for publishing
```

Code map:

- `src/main.ts`: battle scene, squads, turn order, choreography, HUD, endings.
- `src/chibi.ts`: placeholder SD mecha girl drawn from shapes, split into the parts the generated
  art will use (back gear, back hair, body, head, weapon arm) so the rig carries over.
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
| Art source | Google Gemini, driven by Claude in Anthony's Chrome where he is signed in. He approved this. |
| Art style | SD/chibi mecha girls matching the reference image: big head, small body, heavy detailed dark gunmetal armour, glowing accents, clean black outline, white background. |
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

Suggested order, each step ending in something Anthony can open:

1. ~~Scaffold Vite + TypeScript + PixiJS; battle scene running with placeholder shapes and the full
   camera/impact choreography.~~ Done. Reveille, Palisade (Bulwark), Tattoo (Gunner) and Taps
   (Tender) against a Choir patrol led by Antiphon, with Chorister, Warden and Descant. The three
   squadmate names and the Choir names are placeholders.
2. Generate Reveille's layered parts in Gemini (hair front/back, head, face parts, torso, arms,
   legs, skirt, sword, wing gatlings), cut them out, rig her, drop her into the scene.
3. Generate and rig the other three squad members and the Choir enemies (shared halo motif).
4. Signature-move cut-ins, sound, polish.

## Working preferences (Anthony)

- Playable first: get something clickable in front of him early, then iterate.
- No big test suites or long verification loops. Typecheck plus one smoke test is enough unless a
  real bug shows up.
- Each stage should end in something visible, with a note on what to try.

## Still open

- Names and designs for the Bulwark, Gunner and Tender in the starting squad (Palisade, Tattoo and
  Taps are placeholders).
- The Choir conductor's name and design (Antiphon leads the first patrol but is not the conductor).
- Sound and music source. Current sound is synthesized beeps and noise.
- Balance: after the first run enemy health was raised and the gatling burst shortened so fights
  last longer.
- Art generation needs Chrome with the Claude extension, signed in to Google, so it has to run from
  a session on one of Anthony's own computers, not a cloud session.
