# Last Post

A spiritual successor to Unicorn Overlord's genre and mechanics with SD mecha girls: squads on a
formation grid, automatic battles directed like an action anime, a map liberated region by region.

Current state: the first region is playable end to end. A real-time overworld of the drowned
shipyards, three missions, a squad screen, HP that carries over, permadeath and recruiting. See
[HANDOFF.md](HANDOFF.md) for the world, the decisions made so far and what comes next.

Play it in the browser: https://dragoonant.github.io/mechagirls-poc/ (built and published by GitHub
Actions on every push to `main`).

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # dist/index.html (single file) and dist/artifact.html
```

## How to play

**Title.** Press **SORTIE**. A short prologue plays first (click or Space skips it; `?prologue=0` in the
url turns it off). Speed (1x / 2x / 0.5x) and Sound are at the top right on every screen;
Restart (replay the current fight) appears during a battle.

**Overworld.** A painted map of the whole region, bigger than the screen: drag or **WASD** to pan,
the mouse wheel zooms, the minimap at the bottom right jumps the camera, **C** snaps it back to the
selected squad. Click a squad (or press **1 2 3**) to select it, then click anywhere on land and it
walks there in real time, around the water. **Space** pauses. Click a Choir garrison, patrol or relay
and the squad goes there and engages on arrival; the Choir also chases squads that come close. Sites
unlock in order. Side objectives: hold a squad on a **signal relay** for five seconds to retune it
(each retuned relay repairs squads passing by; all three call one Warden away from the factory), and
clear the two **roaming patrols** that hunt the roads. A liberated site raises a beacon that repairs
squads passing through, and winning a mission repairs everyone fully. The panel on the left shows
the squads with HP, the current objective and the side objectives.

**Squad screen.** Press **F** or the SQUADS button on the overworld. Pick a squad tab (up to three
squads), click a Vigil in the roster, then a slot on that squad's 2x2 grid (FRONT is the column nearer
the enemy, who attacks from the right). Clicking a filled slot with nothing selected withdraws her to
the reserve. Reveille leads Squad 1. A second squad can take a relay or a patrol while she takes a
site; whoever touches the Choir fights with her own members only.

**Story.** Scenes play at the campaign's beats (click or Space to advance); the squads chat on the
radio while they walk, and shout in battle.

**Rules.** HP carries over between fights. A Vigil killed in battle is gone for good (SIGNAL LOST).
If Reveille falls the campaign ends and RESTART begins a new one. When a mission ends with the enemy
leader relieved (the Last Post sounds and her watch is ended), she joins the roster as a playable Vigil with her own stats and art. A battle that
runs out of rounds is a withdrawal: the squad keeps its losses and the site stays held.

**Missions** (region 1, the drowned shipyards):

1. *Hold the Slipway*: the Choir patrol (Chorister, Warden, Descant, led by the Cantor Antiphon).
   Relieving Antiphon recruits her.
2. *Drydock Ambush*: the lock is sealed. Taps (any Tender, or Reveille if none is left) spends her
   turns overriding it, five turns in all, shown as the bar at the top. A second wave, two flying
   Descants, drops in halfway. The lock opening floods the drydock and sweeps the ambush away; killing
   every enemy also wins.
3. *The Flooded Factory*: Litany, a Choir Cantor with a heavy guard, and two Wardens. Every third
   action her Hymn charms a squadmate (never Reveille), who fights for the Choir until an ally hits
   her or two of her own actions pass. Break Litany's guard and finish her; relieving her recruits her.

Shortcut for playtesting: open `http://localhost:5173/?mission=2` (or `3`) to start next to that site
with the earlier sites liberated and their aces already recruited.
