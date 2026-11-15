# Last Post

A spiritual successor to Unicorn Overlord's genre and mechanics with SD mecha girls: squads on a
formation grid, automatic battles directed like an action anime, a map liberated region by region.

Current state: the first region is playable end to end. A real-time overworld of the drowned
shipyards, three missions, a squad screen, HP that carries over, permadeath and recruiting. See
[HANDOFF.md](HANDOFF.md) for the world, the decisions made so far and what comes next.

```bash
npm install
npm run dev     # http://localhost:5173
npm run build   # dist/index.html (single file) and dist/artifact.html
```

## How to play

**Title.** Press **SORTIE**. Speed (1x / 2x / 0.5x) and Sound are at the top right on every screen;
Restart (replay the current fight) appears during a battle.

**Overworld.** Click anywhere on the map and Reveille's squad walks there in real time. **Space**
pauses. The Choir garrison at the next mission site patrols a short loop; touching it, or clicking
it while you stand next to it, starts that mission. Sites unlock in order; a liberated site raises a
beacon that repairs the squad by half of its missing HP every time you pass through it, and winning
a mission repairs the squad fully. The panel on the left shows the roster with HP, the current
objective and the controls.

**Squad screen.** Press **F** or the SQUAD button on the overworld. Click a Vigil in the roster, then
a slot on the 2x2 grid (FRONT is the column nearer the enemy, who attacks from the right). Clicking a
filled slot with nothing selected withdraws her to the reserve. Reveille must be deployed. Up to four
of the living Vigils fight; the rest wait in reserve.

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
