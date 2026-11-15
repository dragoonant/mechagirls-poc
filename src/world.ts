// Real-time overworld: region 1, the drowned shipyards, on a painted map (art/bg/world.jpg, Flux)
// 1.7x the painting's size, seen through a scrolling, zooming camera. Up to three squads walk the
// map as their own units; click a squad to select it, click the ground to send it (A* over the
// walk grid, so nobody wades out to sea), click a garrison, patrol or relay to send it there and
// engage on arrival. Choir garrisons patrol their sites and roaming patrols walk the roads; both
// chase a squad that comes close. Liberated sites and retuned relays repair squads passing through.
import { Container, Graphics, Rectangle, Sprite, Text } from 'pixi.js';
import { E, clock, tween, sfx, ambient } from './engine';
import { W, H, ALLY, CHOIR, INK, PAPER, REPAIR, LOST, mkText, mkLabel, mkButton } from './ui';
import { SCENARIOS, PATROLS, RELAY_NAMES, REGION_DONE, MAX_SQUADS, nextScenario, squadFor, squadSize, type GameState, type Scenario, type Def } from './data';
import { sceneryTexture } from './scenery';
import { BANTER, type Line } from './story';
import { drawChibi, type Chibi } from './chibi';
import { riggedChibi } from './rig';
import gridJson from './walkgrid.json';

export const worldRoot = new Container();
const view = new Container(), mapL = new Container(), markL = new Container(), fxL = new Container(), hudL = new Container();
export interface WorldHooks { onBattle(sc: Scenario, squad: number): void; onSquad(): void; onStory(key: string): void }
export interface WorldEvent {
  liberated?: Scenario; recruited?: string; cleared?: Scenario;
  /** The squad that fought and lost. */
  retreat?: number;
  /** Start next to this site (the ?mission= shortcut). */
  near?: number;
  /** Skip the caption and toast; main.ts plays a scene first and then calls announce(). */
  quiet?: boolean;
}

// ---------------------------------------------------------------- the map (positions in painting pixels, times K)
const K = 1.7, IMG_W = 1904, IMG_H = 1088;
export const WW = IMG_W * K, WH = IMG_H * K;
const P = (x: number, y: number) => ({ x: x * K, y: y * K });
const START = P(260, 900);
const SITE_POS = [P(430, 600), P(1010, 470), P(1250, 490)];
const RELAY_POS = [P(900, 95), P(112, 72), P(1690, 120)];
const PATROL_WP = [
  [P(560, 560), P(700, 470), P(1180, 480), P(1400, 560), P(1180, 480), P(700, 470)],
  [P(470, 130), P(960, 130), P(960, 480), P(620, 480)],
];
const SQUAD_SPEED = 150, PATROL_SPEED = 46, GARRISON_SPEED = 30, CHASE_SPEED = 95, CHASE_RANGE = 230, CONTACT = 46, HEAL_RANGE = 60, RELAY_RANGE = 54, RELAY_TIME = 5;
const ZOOM_MIN = 0.45, ZOOM_MAX = 1.4;

// walk grid (tools/walkmask.py): one bit per cell, 1 = walkable
const CELL = gridJson.cell * K, COLS = gridJson.cols, ROWS = gridJson.rows;
const bits = Uint8Array.from(atob(gridJson.bits), (c) => c.charCodeAt(0));
const walkable = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < COLS && cy < ROWS && !!(bits[(cy * COLS + cx) >> 3] & (0x80 >> ((cy * COLS + cx) & 7)));
const cellOf = (p: { x: number; y: number }) => ({ cx: Math.floor(p.x / CELL), cy: Math.floor(p.y / CELL) });
const centre = (cx: number, cy: number) => ({ x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL });
const walkableAt = (p: { x: number; y: number }) => { const { cx, cy } = cellOf(p); return walkable(cx, cy); };
/** Nearest walkable cell within a few cells of p, or null. */
function nearestWalkable(p: { x: number; y: number }, r = 4) {
  const { cx, cy } = cellOf(p); let best: { cx: number; cy: number } | null = null, bd = 1e9;
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
    if (!walkable(x, y)) continue; const d = (x - cx) ** 2 + (y - cy) ** 2; if (d < bd) { bd = d; best = { cx: x, cy: y }; }
  }
  return best;
}
function lineClear(a: { x: number; y: number }, b: { x: number; y: number }) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.ceil(d / (CELL * 0.4));
  for (let i = 1; i < n; i++) { const t = i / n; if (!walkableAt({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })) return false; }
  return true;
}
/** A* over the grid, 8 directions, then pulled straight wherever the line of sight is clear. */
function findPath(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number }[] | null {
  const s = nearestWalkable(from, 6), g = nearestWalkable(to, 4);
  if (!s || !g) return null;
  if (lineClear(from, to) && walkableAt(to)) return [to];
  const idx = (cx: number, cy: number) => cy * COLS + cx, N = COLS * ROWS;
  const gs = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap: { i: number; f: number }[] = [];
  const push = (i: number, f: number) => { heap.push({ i, f }); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p].f <= heap[k].f) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop()!; if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l].f < heap[m].f) m = l; if (r < heap.length && heap[r].f < heap[m].f) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const h = (i: number) => { const cx = i % COLS, cy = (i / COLS) | 0, dx = Math.abs(cx - g.cx), dy = Math.abs(cy - g.cy); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  const si = idx(s.cx, s.cy), gi = idx(g.cx, g.cy);
  gs[si] = 0; push(si, h(si));
  let found = false, guard = 0;
  while (heap.length && guard++ < 60000) {
    const { i } = pop(); if (closed[i]) continue; closed[i] = 1;
    if (i === gi) { found = true; break; }
    const cx = i % COLS, cy = (i / COLS) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const nx = cx + dx, ny = cy + dy;
      if (!walkable(nx, ny)) continue;
      if (dx && dy && (!walkable(cx + dx, cy) || !walkable(cx, cy + dy))) continue; // no corner cutting
      const ni = idx(nx, ny), ng = gs[i] + (dx && dy ? 1.414 : 1);
      if (ng < gs[ni]) { gs[ni] = ng; came[ni] = i; push(ni, ng + h(ni)); }
    }
  }
  if (!found) return null;
  const cells: { x: number; y: number }[] = [];
  for (let i = gi; i !== -1; i = came[i]) cells.push(centre(i % COLS, (i / COLS) | 0));
  cells.reverse(); cells.push(walkableAt(to) ? to : centre(g.cx, g.cy));
  // string pulling
  const out: { x: number; y: number }[] = []; let a = from, k = 0;
  while (k < cells.length) {
    let j = cells.length - 1; while (j > k && !lineClear(a, cells[j])) j--;
    out.push(cells[j]); a = cells[j]; k = j + 1;
  }
  return out;
}

// ---------------------------------------------------------------- entities
const makeChibi = (d: Def): Chibi => riggedChibi(d.art ?? d.name) ?? drawChibi(d.look);
interface Figure { c: Container; flip: Container; chibi: Chibi; ox: number; oy: number; phase: number }
/** A group of little figures walking together: a squad or a Choir unit. */
interface Group { c: Container; figs: Figure[]; label: Text; facing: number; moving: boolean }
interface SquadM extends Group { k: number; ring: Graphics; path: { x: number; y: number }[]; target: Target | null; pathG: Graphics }
type Target = { kind: 'site'; i: number } | { kind: 'patrol'; i: number } | { kind: 'relay'; i: number };
interface Site { sc: Scenario; x: number; y: number; marker: Container; ring: Graphics; flag: Container; beacon: Graphics; name: Text; garrison: Group; wp: { x: number; y: number }[]; wpI: number; healed: boolean }
interface Patrol { sc: Scenario; g: Group; wp: { x: number; y: number }[]; wpI: number }
interface Relay { x: number; y: number; c: Container; ring: Graphics; prog: Graphics; name: Text; mast: Graphics; progress: number; healed: boolean }

let sites: Site[] = [], patrols: Patrol[] = [], relays: Relay[] = [], squads: SquadM[] = [];
let game: GameState, hooks: WorldHooks;
let paused = false, modal = false, enteredAt = 0, grace = 0, selected = 0, follow = true, banterT = 10;
const recentBanter: number[] = [];
const cam = { x: START.x, y: START.y, zoom: 0.85 };
const keys = new Set<string>();
let shimmer: Graphics, fog: Container, gulls: Graphics, regionT: Text, objL: Container, squadsL: Container, pauseL: Container, toastT: Text, toastTok = 0;
let mini: Container, miniDots: Graphics, miniCam: Graphics, miniScale = 1;
const MINI_W = 272;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const siteActive = (s: Site) => s.marker.visible && !game.liberated[s.sc.id] && s.sc === nextScenario(game);
const patrolActive = (p: Patrol) => !game.patrols[p.sc.patrol!];
const alive = (q: SquadM) => squadSize(game.squads[q.k]) > 0;

const FIG_SCALE = 0.26;
function figure(d: Def, ox: number, oy: number): Figure {
  const c = new Container(), flip = new Container(), chibi = makeChibi(d);
  c.position.set(ox, oy); flip.addChild(chibi.view); flip.scale.set(FIG_SCALE); c.addChild(flip);
  const sh = new Graphics().ellipse(0, 0, 13, 4).fill({ color: 0x000000, alpha: 0.35 }); c.addChildAt(sh, 0);
  return { c, flip, chibi, ox, oy, phase: Math.random() * 6 };
}
/** Slot offsets: front row toward the facing direction, two lanes. */
const slotOffset = (i: number) => ({ ox: i % 2 === 0 ? 16 : -16, oy: i >= 2 ? 16 : -8 });
function group(defs: Def[], label: string, color: number): Group {
  const c = new Container(), figs: Figure[] = [];
  defs.forEach((d, i) => { const { ox, oy } = slotOffset(i); const f = figure(d, ox, oy); figs.push(f); c.addChild(f.c); });
  const t = mkLabel(label, 11, color); t.position.set(0, 34); c.addChild(t);
  return { c, figs, label: t, facing: 1, moving: false };
}
function animateGroup(g: Group, t: number) {
  for (const f of g.figs) {
    const ph = t * (g.moving ? 11 : 2.2) + f.phase;
    f.flip.scale.x = FIG_SCALE * g.facing; f.flip.y = g.moving ? -Math.abs(Math.sin(ph)) * 2.5 : Math.sin(ph) * 0.6;
    f.chibi.head.rotation = Math.sin(ph * 0.5) * 0.04; f.c.zIndex = f.oy;
  }
}

// ---------------------------------------------------------------- map
function buildMap() {
  const tex = sceneryTexture('world');
  if (tex) { const s = new Sprite(tex); s.width = WW; s.height = WH; mapL.addChild(s); }
  else mapL.addChild(new Graphics().rect(0, 0, WW, WH).fill(0x151d27));
  // a light vignette so the HUD and markers read at the edges
  const v = new Graphics(); for (let i = 0; i < 6; i++) v.rect(0, 0, WW, WH).stroke({ width: 40 + i * 30, color: 0x05070b, alpha: 0.05 }); mapL.addChild(v);
  // roads between the objectives, drawn faintly over the painting
  const road = new Graphics();
  const dash = (pts: { x: number; y: number }[]) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], L = dist(a, b), n = Math.floor(L / 26);
      for (let k = 0; k < n; k++) { const t0 = (k + 0.15) / n, t1 = (k + 0.55) / n; road.moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0).lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1).stroke({ width: 2, color: 0xfff3c4, alpha: 0.22 }); }
    }
  };
  dash([START, P(470, 760), SITE_POS[0], P(560, 560), P(700, 470), SITE_POS[1], SITE_POS[2]]);
  dash([P(700, 470), P(620, 480), P(470, 130), P(112, 95), RELAY_POS[1]]); dash([P(960, 130), RELAY_POS[0]]); dash([SITE_POS[2], P(1500, 300), P(1600, 125), RELAY_POS[2]]);
  mapL.addChild(road);
  shimmer = new Graphics(); shimmer.blendMode = 'add';
  fog = new Container();
  for (let i = 0; i < 9; i++) {
    const f = new Graphics().ellipse(0, 0, 260 + (i % 3) * 90, 110 + (i % 2) * 50).fill({ color: 0xdfe8f0, alpha: 0.045 });
    f.position.set((i * 613) % WW, 300 + ((i * 377) % (WH - 400))); fog.addChild(f);
  }
  gulls = new Graphics();
  mapL.addChild(shimmer, fog, gulls);
}

// ---------------------------------------------------------------- markers
function buildSites() {
  sites = SCENARIOS.map((sc, i) => {
    const { x, y } = SITE_POS[i];
    const marker = new Container(); marker.position.set(x, y);
    const ring = new Graphics();
    const name = mkLabel(sc.site.toUpperCase(), 12, PAPER); name.position.set(0, -34);
    const flag = new Container();
    flag.addChild(new Graphics().rect(-1.5, -46, 3, 46).fill(PAPER).poly([1, -46, 22, -39, 1, -31]).fill(ALLY));
    const beacon = new Graphics().circle(0, 0, 26).stroke({ width: 2, color: ALLY });
    flag.addChild(beacon); flag.visible = false;
    marker.addChild(ring, name, flag);
    const garrison = group(sc.enemies, 'CHOIR GARRISON', CHOIR); garrison.c.position.set(x + 60, y + 14);
    const wp = [{ x: x + 60, y: y + 14 }, { x: x + 30, y: y + 66 }, { x: x - 60, y: y + 30 }, { x: x - 18, y: y - 54 }];
    markL.addChild(marker, garrison.c);
    return { sc, x, y, marker, ring, flag, beacon, name, garrison, wp, wpI: 1, healed: false };
  });
  patrols = PATROLS.map((sc, i) => {
    const g = group(sc.enemies, 'CHOIR PATROL', CHOIR); g.c.position.copyFrom(PATROL_WP[i][0]); markL.addChild(g.c);
    return { sc, g, wp: PATROL_WP[i], wpI: 1 };
  });
  relays = RELAY_POS.map(({ x, y }, i) => {
    const c = new Container(); c.position.set(x, y);
    const mast = new Graphics().rect(-1.5, -40, 3, 40).fill(0x8a98ac).circle(0, -42, 4).fill(CHOIR).moveTo(-10, -30).lineTo(10, -30).stroke({ width: 2, color: 0x8a98ac }).moveTo(-7, -22).lineTo(7, -22).stroke({ width: 2, color: 0x8a98ac });
    const ring = new Graphics(), prog = new Graphics();
    const name = mkLabel(RELAY_NAMES[i].toUpperCase(), 11, PAPER); name.position.set(0, 22);
    c.addChild(ring, prog, mast, name); markL.addChild(c);
    return { x, y, c, ring, prog, name, mast, progress: 0, healed: false };
  });
}
function buildSquads() {
  for (const q of squads) q.c.destroy({ children: true });
  squads = [];
  for (let k = 0; k < MAX_SQUADS; k++) {
    const s = game.squads[k], defs = squadFor(game, k).map((m) => m.def);
    const g = group(defs, s.name.toUpperCase(), ALLY) as SquadM;
    g.c.sortableChildren = true;
    g.k = k; g.path = []; g.target = null;
    g.ring = new Graphics(); g.c.addChildAt(g.ring, 0);
    g.pathG = new Graphics(); markL.addChildAt(g.pathG, 0);
    g.c.position.copyFrom(s.pos); g.c.visible = defs.length > 0;
    g.c.eventMode = 'static'; g.c.cursor = 'pointer'; g.c.hitArea = new Rectangle(-36, -40, 72, 84);
    g.c.on('pointertap', (e) => { e.stopPropagation(); select(k); });
    markL.addChild(g.c); squads.push(g);
  }
  drawRings();
}
function drawRings() {
  for (const q of squads) {
    q.ring.clear();
    if (q.k === selected) q.ring.circle(0, 6, 34).stroke({ width: 2, color: ALLY, alpha: 0.9 });
    q.label.style.fill = q.k === selected ? ALLY : PAPER;
  }
}
function refreshSites() {
  const next = nextScenario(game);
  for (const s of sites) {
    const lib = game.liberated[s.sc.id], now = s.sc === next;
    s.marker.visible = true; s.marker.alpha = lib || now ? 1 : 0.45;
    s.garrison.c.visible = !lib; s.garrison.c.alpha = now ? 1 : 0.5;
    s.flag.visible = lib;
    s.ring.clear().circle(0, 0, 16).stroke({ width: 2, color: lib ? ALLY : CHOIR, alpha: 0.9 }).circle(0, 0, 4).fill(lib ? ALLY : CHOIR);
    s.name.style.fill = lib ? ALLY : now ? PAPER : 0x8a98ac;
  }
  for (const p of patrols) p.g.c.visible = patrolActive(p);
  for (const [i, r] of relays.entries()) {
    const on = game.relays[i];
    r.ring.clear().circle(0, 0, 14).stroke({ width: 2, color: on ? ALLY : CHOIR, alpha: 0.8 });
    r.mast.tint = on ? 0xbfefff : 0xffffff; r.name.style.fill = on ? ALLY : PAPER;
    if (on) r.prog.clear();
  }
}

// ---------------------------------------------------------------- HUD
function buildHud() {
  regionT = mkLabel('DROWNED SHIPYARDS  ·  REGION 1', 16, PAPER); regionT.anchor.set(0, 0.5); regionT.position.set(20, 30);
  const bg = new Graphics().roundRect(0, 0, 300, 640, 8).fill({ color: INK, alpha: 0.72 }).roundRect(0, 0, 300, 640, 8).stroke({ width: 1.5, color: 0x2a3644 });
  bg.position.set(16, 56); bg.eventMode = 'static';
  squadsL = new Container(); squadsL.position.set(30, 70);
  objL = new Container(); objL.position.set(30, 0);
  const hint = mkLabel('click squad: select  ·  click map: move  ·  drag or WASD: pan  ·  wheel: zoom  ·  1 2 3: squads  ·  C: follow  ·  SPACE: pause  ·  F: formation', 10, 0x8a98ac, { stroke: undefined, align: 'left', lineHeight: 14, wordWrap: true, wordWrapWidth: 262 });
  hint.anchor.set(0, 1); hint.position.set(30, 648);
  const btn = mkButton('SQUADS  (F)', 166, 672, 244, 32, () => hooks.onSquad());
  hudL.addChild(bg, regionT, squadsL, objL, hint, btn.c);
  // minimap
  mini = new Container(); mini.position.set(W - MINI_W - 16, H - MINI_W * (WH / WW) - 16);
  const mh = MINI_W * (WH / WW); miniScale = MINI_W / WW;
  const tex = sceneryTexture('world');
  const mb = new Graphics().roundRect(-4, -4, MINI_W + 8, mh + 8, 6).fill({ color: INK, alpha: 0.8 }).roundRect(-4, -4, MINI_W + 8, mh + 8, 6).stroke({ width: 1.5, color: 0x2a3644 });
  mini.addChild(mb);
  if (tex) { const s = new Sprite(tex); s.width = MINI_W; s.height = mh; s.alpha = 0.9; mini.addChild(s); }
  miniDots = new Graphics(); miniCam = new Graphics(); mini.addChild(miniDots, miniCam);
  mini.eventMode = 'static'; mini.cursor = 'pointer'; mini.hitArea = new Rectangle(0, 0, MINI_W, mh);
  mini.on('pointertap', (e) => { const p = mini.toLocal(e.global); cam.x = p.x / miniScale; cam.y = p.y / miniScale; follow = false; });
  hudL.addChild(mini);
  pauseL = new Container();
  pauseL.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.35 }));
  const p1 = mkText('PAUSED', 72, PAPER, { letterSpacing: 10 }); p1.position.set(W / 2, H / 2 - 20);
  const p2 = mkLabel('Space to resume', 18, ALLY); p2.position.set(W / 2, H / 2 + 40);
  pauseL.addChild(p1, p2); pauseL.visible = false;
  toastT = mkLabel('', 20, PAPER); toastT.position.set(W / 2 + 150, H - 40); toastT.alpha = 0;
  hudL.addChild(pauseL, toastT);
}
export function refreshHud() {
  squadsL.removeChildren().forEach((c) => c.destroy({ children: true }));
  let y = 0;
  game.squads.forEach((s, k) => {
    const members = squadFor(game, k); if (!members.length) return;
    const head = new Container(); head.position.set(0, y);
    const hb = new Graphics().roundRect(-8, -10, 262, 22, 4).fill({ color: k === selected ? 0x12222e : 0x000000, alpha: k === selected ? 0.9 : 0 });
    const t = mkLabel(`${k + 1}  ${s.name.toUpperCase()}`, 13, k === selected ? ALLY : PAPER, { stroke: undefined }); t.anchor.set(0, 0.5);
    head.addChild(hb, t); head.eventMode = 'static'; head.cursor = 'pointer'; head.on('pointertap', () => select(k));
    squadsL.addChild(head); y += 20;
    for (const m of members) {
      const v = game.roster.find((r) => r.def.name === m.def.name)!, ratio = v.hp / v.def.hp;
      const row = new Container(); row.position.set(0, y);
      const n = mkLabel(v.def.name.toUpperCase(), 11, PAPER, { stroke: undefined }); n.anchor.set(0, 0.5); n.position.set(8, 5);
      const c = mkLabel(v.def.cls.toUpperCase(), 9, 0x8a98ac, { stroke: undefined }); c.anchor.set(1, 0.5); c.position.set(246, 5);
      const bar = new Graphics().roundRect(8, 12, 238, 4, 2).fill({ color: 0x0b1118 });
      if (ratio > 0) bar.roundRect(8, 12, 238 * ratio, 4, 2).fill(ratio < 0.3 ? LOST : ALLY);
      row.addChild(n, c, bar); squadsL.addChild(row); y += 19;
    }
    y += 8;
  });
  const reserve = game.roster.filter((v) => game.squads.every((s) => !s.formation.includes(v.def.name)));
  if (reserve.length) { const r = mkLabel(`RESERVE: ${reserve.map((v) => v.def.name).join(', ')}`, 10, 0x8a98ac, { stroke: undefined }); r.anchor.set(0, 0.5); r.position.set(0, y + 4); squadsL.addChild(r); y += 20; }
  // objectives under the squads
  objL.removeChildren().forEach((c) => c.destroy({ children: true }));
  objL.position.set(30, 70 + y + 10);
  const next = nextScenario(game);
  const oh = mkLabel('OBJECTIVE', 13, CHOIR); oh.anchor.set(0, 0.5); objL.addChild(oh);
  const ot = mkLabel(next ? `Mission ${next.id + 1} · ${next.objective}` : REGION_DONE, 12, PAPER, { wordWrap: true, wordWrapWidth: 262, align: 'left', stroke: undefined, lineHeight: 16 }); ot.anchor.set(0, 0); ot.position.set(0, 12); objL.addChild(ot);
  const sy = 12 + ot.height + 12;
  const sh = mkLabel('SECONDARY', 13, CHOIR); sh.anchor.set(0, 0.5); sh.position.set(0, sy); objL.addChild(sh);
  const lines = [
    `${RELAY_NAMES.map((n, i) => (game.relays[i] ? '■' : '□')).join(' ')}  Relays retuned ${game.relays.filter(Boolean).length}/${RELAY_NAMES.length}: each repairs squads; all three call a Warden away from the factory.`,
    `${PATROLS.map((p) => (game.patrols[p.patrol!] ? '■' : '□')).join(' ')}  Patrols cleared ${game.patrols.filter(Boolean).length}/${PATROLS.length}: they hunt squads on the roads.`,
  ];
  let ly = sy + 12;
  for (const s of lines) { const l = mkLabel(s, 11, PAPER, { wordWrap: true, wordWrapWidth: 262, align: 'left', stroke: undefined, lineHeight: 15 }); l.anchor.set(0, 0); l.position.set(0, ly); objL.addChild(l); ly += l.height + 6; }
}
function toast(msg: string) {
  toastT.text = msg; toastT.alpha = 1; const tok = ++toastTok;
  tween({}, {}, 2800, E.lin, true).then(() => { if (tok === toastTok) tween(toastT, { alpha: 0 }, 400, E.lin, true); });
}
async function bigCaption(big: string, sub: string, color: number) {
  const c = new Container(); hudL.addChild(c);
  const rule = new Graphics().rect(0, -44, W, 88).fill({ color: INK, alpha: 0.7 }); rule.position.set(0, H / 2);
  const a = mkText(big, 72, color, { letterSpacing: 8 }); a.position.set(W / 2, H / 2 - 8); a.scale.set(2);
  const b = mkLabel(sub, 20, PAPER); b.position.set(W / 2, H / 2 + 50);
  c.addChild(rule, a, b); c.alpha = 0;
  tween(c, { alpha: 1 }, 150, E.lin, true);
  await tween(a.scale, { x: 1, y: 1 }, 300, E.out, true);
  await tween({}, {}, 1500, E.lin, true);
  await tween(c, { alpha: 0 }, 300, E.lin, true); c.destroy({ children: true });
}

// ---------------------------------------------------------------- input
function select(k: number) {
  if (!squads[k] || !alive(squads[k])) return;
  if (selected !== k) sfx.click();
  selected = k; follow = true; drawRings(); refreshHud();
}
const toWorld = (p: { x: number; y: number }) => ({ x: (p.x - view.x) / cam.zoom, y: (p.y - view.y) / cam.zoom });
function sendSquad(q: SquadM, to: { x: number; y: number }, target: Target | null) {
  const path = findPath(q.c.position, to);
  if (!path) { toast('No path there: open water.'); return; }
  q.path = path; q.target = target; sfx.click();
  const g = new Graphics().circle(0, 0, 14).stroke({ width: 2, color: ALLY }).circle(0, 0, 3).fill(ALLY);
  g.position.copyFrom(path[path.length - 1]); markL.addChildAt(g, 0); g.scale.set(1.8);
  tween(g.scale, { x: 1, y: 1 }, 260, E.out, true).then(() => tween(g, { alpha: 0 }, 500, E.lin, true)).then(() => g.destroy());
}
function onTap(screen: { x: number; y: number }) {
  // ignore the tap that opened this screen (the SORTIE or DEPLOY press) when it also lands on the map
  if (paused || performance.now() - enteredAt < 300) return;
  const p = toWorld(screen), q = squads[selected];
  if (!q || !alive(q)) return;
  for (const s of sites) if (siteActive(s) && (dist(p, s) < 34 || dist(p, s.garrison.c) < 30)) { sendSquad(q, s.garrison.c.position, { kind: 'site', i: s.sc.id }); return; }
  for (const [i, pt] of patrols.entries()) if (patrolActive(pt) && dist(p, pt.g.c) < 30) { sendSquad(q, pt.g.c.position, { kind: 'patrol', i }); return; }
  for (const [i, r] of relays.entries()) if (!game.relays[i] && dist(p, r) < 30) { sendSquad(q, r, { kind: 'relay', i }); return; }
  if (p.x < 0 || p.y < 0 || p.x > WW || p.y > WH) return;
  sendSquad(q, p, null);
}
function engage(q: SquadM, sc: Scenario) {
  for (const s of squads) { s.path = []; s.target = null; s.pathG.clear(); }
  selected = q.k; sfx.alarm();
  hooks.onBattle(sc, q.k);
}

// ---------------------------------------------------------------- lifecycle
export function initWorld(h: WorldHooks) {
  hooks = h;
  buildMap(); buildSites(); buildHud();
  const hit = new Graphics().rect(0, 0, W, H).fill({ color: 0, alpha: 0 });
  hit.eventMode = 'static'; hit.hitArea = new Rectangle(0, 0, W, H); hit.cursor = 'crosshair';
  let down: { x: number; y: number } | null = null, dragging = false;
  hit.on('pointerdown', (e) => { down = hit.toLocal(e.global); dragging = false; });
  hit.on('globalpointermove', (e) => {
    if (!down) return; const p = hit.toLocal(e.global);
    if (!dragging && dist(p, down) > 8) dragging = true;
    if (dragging) { cam.x -= (p.x - down.x) / cam.zoom; cam.y -= (p.y - down.y) / cam.zoom; follow = false; down = p; }
  });
  hit.on('pointerup', (e) => { if (down && !dragging) onTap(hit.toLocal(e.global)); down = null; dragging = false; });
  hit.on('pointerupoutside', () => { down = null; dragging = false; });
  view.addChild(mapL, markL, fxL);
  worldRoot.addChild(view, hit, hudL); worldRoot.visible = false;
  (window as any).worldDebug = { banter: () => banter(), get cam() { return cam; } }; // playtest console handle
  // squads sit above the hit layer so they can be clicked, so re-parent the marker layer's events: the
  // hit layer is behind view's markers in z, so put it under view and let markers stop propagation.
  worldRoot.setChildIndex(hit, 0);
  mapL.eventMode = 'none'; fxL.eventMode = 'none';
  window.addEventListener('keydown', (e) => {
    if (!worldRoot.visible || modal) return;
    keys.add(e.code);
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') select(Number(e.code.slice(-1)) - 1);
    else if (e.code === 'KeyC') follow = true;
    else if (e.code === 'Tab') { e.preventDefault(); for (let i = 1; i <= MAX_SQUADS; i++) { const k = (selected + i) % MAX_SQUADS; if (squads[k] && alive(squads[k])) { select(k); break; } } }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('wheel', (e) => {
    if (!worldRoot.visible || modal || paused) return;
    cam.zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, cam.zoom * (e.deltaY > 0 ? 0.9 : 1.11)));
  }, { passive: true });
}
export function enterWorld(g: GameState, ev: WorldEvent = {}) {
  game = g; paused = false; pauseL.visible = false; worldRoot.visible = true; enteredAt = performance.now();
  const s0 = g.squads[0];
  if (ev.near != null) s0.pos = { x: SITE_POS[ev.near].x - 260, y: SITE_POS[ev.near].y + 150 };
  if (!s0.pos.x && !s0.pos.y) s0.pos = { ...START };
  // a squad that was just formed starts beside Reveille's
  g.squads.forEach((s, k) => { if (k && squadSize(s) && !s.pos.x && !s.pos.y) s.pos = { x: s0.pos.x + 48 * k, y: s0.pos.y + 30 }; });
  if (!squadSize(g.squads[selected])) selected = 0;
  buildSquads(); refreshSites(); refreshHud();
  follow = true; cam.x = g.squads[selected].pos.x; cam.y = g.squads[selected].pos.y;
  grace = Math.max(grace, 2.5); // a breath before the Choir reacts
  ambient('ambWorld');
  if (ev.retreat != null) {
    // fall back toward the wake point and give the Choir time to lose interest
    const s = g.squads[ev.retreat], d = dist(s.pos, START) || 1, k = Math.min(1, 140 / d);
    s.pos = { x: s.pos.x + (START.x - s.pos.x) * k, y: s.pos.y + (START.y - s.pos.y) * k }; grace = 5;
    squads[ev.retreat]?.c.position.copyFrom(s.pos);
  }
  banterT = 10;
  if (!ev.quiet) announce(ev);
}
/** The caption and toast for what just happened (split from enterWorld so a story scene can run first). */
export function announce(ev: WorldEvent) {
  if (ev.liberated) {
    const s = sites[ev.liberated.id]; s.healed = true;
    sfx.relieved();
    const all = game.liberated.every(Boolean);
    bigCaption(all ? 'REGION LIBERATED' : 'SITE LIBERATED', all ? 'The drowned shipyards are free. Every squad fully repaired.' : `${ev.liberated.site} is ours. Every squad fully repaired.`, ALLY)
      .then(() => { if (ev.recruited) toast(`${ev.recruited} joins the roster. Press F to set the formation.`); });
  } else if (ev.cleared) { sfx.capture(); bigCaption('PATROL CLEARED', `${ev.cleared.name}: the road is quieter now.`, ALLY); }
  else if (ev.recruited) toast(`${ev.recruited} joins the roster. Press F to set the formation.`);
  if (ev.retreat != null) toast('The squad withdrew. The Choir still holds the ground.');
}
export function leaveWorld() { worldRoot.visible = false; ambient(null); }
export function togglePause() { paused = !paused; pauseL.visible = paused; }
export const worldPaused = () => paused;
/** Let the squads stand still while a menu is open. */
export function setModal(on: boolean) {
  modal = on;
  if (on) for (const q of squads) q.c.children.filter((c) => c.zIndex === 100).forEach((c) => c.destroy({ children: true })); // radio bubbles
  else { enteredAt = performance.now(); buildSquads(); refreshHud(); }
}

function heal(q: SquadM, at: { x: number; y: number }, label: string) {
  let healed = 0;
  for (const m of squadFor(game, q.k)) { const v = game.roster.find((r) => r.def.name === m.def.name)!; const add = Math.round((v.def.hp - v.hp) * 0.5); v.hp += add; healed += add; }
  if (healed <= 0) return;
  sfx.heal(); refreshHud();
  const t = mkText(`${label}  +${healed}`, 22, REPAIR); t.position.set(at.x, at.y - 60); fxL.addChild(t);
  tween(t, { y: at.y - 110 }, 1200, E.out, true).then(() => tween(t, { alpha: 0 }, 300, E.lin, true)).then(() => t.destroy());
}
function retune(i: number, q: SquadM) {
  const r = relays[i]; game.relays[i] = true; r.progress = 0; r.healed = true;
  sfx.capture(); refreshSites(); refreshHud();
  const ring = new Graphics().circle(0, 0, 40).stroke({ width: 4, color: ALLY }); ring.position.set(r.x, r.y); ring.scale.set(0.3); fxL.addChild(ring);
  tween(ring.scale, { x: 2.2, y: 2.2 }, 600, E.out, true); tween(ring, { alpha: 0 }, 600, E.lin, true).then(() => ring.destroy());
  heal(q, r, 'RELAY REPAIR');
  const n = game.relays.filter(Boolean).length;
  toast(n === RELAY_NAMES.length ? 'All relays retuned. The factory will be one Warden short.' : `${RELAY_NAMES[i]} retuned (${n}/${RELAY_NAMES.length}).`);
  if (n === 1) hooks.onStory('relay:first'); else if (n === RELAY_NAMES.length) hooks.onStory('relay:all');
}
// ---------------------------------------------------------------- radio banter
const labelScale = () => Math.min(1.9, Math.max(1, 0.95 / cam.zoom));
function bubble(q: SquadM, line: Line): Promise<void> {
  const c = new Container(); c.zIndex = 100;
  const name = mkLabel(line.who.toUpperCase(), 10, ALLY, { stroke: undefined }); name.anchor.set(0, 0);
  const t = mkLabel(line.text, 12, PAPER, { stroke: undefined, wordWrap: true, wordWrapWidth: 250, align: 'left', lineHeight: 15 }); t.anchor.set(0, 0);
  const w = Math.max(name.width, t.width) + 22, h = t.height + 30;
  const g = new Graphics().roundRect(-w / 2, -h, w, h, 6).fill({ color: INK, alpha: 0.82 }).roundRect(-w / 2, -h, w, h, 6).stroke({ width: 1, color: 0x2a3644 }).poly([-5, 0, 5, 0, 0, 7]).fill({ color: INK, alpha: 0.82 });
  name.position.set(-w / 2 + 11, -h + 7); t.position.set(-w / 2 + 11, -h + 20);
  c.addChild(g, name, t); c.position.set(0, -52); c.scale.set(labelScale()); c.alpha = 0; q.c.addChild(c);
  tween(c, { alpha: 1 }, 160, E.lin, true);
  return tween({}, {}, 1500 + line.text.length * 42, E.lin, true).then(() => tween(c, { alpha: 0 }, 220, E.lin, true)).then(() => { if (!c.destroyed) c.destroy({ children: true }); });
}
async function banter() {
  const live = squads.filter((q) => q.c.visible); if (!live.length) return;
  const q = live[Math.floor(Math.random() * live.length)];
  const members = squadFor(game, q.k).map((m) => m.def.name);
  const fits = BANTER.map((b, i) => ({ b, i })).filter(({ b }) => b.need.every((n) => members.includes(n)));
  const fresh = fits.filter(({ i }) => !recentBanter.includes(i));
  const pool = fresh.length ? fresh : fits; if (!pool.length) return;
  const { b, i } = pool[Math.floor(Math.random() * pool.length)];
  recentBanter.push(i); if (recentBanter.length > 8) recentBanter.shift();
  for (const line of b.lines) { if (q.c.destroyed || !worldRoot.visible || modal) return; await bubble(q, line); }
}
function moveGroup(g: Group, to: { x: number; y: number }, step: number): boolean {
  const e = g.c.position, d = dist(e, to);
  if (d <= step) { e.copyFrom(to); return true; }
  const dx = ((to.x - e.x) / d) * step; e.set(e.x + dx, e.y + ((to.y - e.y) / d) * step);
  if (Math.abs(dx) > 0.01) g.facing = dx > 0 ? 1 : -1; return false;
}

export function updateWorld(real: number) {
  if (!worldRoot.visible) return;
  const t = performance.now() / 1000;
  // camera: follow the selected squad unless the player is panning; clamp to the map
  const dtR = real / 1000;
  const pan = 520 * dtR / cam.zoom;
  if (!modal && !paused) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) { cam.y -= pan; follow = false; }
    if (keys.has('KeyS') || keys.has('ArrowDown')) { cam.y += pan; follow = false; }
    if (keys.has('KeyA') || keys.has('ArrowLeft')) { cam.x -= pan; follow = false; }
    if (keys.has('KeyD') || keys.has('ArrowRight')) { cam.x += pan; follow = false; }
  }
  const q0 = squads[selected];
  if (follow && q0) { const k = Math.min(1, dtR * 4); cam.x += (q0.c.x - cam.x) * k; cam.y += (q0.c.y - cam.y) * k; }
  const hw = W / 2 / cam.zoom, hh = H / 2 / cam.zoom;
  cam.x = WW < 2 * hw ? WW / 2 : Math.min(WW - hw, Math.max(hw, cam.x)); cam.y = WH < 2 * hh ? WH / 2 : Math.min(WH - hh, Math.max(hh, cam.y));
  view.scale.set(cam.zoom); view.position.set(W / 2 - cam.x * cam.zoom, H / 2 - cam.y * cam.zoom);
  const ls = Math.min(1.9, Math.max(1, 0.95 / cam.zoom));
  // ambient motion
  for (const s of sites) { s.beacon.scale.set(0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.5))); s.beacon.alpha = 0.9 - 0.7 * (0.5 + 0.5 * Math.sin(t * 2.5)); s.name.scale.set(ls); animateGroup(s.garrison, t); s.garrison.label.scale.set(ls); }
  for (const p of patrols) { animateGroup(p.g, t); p.g.label.scale.set(ls); }
  for (const r of relays) r.name.scale.set(ls);
  for (const q of squads) { animateGroup(q, t); q.label.scale.set(ls); q.ring.scale.set(1 + 0.08 * Math.sin(t * 4)); }
  shimmer.clear();
  for (let i = 0; i < 60; i++) {
    const cx = (i * 29) % COLS, cy = (i * 17 + ((i * 7) % 5)) % ROWS; if (walkable(cx, cy)) continue;
    const x = cx * CELL + Math.sin(t * 0.6 + i) * 14, y = cy * CELL + (i % 3) * 8, w = 14 + ((i * 37) % 40);
    shimmer.rect(x, y, w, 2).fill({ color: 0xcfeeff, alpha: 0.05 + 0.06 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1)) });
  }
  fog.children.forEach((f, i) => { f.x += (8 + (i % 3) * 4) * dtR; if (f.x > WW + 300) f.x = -300; });
  gulls.clear();
  for (let i = 0; i < 4; i++) {
    const cx = 1500 + i * 420, cy = 900 + i * 180, a = t * (0.25 + i * 0.05) + i * 2, x = cx + Math.cos(a) * 160, y = cy + Math.sin(a * 1.3) * 60, fl = Math.sin(t * 9 + i) * 3;
    gulls.moveTo(x - 7, y + fl).lineTo(x, y - 2).lineTo(x + 7, y + fl).stroke({ width: 1.5, color: 0xf4f6f8, alpha: 0.8 });
  }
  // minimap
  miniDots.clear();
  for (const s of sites) { const lib = game.liberated[s.sc.id]; miniDots.circle(s.x * miniScale, s.y * miniScale, 3.5).stroke({ width: 1.2, color: lib ? ALLY : CHOIR }); if (s.garrison.c.visible) miniDots.circle(s.garrison.c.x * miniScale, s.garrison.c.y * miniScale, 2).fill(CHOIR); }
  for (const p of patrols) if (p.g.c.visible) miniDots.circle(p.g.c.x * miniScale, p.g.c.y * miniScale, 2).fill(CHOIR);
  for (const [i, r] of relays.entries()) miniDots.rect(r.x * miniScale - 2, r.y * miniScale - 2, 4, 4).fill(game.relays[i] ? ALLY : 0xffffff);
  for (const q of squads) if (q.c.visible) miniDots.circle(q.c.x * miniScale, q.c.y * miniScale, q.k === selected ? 3.2 : 2.4).fill(ALLY);
  miniCam.clear().rect((cam.x - hw) * miniScale, (cam.y - hh) * miniScale, 2 * hw * miniScale, 2 * hh * miniScale).stroke({ width: 1, color: PAPER, alpha: 0.8 });
  if (paused || modal) return;
  const dt = (real * clock.speed) / 1000;
  if (grace > 0) grace -= dt;
  if ((banterT -= dt) <= 0) { banterT = 24 + Math.random() * 18; void banter(); }
  // squads follow their paths
  for (const q of squads) {
    if (!q.c.visible) continue;
    q.moving = q.path.length > 0;
    if (q.path.length) {
      if (moveGroup(q, q.path[0], SQUAD_SPEED * dt)) q.path.shift();
      q.pathG.clear(); let a = q.c.position as { x: number; y: number };
      q.pathG.moveTo(a.x, a.y); for (const p of q.path) { q.pathG.lineTo(p.x, p.y); a = p; } q.pathG.stroke({ width: 1.5, color: ALLY, alpha: 0.4 });
    } else q.pathG.clear();
    game.squads[q.k].pos = { x: q.c.x, y: q.c.y };
    if (q.target && !q.path.length) q.target = null;
    // relays: hold to retune; retuned ones repair
    for (const [i, r] of relays.entries()) {
      const near = dist(q.c, r) < RELAY_RANGE;
      if (!game.relays[i]) {
        if (near && q.k === squads.findIndex((s) => s.c.visible && dist(s.c, r) < RELAY_RANGE)) {
          r.progress += dt / RELAY_TIME;
          r.prog.clear().arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, r.progress)).stroke({ width: 3, color: ALLY });
          if (r.progress >= 1) retune(i, q);
        }
      } else if (near && !r.healed) heal(q, r, 'RELAY REPAIR'); else if (!near && dist(q.c, r) > RELAY_RANGE * 3 && squads.every((s) => dist(s.c, r) > RELAY_RANGE * 3)) r.healed = false;
    }
    for (const s of sites) if (game.liberated[s.sc.id]) { const d = dist(q.c, s); if (d < HEAL_RANGE && !s.healed) heal(q, s, 'BEACON REPAIR'); else if (d > HEAL_RANGE * 3 && squads.every((o) => dist(o.c, s) > HEAL_RANGE * 3)) s.healed = false; }
  }
  for (const r of relays) if (!r.progress) r.prog.clear(); else if (!squads.some((s) => s.c.visible && dist(s.c, r) < RELAY_RANGE)) { r.progress = Math.max(0, r.progress - dt / RELAY_TIME); r.prog.clear().arc(0, 0, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.progress).stroke({ width: 3, color: ALLY, alpha: 0.5 }); }
  const live = squads.filter((q) => q.c.visible);
  const nearest = (p: { x: number; y: number }) => live.reduce<SquadM | null>((b, q) => (!b || dist(q.c, p) < dist(b.c, p) ? q : b), null);
  // garrisons patrol their loop; a squad that comes close gets chased
  for (const s of sites) {
    if (!siteActive(s)) continue;
    const g = s.garrison, q = nearest(g.c.position), chase = !!q && grace <= 0 && dist(q.c, g.c) < CHASE_RANGE;
    const w = chase ? q!.c.position : s.wp[s.wpI];
    g.moving = true;
    if (moveGroup(g, w, (chase ? CHASE_SPEED : GARRISON_SPEED) * dt) && !chase) s.wpI = (s.wpI + 1) % s.wp.length;
    if (q && grace <= 0 && dist(q.c, g.c) < CONTACT) { engage(q, s.sc); return; }
  }
  for (const p of patrols) {
    if (!patrolActive(p)) continue;
    const g = p.g, q = nearest(g.c.position), chase = !!q && grace <= 0 && dist(q.c, g.c) < CHASE_RANGE;
    const w = chase ? q!.c.position : p.wp[p.wpI];
    g.moving = true;
    if (moveGroup(g, w, (chase ? CHASE_SPEED : PATROL_SPEED) * dt) && !chase) p.wpI = (p.wpI + 1) % p.wp.length;
    if (q && grace <= 0 && dist(q.c, g.c) < CONTACT) { engage(q, p.sc); return; }
  }
}
export const selectedSquad = () => selected;
