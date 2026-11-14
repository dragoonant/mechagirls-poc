// Real-time overworld: region 1, the drowned shipyards. The squad is a marker that walks to where
// you click; Choir garrisons patrol their sites and a touch starts that site's battle. Liberated
// sites become beacons that repair the squad on the way through.
import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { E, clock, tween, sfx } from './engine';
import { W, H, ALLY, CHOIR, INK, PAPER, REPAIR, mkText, mkLabel, mkButton } from './ui';
import { SCENARIOS, REGION_DONE, nextScenario, type GameState, type Scenario } from './data';

export const worldRoot = new Container();
const mapL = new Container(), markL = new Container(), fxL = new Container(), hudL = new Container();
export interface WorldHooks { onBattle(sc: Scenario): void; onSquad(): void }
export interface WorldEvent { liberated?: Scenario; recruited?: string; retreat?: boolean; /** Start next to this site (the ?mission= shortcut). */ near?: number }

const START = { x: 150, y: 600 };
const SITE_POS = [{ x: 470, y: 440 }, { x: 790, y: 545 }, { x: 1050, y: 350 }];
const SQUAD_SPEED = 115, PATROL_SPEED = 34, CHASE_SPEED = 70, CHASE_RANGE = 150, CONTACT = 44, ADJACENT = 95, HEAL_RANGE = 44;
const LAND = 0x151d27, EDGE = 0x253140, ROAD = 0x2c3a4a, DASH = 0x46586c, WATER = 0x0a1c26, DEEP = 0x081520, SIL = 0x1d2a36;

interface Site {
  sc: Scenario; x: number; y: number; marker: Container; ring: Graphics; flag: Container; beacon: Graphics;
  enemy: Container; halo: Graphics; wp: { x: number; y: number }[]; wpI: number; healed: boolean;
}
let sites: Site[] = [];
let game: GameState, hooks: WorldHooks;
let paused = false, modal = false, enteredAt = 0, dest: { x: number; y: number } | null = null, destG: Graphics | null = null, grace = 0;
const squadM = new Container(), squadPulse = new Graphics(), pathG = new Graphics();
let shimmer: Graphics, regionT: Text, objT: Text, rowsL: Container, pauseL: Container, toastT: Text, toastTok = 0;
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const active = (s: Site) => s.marker.visible && !game.liberated[s.sc.id];

// ---------------------------------------------------------------- map
function buildMap() {
  const g = new Graphics();
  g.rect(0, 0, W, H).fill(WATER);
  for (let i = 0; i < 7; i++) g.rect(0, 40 + i * 100, W, 46).fill({ color: DEEP, alpha: 0.45 });
  // wrecks in the water
  g.poly([200, 230, 250, 150, 420, 130, 470, 160, 500, 240]).fill(SIL).rect(330, 90, 8, 50).fill(SIL);
  g.poly([600, 300, 640, 240, 780, 225, 800, 300]).fill(SIL);
  g.poly([1150, 90, 1190, 60, 1260, 70, 1270, 110]).fill(SIL);
  const land = (pts: number[]) => { g.poly(pts).fill(LAND); g.poly(pts).stroke({ width: 3, color: EDGE }); };
  land([40, 520, 920, 520, 920, 690, 40, 690]);          // south quay
  land([380, 385, 560, 385, 560, 520, 380, 520]);        // slipway pier
  land([900, 560, 1230, 560, 1230, 680, 900, 680]);      // east dock
  land([1000, 325, 1100, 325, 1100, 560, 1000, 560]);    // pier north to the factory
  land([930, 180, 1180, 180, 1180, 330, 930, 330]);      // factory block
  // dock planking
  for (let x = 60; x < 920; x += 40) g.moveTo(x, 522).lineTo(x, 688).stroke({ width: 1, color: 0x1c2630 });
  for (let x = 920; x < 1230; x += 40) g.moveTo(x, 562).lineTo(x, 678).stroke({ width: 1, color: 0x1c2630 });
  // slipway rails running down into the water
  for (const dx of [-28, 28]) g.moveTo(470 + dx, 386).lineTo(400 + dx, 290).stroke({ width: 4, color: 0x2a3a4a });
  for (let k = 0; k < 6; k++) { const y = 386 - k * 16, x = 470 - k * 11.7; g.moveTo(x - 34, y).lineTo(x + 34, y).stroke({ width: 2, color: 0x2a3a4a }); }
  // drydock basin and its lock gate
  g.rect(700, 612, 180, 66).fill(DEEP).rect(700, 612, 180, 66).stroke({ width: 3, color: EDGE });
  g.rect(874, 612, 8, 66).fill(0xb89a4e);
  for (let i = 0; i < 5; i++) g.rect(712 + i * 32, 640, 20, 3).fill({ color: 0x1d3d4d, alpha: 0.8 });
  // factory: sawtooth roof, windows, flooded floor
  for (let x = 940; x < 1180; x += 40) g.poly([x, 180, x + 24, 160, x + 40, 180]).fill(0x1b2531);
  for (let x = 950; x < 1170; x += 30) for (const y of [205, 240]) g.rect(x, y, 14, 18).fill({ color: 0xffe9a8, alpha: 0.08 });
  g.rect(932, 282, 246, 46).fill({ color: WATER, alpha: 0.75 });
  // roads
  const road = (pts: [number, number][]) => {
    g.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) g.lineTo(x, y); g.stroke({ width: 10, color: ROAD });
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], L = Math.hypot(x2 - x1, y2 - y1), n = Math.floor(L / 22);
      for (let k = 0; k < n; k++) { const a = (k + 0.2) / n, b = (k + 0.6) / n; g.moveTo(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a).lineTo(x1 + (x2 - x1) * b, y1 + (y2 - y1) * b).stroke({ width: 2, color: DASH }); }
    }
  };
  road([[START.x, START.y], [470, 600], [1050, 600], [1050, 350]]);
  road([[470, 600], [470, 440]]);
  road([[790, 600], [790, 545]]);
  // cranes (side-view silhouettes, as on a harbour chart)
  const crane = (x: number, y: number, h: number, flip: number) => {
    g.rect(x - 4, y - h, 8, h).fill(SIL).rect(x - 12, y - 4, 24, 5).fill(SIL);
    g.poly([x, y - h, x + flip * 80, y - h - 10, x + flip * 80, y - h - 5, x, y - h + 8]).fill(SIL);
    g.poly([x, y - h - 16, x - flip * 26, y - h + 2, x, y - h + 4]).fill(SIL);
    g.rect(x + flip * 64, y - h - 6, 1.5, 40).fill(SIL).rect(x + flip * 61, y - h + 32, 8, 5).fill(SIL);
  };
  crane(250, 522, 110, 1); crane(640, 522, 140, -1); crane(1150, 562, 95, -1); crane(540, 387, 80, 1); crane(1125, 331, 70, 1);
  // the wake point, a dim beacon where the squad starts
  g.circle(START.x, START.y, 18).stroke({ width: 2, color: 0x3a5468 }).circle(START.x, START.y, 4).fill(0x3a5468);
  shimmer = new Graphics(); shimmer.blendMode = 'add';
  mapL.addChild(g, shimmer);
}

// ---------------------------------------------------------------- markers
const diamond = (color: number, r: number) => new Graphics().poly([0, -r, r, 0, 0, r, -r, 0]).fill(color).poly([0, -r, r, 0, 0, r, -r, 0]).stroke({ width: 2, color: 0xffffff });
function buildSites() {
  sites = SCENARIOS.map((sc, i) => {
    const { x, y } = SITE_POS[i];
    const marker = new Container(); marker.position.set(x, y);
    const ring = new Graphics();
    const label = mkLabel(sc.site.toUpperCase(), 12, PAPER); label.position.set(0, -30);
    const flag = new Container();
    flag.addChild(new Graphics().rect(-1.5, -46, 3, 46).fill(PAPER).poly([1, -46, 22, -39, 1, -31]).fill(ALLY));
    const beacon = new Graphics().circle(0, 0, 26).stroke({ width: 2, color: ALLY });
    flag.addChild(beacon); flag.visible = false;
    marker.addChild(ring, label, flag);
    const enemy = new Container(); enemy.position.set(x + 50, y + 10);
    const halo = new Graphics().ellipse(0, -22, 10, 3).stroke({ width: 2, color: CHOIR });
    const el = mkLabel('CHOIR GARRISON', 11, CHOIR); el.position.set(0, 24);
    enemy.addChild(halo, diamond(CHOIR, 11), el);
    const wp = [{ x: x + 50, y: y + 10 }, { x: x + 25, y: y + 55 }, { x: x - 50, y: y + 25 }, { x: x - 15, y: y - 45 }];
    markL.addChild(marker, enemy);
    return { sc, x, y, marker, ring, flag, beacon, enemy, halo, wp, wpI: 1, healed: false };
  });
  squadPulse.circle(0, 0, 20).stroke({ width: 2, color: ALLY });
  const sl = mkLabel('REVEILLE SQUAD', 11, ALLY); sl.position.set(0, 24);
  squadM.addChild(squadPulse, diamond(ALLY, 12), sl);
  markL.addChild(pathG, squadM);
}
function refreshSites() {
  const next = nextScenario(game);
  for (const s of sites) {
    const lib = game.liberated[s.sc.id];
    s.marker.visible = lib || s.sc === next;
    s.enemy.visible = s.marker.visible && !lib;
    s.flag.visible = lib;
    s.ring.clear().circle(0, 0, 16).stroke({ width: 2, color: lib ? ALLY : CHOIR, alpha: 0.9 }).circle(0, 0, 4).fill(lib ? ALLY : CHOIR);
  }
}

// ---------------------------------------------------------------- HUD
function buildHud() {
  regionT = mkLabel('DROWNED SHIPYARDS  ·  REGION 1', 16, PAPER); regionT.anchor.set(0, 0.5); regionT.position.set(20, 30);
  const bg = new Graphics().roundRect(0, 0, 276, 400, 8).fill({ color: INK, alpha: 0.72 }).roundRect(0, 0, 276, 400, 8).stroke({ width: 1.5, color: 0x2a3644 });
  bg.position.set(16, 56); bg.eventMode = 'static';
  const title = mkLabel('REVEILLE SQUAD', 14, ALLY); title.anchor.set(0, 0.5); title.position.set(30, 76);
  rowsL = new Container(); rowsL.position.set(30, 92);
  const oh = mkLabel('OBJECTIVE', 14, CHOIR); oh.anchor.set(0, 0.5); oh.position.set(30, 262);
  objT = mkLabel('', 14, PAPER, { wordWrap: true, wordWrapWidth: 246, align: 'left', stroke: undefined, lineHeight: 19 }); objT.anchor.set(0, 0); objT.position.set(30, 274);
  const hint = mkLabel('click: move  ·  SPACE: pause  ·  F: squad', 11, 0x8a98ac, { stroke: undefined }); hint.anchor.set(0, 0.5); hint.position.set(30, 440);
  const btn = mkButton('SQUAD  (F)', 154, 410, 220, 32, () => hooks.onSquad());
  hudL.addChild(bg, regionT, title, rowsL, oh, objT, hint, btn.c);
  pauseL = new Container();
  pauseL.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.35 }));
  const p1 = mkText('PAUSED', 72, PAPER, { letterSpacing: 10 }); p1.position.set(W / 2, H / 2 - 20);
  const p2 = mkLabel('Space to resume', 18, ALLY); p2.position.set(W / 2, H / 2 + 40);
  pauseL.addChild(p1, p2); pauseL.visible = false;
  toastT = mkLabel('', 20, PAPER); toastT.position.set(W / 2, H - 40); toastT.alpha = 0;
  hudL.addChild(pauseL, toastT);
}
export function refreshHud() {
  rowsL.removeChildren().forEach((c) => c.destroy({ children: true }));
  game.roster.forEach((v, i) => {
    const y = i * 27, deployed = game.formation.includes(v.def.name), k = v.hp / v.def.hp;
    const row = new Container(); row.position.set(0, y); row.alpha = deployed ? 1 : 0.5;
    const n = mkLabel(v.def.name.toUpperCase(), 13, PAPER, { stroke: undefined }); n.anchor.set(0, 0.5); n.position.set(0, 6);
    const c = mkLabel(deployed ? v.def.cls.toUpperCase() : 'RESERVE', 10, deployed ? 0x8a98ac : CHOIR, { stroke: undefined }); c.anchor.set(1, 0.5); c.position.set(246, 6);
    const bar = new Graphics().roundRect(0, 14, 246, 6, 3).fill({ color: 0x0b1118 });
    if (k > 0) bar.roundRect(0, 14, 246 * k, 6, 3).fill(k < 0.3 ? 0xff5a6e : ALLY);
    row.addChild(n, c, bar); rowsL.addChild(row);
  });
  const next = nextScenario(game);
  objT.text = next ? next.objective : REGION_DONE;
}
function toast(msg: string) {
  toastT.text = msg; toastT.alpha = 1; const tok = ++toastTok;
  tween({}, {}, 2800, E.lin, true).then(() => { if (tok === toastTok) tween(toastT, { alpha: 0 }, 400, E.lin, true); });
}
async function bigCaption(big: string, sub: string, color: number) {
  const c = new Container(); fxL.addChild(c);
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
function onTap(p: { x: number; y: number }) {
  // ignore the tap that opened this screen (the SORTIE or DEPLOY press) when it also lands on the map
  if (paused || performance.now() - enteredAt < 300) return;
  const here = game.pos;
  for (const s of sites) {
    if (!active(s)) continue;
    const nearSite = dist(p, s) < 28, nearEnemy = dist(p, s.enemy) < 24;
    if ((nearSite || nearEnemy) && dist(here, nearEnemy ? s.enemy : s) < ADJACENT) { engage(s); return; }
  }
  if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) return;
  dest = { x: p.x, y: p.y };
  destG?.destroy(); destG = new Graphics().circle(0, 0, 14).stroke({ width: 2, color: ALLY }).circle(0, 0, 3).fill(ALLY);
  destG.position.set(p.x, p.y); markL.addChildAt(destG, 0); destG.scale.set(1.8);
  tween(destG.scale, { x: 1, y: 1 }, 260, E.out, true);
}
function engage(s: Site) {
  dest = null; destG?.destroy(); destG = null; pathG.clear(); sfx.dash();
  hooks.onBattle(s.sc);
}

// ---------------------------------------------------------------- lifecycle
export function initWorld(h: WorldHooks) {
  hooks = h;
  buildMap(); buildSites(); buildHud();
  const hit = new Graphics().rect(0, 0, W, H).fill({ color: 0, alpha: 0 });
  hit.eventMode = 'static'; hit.hitArea = new Rectangle(0, 0, W, H); hit.cursor = 'crosshair';
  hit.on('pointertap', (e) => onTap(hit.toLocal(e.global)));
  worldRoot.addChild(mapL, hit, markL, fxL, hudL); worldRoot.visible = false;
}
export function enterWorld(g: GameState, ev: WorldEvent = {}) {
  game = g; paused = false; pauseL.visible = false; worldRoot.visible = true; enteredAt = performance.now();
  if (ev.near != null) g.pos = { x: SITE_POS[ev.near].x - 110, y: SITE_POS[ev.near].y + 70 };
  if (!g.pos.x && !g.pos.y) g.pos = { ...START };
  dest = null; destG?.destroy(); destG = null; pathG.clear();
  refreshSites(); refreshHud();
  squadM.position.set(g.pos.x, g.pos.y);
  if (ev.liberated) {
    const s = sites[ev.liberated.id]; s.healed = true;
    sfx.relieved();
    const all = g.liberated.every(Boolean);
    bigCaption(all ? 'REGION LIBERATED' : 'SITE LIBERATED', all ? 'The drowned shipyards are free. Squad fully repaired.' : `${ev.liberated.site} is ours. Squad fully repaired.`, ALLY)
      .then(() => { if (ev.recruited) toast(`${ev.recruited} joins the roster. Press F to set the formation.`); });
  } else if (ev.recruited) toast(`${ev.recruited} joins the roster. Press F to set the formation.`);
  if (ev.retreat) {
    // fall back toward the wake point and give the garrison time to lose interest
    const d = dist(g.pos, START) || 1, k = Math.min(1, 110 / d);
    g.pos = { x: g.pos.x + (START.x - g.pos.x) * k, y: g.pos.y + (START.y - g.pos.y) * k }; grace = 4;
    squadM.position.set(g.pos.x, g.pos.y);
    toast('The squad withdrew. The site is still held.');
  }
}
export function leaveWorld() { worldRoot.visible = false; }
export function togglePause() { paused = !paused; pauseL.visible = paused; }
export const worldPaused = () => paused;
/** Let the squad stand still while a menu is open. */
export function setModal(on: boolean) { modal = on; if (!on) enteredAt = performance.now(); }

function heal(s: Site) {
  let healed = 0;
  for (const v of game.roster) { const add = Math.round((v.def.hp - v.hp) * 0.5); v.hp += add; healed += add; }
  s.healed = true;
  if (healed <= 0) return;
  sfx.heal(); refreshHud();
  const t = mkText(`BEACON REPAIR  +${healed}`, 22, REPAIR); t.position.set(s.x, s.y - 60); fxL.addChild(t);
  tween(t, { y: s.y - 110 }, 1200, E.out, true).then(() => tween(t, { alpha: 0 }, 300, E.lin, true)).then(() => t.destroy());
}

export function updateWorld(real: number) {
  if (!worldRoot.visible) return;
  const t = performance.now() / 1000;
  squadPulse.scale.set(1 + 0.25 * Math.sin(t * 4)); squadPulse.alpha = 0.55 + 0.35 * Math.sin(t * 4);
  for (const s of sites) { s.beacon.scale.set(0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.5))); s.beacon.alpha = 0.9 - 0.7 * (0.5 + 0.5 * Math.sin(t * 2.5)); s.halo.y = Math.sin(t * 3) * 2; }
  shimmer.clear();
  for (let i = 0; i < 34; i++) {
    const y = 20 + ((i * 53) % 680), x = 40 + ((i * 197) % 1200) + Math.sin(t * 0.6 + i) * 20, w = 20 + ((i * 37) % 70);
    shimmer.rect(x, y, w, 2).fill({ color: 0x9fd8ff, alpha: 0.04 + 0.05 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1)) });
  }
  if (paused || modal) return;
  const dt = (real * clock.speed) / 1000;
  if (grace > 0) grace -= dt;
  const p = game.pos;
  if (dest) {
    const d = dist(p, dest), step = SQUAD_SPEED * dt;
    if (d <= step) { p.x = dest.x; p.y = dest.y; dest = null; destG?.destroy(); destG = null; pathG.clear(); }
    else { p.x += ((dest.x - p.x) / d) * step; p.y += ((dest.y - p.y) / d) * step; pathG.clear().moveTo(p.x, p.y).lineTo(dest.x, dest.y).stroke({ width: 1.5, color: ALLY, alpha: 0.4 }); }
    squadM.position.set(p.x, p.y);
  }
  for (const s of sites) {
    if (active(s)) {
      // patrol the loop; a squad that comes close gets chased
      const e = s.enemy.position, chase = grace <= 0 && dist(p, e) < CHASE_RANGE;
      const w = chase ? p : s.wp[s.wpI], d = dist(e, w), step = (chase ? CHASE_SPEED : PATROL_SPEED) * dt;
      if (d <= step) { if (!chase) s.wpI = (s.wpI + 1) % s.wp.length; } else e.set(e.x + ((w.x - e.x) / d) * step, e.y + ((w.y - e.y) / d) * step);
      if (grace <= 0 && dist(p, e) < CONTACT) { engage(s); return; }
    } else if (game.liberated[s.sc.id]) {
      const d = dist(p, s);
      if (d < HEAL_RANGE && !s.healed) heal(s); else if (d > HEAL_RANGE * 3) s.healed = false;
    }
  }
}
