// The battle scene: squads, turn order, choreography, HUD and the result screen.
// runBattle(scenario, squad) plays one scenario with the squad that walked in and resolves with
// what is left of it. restartBattle() replays the same fight from the top (the RESTART button).
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { E, clock, tween, wait, clearTweens, rand, pick, sfx } from './engine';
import { drawChibi, type Chibi } from './chibi';
import { riggedChibi, blink, type Rigged } from './rig';
import { W, H, ALLY, CHOIR, INK, PAPER, LOST, REPAIR, mkText, mkButton } from './ui';
import { HERO, type Def, type Scenario, type SquadMember, type Wave } from './data';
import { backdrop } from './scenery';
import { BARKS, LAST_WORDS } from './story';

/** Generated, rigged art when art/<art ?? name>/rig.json exists, else the shape placeholder. */
const makeChibi = (d: Def): Chibi => riggedChibi(d.art ?? d.name) ?? drawChibi(d.look);
const asRigged = (c: Chibi): Rigged | undefined => ('setFace' in c ? (c as Rigged) : undefined);
const ARM_BASE: Record<string, number> = { sword: 0.35, shield: 0, gatling: 0.05, lance: -0.08, staff: 0, drone: 0.1 };
const CHARM_TINT = 0xffe0a0;

// ---------------------------------------------------------------- stage
export const battleRoot = new Container();
const world = new Container(), bgFar = new Container(), ground = new Container(), propL = new Container();
const unitL = new Container(), fxL = new Container(), overlay = new Container();
const cam = { x: W / 2, y: H / 2, zoom: 1 };
let shakeAmp = 0;
const shake = (a: number) => { shakeAmp = Math.max(shakeAmp, a); };
const camTo = (x: number, y: number, zoom: number, ms: number, e = E.io) => tween(cam, { x, y, zoom }, ms, e, true);

// ---------------------------------------------------------------- units
class Unit {
  hp: number; alive = true; relieved = false; busy = false; covered = false; charge = 0;
  /** Remaining own actions under the Hymn; 0 = free. A charmed Vigil fights for the Choir. */
  charmed = 0;
  root = new Container(); flip = new Container(); shadow = new Graphics(); bar = new Graphics(); label: Text;
  c: Chibi; home: { x: number; y: number }; facing: number; s: number; guard: number; broken = false;
  hover: number; homeHover: number; trail = false; trailT = 0; jetT = 0; phase = rand(0, 6); lastX: number; hairRot = 0;
  /** Secondary motion, applied every frame: whole-body lean (rad, + is forward), squash (+ crouch, - stretch), head nod, recoil kick (px). */
  lean = 0; squash = 0; nod = 0; kick = 0;
  constructor(public d: Def, hp0?: number) {
    this.hp = Math.min(d.hp, hp0 ?? d.hp); this.guard = d.guard ?? 0; this.facing = d.side === 0 ? 1 : -1;
    const dir = this.facing;
    this.home = { x: W / 2 - dir * (d.row === 0 ? 200 : 385) - dir * (d.lane ? 34 : 0), y: d.lane ? 598 : 492 };
    this.s = d.lane ? 1.1 : 1; this.homeHover = this.hover = d.flying ? 52 : 0;
    this.c = makeChibi(d);
    this.shadow.ellipse(0, 0, 40, 10).fill({ color: 0x000000, alpha: 0.4 });
    this.flip.addChild(this.c.view); this.flip.scale.set(dir * this.s, this.s);
    this.label = mkText(d.name.toUpperCase(), 13, d.side ? CHOIR : ALLY, { fontStyle: 'normal', letterSpacing: 2 });
    this.root.addChild(this.shadow, this.flip, this.bar, this.label);
    this.root.position.set(this.home.x, this.home.y); this.lastX = this.home.x;
    this.drawBar(); unitL.addChild(this.root);
  }
  /** Current allegiance: the Hymn flips it. */
  get side(): 0 | 1 { return this.charmed ? ((1 - this.d.side) as 0 | 1) : this.d.side; }
  get chest() { return { x: this.root.x, y: this.root.y - 62 * this.s - this.hover }; }
  get armor() { return this.d.def * (this.broken ? 0.5 : 1); }
  get restTint() { return this.relieved ? 0xc4cbdb : this.charmed ? CHARM_TINT : 0xffffff; }
  drawBar() {
    const y = -168 * this.s - this.homeHover, k = this.hp / this.d.hp, col = this.side ? CHOIR : ALLY;
    this.bar.clear().roundRect(-34, y, 68, 8, 3).fill({ color: INK, alpha: 0.85 });
    if (k > 0) this.bar.roundRect(-32, y + 2, 64 * k, 4, 2).fill(k < 0.3 ? LOST : col);
    for (let i = 0; i < this.guard; i++) this.bar.rect(-32 + i * 9, y + 11, 7, 3).fill(0x9fd8ff);
    this.label.position.set(0, y - 11); this.label.style.fill = col;
  }
}
let units: Unit[] = [];
let scenario: Scenario;
let lockProgress = 0, lockOpen = false;
const allies = () => units.filter((u) => u.alive && u.side === 0);
const foes = () => units.filter((u) => u.alive && u.side === 1);
const sideOf = (s: number) => units.filter((u) => u.alive && u.side === s);
function frontOf(side: number) { const a = sideOf(side), f = a.filter((u) => u.d.row === 0); return f.length ? f : a; }
const leaderDown = () => units.some((u) => u.d.leader && u.relieved);
/** Whether Reveille is in this fight at all; a second squad fights without her and her fate is not in play. */
const hasHero = () => units.some((u) => u.d.name === HERO && u.d.side === 0);
const heroAlive = () => !hasHero() || units.some((u) => u.d.name === HERO && u.alive);
const over = () => leaderDown() || !foes().length || !allies().length || !heroAlive() || lockOpen;

function updateUnits(dt: number) {
  const t = clock.time / 1000;
  for (const u of units) {
    if (!u.root.visible) continue;
    u.root.zIndex = u.root.y + (u.busy ? 2 : 0);
    const live = u.alive || u.relieved, ph = t * 2.4 + u.phase, c = u.c;
    const bob = live ? Math.sin(ph) : 0;
    u.flip.y = -u.hover + (u.d.flying ? Math.sin(ph * 0.8) * 6 : 0);
    u.shadow.scale.set(1 - u.hover / 400); u.shadow.alpha = u.flip.alpha;
    c.body.y = bob * 1.5; c.back.y = bob * 2; c.back.rotation = Math.sin(ph * 0.5) * 0.03;
    c.head.y = -104 + Math.sin(ph + 0.5) * 2.5; c.head.rotation = Math.sin(ph * 0.5) * 0.025 + u.nod;
    // whole-body lean from the feet, squash and stretch, recoil; back gear lags the lean
    c.view.rotation = u.lean; c.view.scale.set(1 + u.squash * 0.55, 1 - u.squash); c.view.x = u.kick; u.kick *= Math.exp(-dt / 55);
    c.back.rotation -= u.lean * 0.45;
    // hair lags behind movement, the cheap version of Live2D physics
    const vx = dt > 0 ? ((u.root.x - u.lastX) / dt) * 16 * Math.sign(u.flip.scale.x) : 0; u.lastX = u.root.x;
    u.hairRot += (Math.max(-1.1, Math.min(1.1, vx * 0.05)) - u.hairRot) * 0.14;
    c.hair.y = c.head.y; c.hair.rotation = u.hairRot + Math.sin(ph * 0.75) * 0.05;
    if (!u.busy && live && !u.relieved) c.arm.rotation += (ARM_BASE[u.d.look.weapon] + Math.sin(ph * 0.9) * 0.04 - c.arm.rotation) * Math.min(1, dt / 110);
    const rg = asRigged(c); if (rg && live) blink(rg, dt);
    c.drones.forEach((d, i) => { d.y = -150 - i * 10 + Math.sin(ph * 1.3 + i * 2) * 7; d.rotation = Math.sin(ph + i) * 0.1; });
    if (u.trail && (u.trailT -= dt) <= 0) { u.trailT = 28; ghost(u); }
    if (u.d.flying && u.alive && (u.jetT -= dt) <= 0) {
      u.jetT = 45;
      emit(u.root.x - u.facing * 26 * u.s, u.root.y - u.hover - 50, { n: 1, color: 0xfff3c4, speed: [40, 90], angle: Math.PI / 2, spread: 0.5, life: 320, len: 4, size: 4, add: true });
    }
  }
}

// ---------------------------------------------------------------- effects
interface P { g: Graphics; vx: number; vy: number; grav: number; life: number; max: number; spin: number }
let parts: P[] = [];
interface EmitO { n: number; color: number; speed: [number, number]; angle?: number; spread?: number; life?: number; len?: number; size?: number; grav?: number; add?: boolean; spin?: boolean }
function emit(x: number, y: number, o: EmitO) {
  for (let i = 0; i < o.n; i++) {
    const a = (o.angle ?? 0) + rand(-1, 1) * (o.spread ?? Math.PI), sp = rand(o.speed[0], o.speed[1]);
    const g = new Graphics().rect(-(o.len ?? 12) / 2, -(o.size ?? 3) / 2, o.len ?? 12, o.size ?? 3).fill(o.color);
    if (o.add) g.blendMode = 'add';
    g.position.set(x, y); g.rotation = a; fxL.addChild(g);
    const life = (o.life ?? 380) * rand(0.6, 1.2);
    parts.push({ g, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, grav: o.grav ?? 0, life, max: life, spin: o.spin ? rand(-0.02, 0.02) : 0 });
  }
}
function updateParts(dt: number) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { p.g.destroy(); parts.splice(i, 1); continue; }
    p.vy += (p.grav * dt) / 1000; p.g.x += (p.vx * dt) / 1000; p.g.y += (p.vy * dt) / 1000;
    if (p.spin) p.g.rotation += p.spin * dt; else p.g.rotation = Math.atan2(p.vy, p.vx);
    p.g.alpha = Math.min(1, (p.life / p.max) * 2);
  }
}
const sparks = (x: number, y: number, color: number, n: number, dir = 0) =>
  emit(x, y, { n, color, speed: [200, 720], angle: dir > 0 ? 0 : dir < 0 ? Math.PI : 0, spread: dir ? 1.1 : Math.PI, life: 300, len: 16, size: 3, grav: 500, add: true });

function ghost(u: Unit) {
  const g = makeChibi(u.d).view;
  g.scale.copyFrom(u.flip.scale); g.position.set(u.root.x, u.root.y - u.hover);
  g.tint = u.d.look.accent; g.alpha = 0.55; g.blendMode = 'add'; fxL.addChild(g);
  tween(g, { alpha: 0 }, 230, E.lin).then(() => g.destroy({ children: true }));
}
function fade(g: Container, ms: number, real = false) { return tween(g, { alpha: 0 }, ms, E.lin, real).then(() => g.destroy()); }
function slashArc(x: number, y: number, dir: number, color: number, size = 1) {
  const g = new Graphics();
  g.arc(0, 0, 70, -1.2, 1.2).stroke({ width: 26, color, alpha: 0.55 });
  g.arc(0, 0, 70, -1.0, 1.0).stroke({ width: 8, color: 0xffffff });
  g.blendMode = 'add'; g.position.set(x - dir * 30, y); g.rotation = rand(-0.7, 0.7) + (dir < 0 ? Math.PI : 0); g.scale.set(0.5 * size);
  fxL.addChild(g); tween(g.scale, { x: 1.7 * size, y: 1.7 * size }, 190); fade(g, 210);
}
function line(x1: number, y1: number, x2: number, y2: number, color: number, w: number, ms: number) {
  const g = new Graphics();
  g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: w * 3, color, alpha: 0.35 });
  g.moveTo(x1, y1).lineTo(x2, y2).stroke({ width: w, color: 0xffffff });
  g.blendMode = 'add'; fxL.addChild(g); fade(g, ms);
}
function ring(x: number, y: number, color: number, to = 2.4, ms = 420, squash = 1) {
  const g = new Graphics().circle(0, 0, 40).stroke({ width: 6, color });
  g.blendMode = 'add'; g.position.set(x, y); g.scale.set(0.2, 0.2 * squash); fxL.addChild(g);
  tween(g.scale, { x: to, y: to * squash }, ms); fade(g, ms);
}
// a speech bubble over a unit, rate limited so the fight never turns into a comic strip
let lastBark = -1e9;
function bark(u: Unit, text: string, urgent = false) {
  const now = performance.now(); if (!urgent && now - lastBark < 1800) return; lastBark = now;
  const c = new Container(); c.zIndex = 1e6;
  const t = mkText(text, 15, PAPER, { fontStyle: 'normal', fontWeight: '600', letterSpacing: 1, stroke: undefined, wordWrap: true, wordWrapWidth: 260, align: 'left' }); t.anchor.set(0, 0);
  const w = t.width + 22, h = t.height + 16;
  const g = new Graphics().roundRect(-w / 2, -h, w, h, 6).fill({ color: INK, alpha: 0.85 }).roundRect(-w / 2, -h, w, h, 6).stroke({ width: 1.5, color: u.d.side ? CHOIR : ALLY, alpha: 0.7 }).poly([-5, 0, 5, 0, 0, 7]).fill({ color: INK, alpha: 0.85 });
  t.position.set(-w / 2 + 11, -h + 8); c.addChild(g, t);
  c.position.set(u.root.x, u.root.y - 190 * u.s - u.hover - 36); c.alpha = 0; fxL.addChild(c);
  tween(c, { alpha: 1 }, 120, E.lin, true);
  wait(1300 + text.length * 30, true).then(() => fade(c, 200, true));
}
function floatText(x: number, y: number, s: string, color: number, size: number) {
  const t = mkText(s, size, color); t.position.set(x, y); t.scale.set(1.7); fxL.addChild(t);
  tween(t.scale, { x: 1, y: 1 }, 160, E.back, true);
  tween(t, { y: y - 46 }, 760, E.out, true).then(() => fade(t, 180, true));
}

// overlay pieces
const speedG = new Graphics(), flashG = new Graphics(), barTop = new Graphics(), barBot = new Graphics(), cutL = new Container(), capL = new Container();
const bannerT = mkText('', 26, 0xffffff);
const lockHud = new Container(), lockG = new Graphics(), lockT = mkText('', 16, PAPER, { fontStyle: 'normal', letterSpacing: 3 });
let speedA = 0, speedTarget = 0, bannerTok = 0;
const speedLines = (on: boolean) => { speedTarget = on ? 1 : 0; };
function flash(color: number, a: number, ms: number) { flashG.tint = color; flashG.alpha = a; tween(flashG, { alpha: 0 }, ms, E.out, true); }
function letterbox(on: boolean) { tween(barTop, { y: on ? 0 : -76 }, 220, E.out, true); tween(barBot, { y: on ? H - 76 : H }, 220, E.out, true); }
function banner(u: Unit, skill: string) {
  bannerT.text = `${u.d.name.toUpperCase()}  ·  ${skill}`; bannerT.style.fill = u.side ? CHOIR : ALLY;
  bannerT.alpha = 1; bannerT.x = W / 2 - u.facing * 40; tween(bannerT, { x: W / 2 }, 200, E.out, true);
  const tok = ++bannerTok; wait(1300, true).then(() => { if (tok === bannerTok) tween(bannerT, { alpha: 0 }, 250, E.lin, true); });
}
async function caption(big: string, sub: string, color: number, hold = 1000) {
  const c = new Container(); capL.addChild(c);
  const rule = new Graphics().rect(-W, -46, W * 2, 92).fill({ color: INK, alpha: 0.7 }); rule.position.set(W / 2, H / 2 + 4);
  const a = mkText(big, 84, color, { letterSpacing: 8 }); a.position.set(W / 2, H / 2 - 6); a.scale.set(2.4);
  const b = mkText(sub, 22, PAPER, { fontStyle: 'normal', fontWeight: '600', letterSpacing: 3 }); b.position.set(W / 2, H / 2 + 62);
  c.addChild(rule, a, b); c.alpha = 0;
  tween(c, { alpha: 1 }, 120, E.lin, true);
  await tween(a.scale, { x: 1, y: 1 }, 260, E.out, true);
  await tween(a.scale, { x: 1.06, y: 1.06 }, hold, E.lin, true);
  await tween(c, { alpha: 0 }, 220, E.lin, true); c.destroy({ children: true });
}
async function cutIn(u: Unit, big: string, sub: string) {
  sfx.cut(); clock.scale = 0; speedLines(true);
  const c = new Container(); cutL.addChild(c);
  const acc = u.d.look.accent, shape = [0, 230, W, 150, W, 500, 0, 580];
  const band = new Graphics().poly(shape).fill({ color: 0x06080d, alpha: 0.94 });
  band.poly([0, 222, W, 142, W, 150, 0, 230]).fill(acc).poly([0, 580, W, 500, W, 508, 0, 588]).fill(acc);
  const m = new Graphics().poly(shape).fill(0xffffff);
  const cc = makeChibi(u.d); asRigged(cc)?.setFace('angry'); const ch = cc.view; ch.scale.set(4.2 * u.facing, 4.2); ch.position.set(u.facing > 0 ? -320 : W + 320, 900); ch.mask = m;
  const t1 = mkText(big, 76, 0xffffff, { letterSpacing: 6 }), t2 = mkText(sub, 46, acc, { letterSpacing: 4 });
  const tx = u.facing > 0 ? 830 : 450; t1.position.set(tx + 200, 330); t2.position.set(tx + 240, 410); t1.rotation = t2.rotation = -0.062; t1.alpha = t2.alpha = 0;
  c.addChild(band, m, ch, t1, t2);
  c.pivot.set(W / 2, H / 2); c.position.set(W / 2, H / 2); c.scale.y = 0.02;
  flash(0xffffff, 0.5, 200);
  await tween(c.scale, { y: 1 }, 130, E.out, true);
  const sx = u.facing > 0 ? 300 : W - 300;
  tween(t1, { x: tx, alpha: 1 }, 220, E.out, true); tween(t2, { x: tx + 30, alpha: 1 }, 300, E.out, true);
  await tween(ch, { x: sx }, 240, E.out, true);
  asRigged(cc)?.setFace('mouthOpen');
  await Promise.all([tween(ch, { x: sx + u.facing * 46 }, 760, E.lin, true), tween(t1, { x: tx - 24 }, 760, E.lin, true)]);
  flash(0xffffff, 0.6, 220);
  await tween(c.scale, { y: 0.02 }, 110, E.in, true);
  c.destroy({ children: true }); speedLines(false); clock.scale = 1;
}

// ---------------------------------------------------------------- combat
interface HitO { heavy?: boolean; quiet?: boolean }
async function hit(att: Unit, tgt: Unit, mult: number, o: HitO = {}) {
  if (!tgt.alive) return;
  const crit = !o.quiet && Math.random() < 0.12, blocked = tgt.guard > 0;
  let dmg = (att.d.atk * mult - tgt.armor * 0.4) * rand(0.9, 1.1) * (crit ? 1.5 : 1);
  if (blocked) { dmg *= 0.5; if (!o.quiet) tgt.guard = Math.max(0, tgt.guard - (o.heavy ? 3 : 1)); }
  dmg = Math.max(1, Math.round(dmg));
  tgt.hp = Math.max(0, tgt.hp - dmg); tgt.drawBar();
  const p = tgt.chest, dir = att.root.x < tgt.root.x ? 1 : -1;
  sparks(p.x, p.y, blocked ? 0x9fd8ff : 0xffd27a, o.heavy ? 34 : o.quiet ? 5 : 14, dir);
  if (blocked && !o.quiet) { sfx.guard(); ring(p.x - dir * 30, p.y, 0x9fd8ff, 1.2, 220); } else if (o.heavy) sfx.heavy(); else if (!o.quiet) sfx.hit();
  shake(o.heavy ? 24 : crit ? 15 : o.quiet ? 3 : 8);
  clock.stop = o.heavy ? 160 : crit ? 95 : o.quiet ? 0 : 48;
  if (o.heavy || crit) flash(0xffffff, o.heavy ? 0.75 : 0.35, 180);
  floatText(p.x + rand(-20, 20), p.y - 56 + rand(-10, 10), `${dmg}${crit ? '!' : ''}`, crit ? 0xffe14d : tgt.side ? 0xffffff : 0xff9aa5, o.heavy ? 50 : crit ? 42 : o.quiet ? 22 : 32);
  tgt.flip.tint = 0xff7070; wait(100, true).then(() => { tgt.flip.tint = tgt.restTint; });
  tgt.root.x += dir * (o.quiet ? 3 : o.heavy ? 22 : 12); flinch(tgt, dir, o.heavy ? 1.4 : o.quiet ? 0.35 : crit ? 1.15 : 0.8);
  // a blow from her own side knocks the Hymn out of a charmed Vigil
  if (tgt.charmed && att.d.side === tgt.d.side && tgt.hp > 0) setCharmed(tgt, false);
  if (blocked && tgt.guard <= 0 && !tgt.broken) await shatter(tgt);
  if (tgt.hp <= 0) await kill(tgt);
}
async function shatter(u: Unit) {
  u.broken = true; u.c.arm.visible = false; u.drawBar();
  bark(u, u.d.side ? pick(BARKS.shatter) : u.d.name === 'Palisade' ? pick(BARKS.doorAjar) : 'Guard is down.');
  const p = u.chest; sfx.shatter(); clock.stop = 220; flash(0xcfeaff, 0.6, 260); shake(20);
  emit(p.x + u.facing * 30, p.y, { n: 30, color: u.d.look.trim, speed: [150, 620], life: 900, len: 16, size: 12, grav: 900, spin: true });
  emit(p.x + u.facing * 30, p.y, { n: 16, color: 0xcfeaff, speed: [200, 700], life: 500, len: 20, size: 3, grav: 300, add: true });
  ring(p.x, p.y, 0xcfeaff, 2.8, 380);
  floatText(p.x, p.y - 110, 'GUARD BREAK', 0x9fd8ff, 38);
  await wait(320, true);
}
async function kill(u: Unit) {
  if (u.d.side === 0 && LAST_WORDS[u.d.name]) bark(u, LAST_WORDS[u.d.name], true);
  u.alive = false; u.charmed = 0; u.bar.visible = false; u.label.visible = false;
  const p = u.chest; letterbox(true); clock.scale = 0.1; speedLines(false);
  camTo(p.x, p.y - 10, 1.6, 240, E.out);
  await wait(640, true);
  clock.scale = 1;
  if (u.d.leader && u.d.side === 1) {
    u.relieved = true; sfx.relieved(); flash(0xfff3c4, 0.7, 600);
    const hy = u.root.y - 148 * u.s;
    emit(u.root.x, hy, { n: 22, color: 0xffe9a8, speed: [80, 420], life: 900, len: 12, size: 5, grav: 600, spin: true, add: true });
    ring(u.root.x, hy, 0xffe9a8, 3, 600, 0.3);
    u.flip.tint = 0xc4cbdb; tween(u.c.arm, { rotation: 1.25 }, 500, E.io); tween(u.flip.scale, { y: u.s * 0.9 }, 500, E.io); tween(u.c.head, { rotation: 0.22 }, 500, E.io);
    for (let i = 0; i < 6; i++) wait(i * 110, true).then(() => emit(u.root.x + rand(-40, 40), u.root.y - rand(10, 120), { n: 4, color: 0xffffff, speed: [30, 110], angle: -Math.PI / 2, spread: 0.3, life: 1100, len: 4, size: 4, add: true }));
    await caption('LAST POST', `${u.d.name}, your watch is ended.`, 0xfff3c4, 1300);
  } else {
    sfx.heavy(); flash(0xffffff, 0.55, 260); shake(22);
    sparks(p.x, p.y, 0xffb347, 40); emit(p.x, p.y, { n: 14, color: u.d.look.armor, speed: [100, 480], life: 900, len: 12, size: 9, grav: 900, spin: true });
    ring(p.x, p.y, 0xffb347, 3, 420);
    tween(u.flip, { alpha: 0 }, 320, E.lin, true); tween(u.flip.scale, { y: u.s * 0.6 }, 320, E.in, true);
    if (u.d.side === 0) { sfx.lost(); await caption('SIGNAL LOST', `${u.d.name} will not return.`, LOST, 1200); } else await wait(380, true);
    u.root.visible = false;
  }
  letterbox(false); await camTo(W / 2, H / 2, 1, 320);
}
async function cover(tgt: Unit): Promise<Unit> {
  const b = units.find((u) => u.alive && u !== tgt && u.side === tgt.side && u.d.cls === 'Bulwark' && u.guard > 0 && !u.covered && (tgt.d.row === 1 || tgt.hp / tgt.d.hp < 0.45));
  if (!b) return tgt;
  b.covered = true; b.trail = true; sfx.dash();
  await tween(b.root, { x: tgt.root.x + tgt.facing * 54, y: tgt.root.y + 6 }, 130, E.out);
  b.trail = false; floatText(b.root.x, b.root.y - 190, 'COVER', 0x9fd8ff, 26);
  return b;
}
async function settle() {
  speedLines(false);
  await Promise.all(units.filter((u) => u.root.visible).map((u) => {
    u.trail = false; u.busy = false; if (!u.relieved) u.flip.scale.x = u.facing * u.s;
    return Promise.all([tween(u.root, { x: u.home.x, y: u.home.y }, 240, E.io), tween(u, { hover: u.homeHover, lean: 0, squash: 0, nod: 0 }, 240, E.io)]);
  }));
}

/** Tween the unit's secondary pose. settle() brings every unit back to neutral. */
const pose = (u: Unit, p: { lean?: number; squash?: number; nod?: number }, ms: number, e = E.out) => tween(u, p as Record<string, number>, ms, e);
const flinch = (u: Unit, dir: number, k: number) => {
  // away from the attacker: dir is the push direction on screen, facing turns it into the unit's own frame
  const f = dir * u.facing; u.lean = f * 0.28 * k; u.nod = f * 0.22 * k; u.squash = 0.07 * k; u.kick = -f * 6 * k;
  tween(u, { lean: 0, nod: 0, squash: 0 }, 300, E.out);
};

async function melee(att: Unit, tgt0: Unit, skill: string, mult: number) {
  banner(att, skill); att.busy = true;
  const tgt = await cover(tgt0);
  camTo((att.root.x + tgt.root.x) / 2, 350, 1.14, 220);
  await Promise.all([tween(att.root, { x: att.root.x - att.facing * 28 }, 150), tween(att.c.arm, { rotation: -1.9 }, 150), pose(att, { lean: -0.24, squash: 0.1, nod: -0.14 }, 150)]);
  speedLines(true); sfx.dash(); att.trail = true;
  await Promise.all([tween(att.root, { x: tgt.root.x - att.facing * 96, y: tgt.root.y }, 115, E.in), pose(att, { lean: 0.4, squash: -0.1, nod: 0.05 }, 115, E.in)]);
  att.trail = false; speedLines(false); sfx.slash();
  slashArc(tgt.chest.x, tgt.chest.y, att.facing, att.d.look.accent); tween(att.c.arm, { rotation: 0.85 }, 70); pose(att, { lean: 0.22, squash: 0.08, nod: 0.2 }, 70); att.kick = 8;
  await hit(att, tgt, mult);
  await wait(230); await settle(); camTo(W / 2, H / 2, 1, 260);
}
async function dive(att: Unit, tgt0: Unit, skill: string) {
  banner(att, skill); att.busy = true;
  const tgt = await cover(tgt0);
  camTo(W / 2, 320, 0.94, 240);
  await pose(att, { squash: 0.14, lean: -0.12, nod: -0.1 }, 110);
  await Promise.all([tween(att, { hover: 230 }, 260, E.out), tween(att.c.arm, { rotation: 0.6 }, 200), tween(att.root, { x: att.root.x - att.facing * 40 }, 260), pose(att, { squash: -0.12, lean: 0.1, nod: 0.1 }, 260)]);
  await wait(90);
  speedLines(true); sfx.dash(); att.trail = true; camTo(tgt.root.x, 360, 1.18, 150, E.in);
  await Promise.all([tween(att.root, { x: tgt.root.x - att.facing * 110, y: tgt.root.y }, 150, E.in), tween(att, { hover: tgt.hover + 6 }, 150, E.in), pose(att, { lean: 0.45, squash: -0.14 }, 150, E.in)]);
  att.trail = false; speedLines(false); sfx.slash();
  ring(tgt.root.x, tgt.root.y, 0xffe9a8, 2.6, 380, 0.3); pose(att, { lean: 0.18, squash: 0.16, nod: 0.22 }, 120);
  await hit(att, tgt, 1.12);
  await wait(230); await settle(); camTo(W / 2, H / 2, 1, 260);
}
async function gatling(att: Unit, skill: string) {
  if (att.d.name === 'Tattoo' && Math.random() < 0.35) bark(att, pick(BARKS.gatling));
  banner(att, skill); att.busy = true;
  camTo(W / 2 + att.facing * 110, 360, 1.1, 260); tween(att.c.arm, { rotation: -0.04 }, 120); pose(att, { lean: -0.16, squash: 0.06, nod: -0.06 }, 160);
  await wait(160);
  for (let i = 0; i < 8; i++) {
    const ts = frontOf(1 - att.side); if (!ts.length || over()) break;
    const t = pick(ts), mx = att.root.x + att.facing * 86, my = att.root.y - 44;
    sfx.shot(); line(mx, my, t.chest.x + rand(-12, 12), t.chest.y + rand(-22, 22), 0xffe9a0, 3, 90);
    emit(mx, my, { n: 3, color: 0xffe9a0, speed: [150, 420], angle: att.facing > 0 ? 0 : Math.PI, spread: 0.6, life: 110, len: 20, size: 5, add: true });
    emit(att.root.x + att.facing * 10, my, { n: 1, color: 0xd9b96a, speed: [160, 300], angle: att.facing > 0 ? -2.2 : -0.9, spread: 0.3, life: 700, len: 8, size: 4, grav: 1100, spin: true });
    att.root.x = att.home.x - att.facing * rand(3, 8); att.kick = -9; att.nod = -0.06 - Math.random() * 0.06;
    await hit(att, t, 0.34, { quiet: true });
    await wait(58);
  }
  await wait(160); await settle(); camTo(W / 2, H / 2, 1, 260);
}
async function repair(att: Unit, tgt: Unit) {
  banner(att, 'Field Repair'); att.busy = true;
  camTo((att.root.x + tgt.root.x) / 2, 370, 1.16, 240); tween(att.c.arm, { rotation: -0.9 }, 160); pose(att, { lean: 0.14, nod: 0.14 }, 220);
  await wait(220); sfx.heal(); if (att.d.name === 'Taps') bark(att, pick(BARKS.heal));
  const p = tgt.chest;
  line(att.root.x - 46 * att.facing, att.root.y - 150, p.x, p.y, REPAIR, 4, 380);
  ring(p.x, tgt.root.y - 6, REPAIR, 2, 480, 0.3);
  emit(p.x, tgt.root.y - 20, { n: 16, color: REPAIR, speed: [40, 150], angle: -Math.PI / 2, spread: 0.5, life: 800, len: 5, size: 5, add: true });
  const amt = Math.min(tgt.d.hp - tgt.hp, Math.round(rand(36, 46)));
  tgt.hp += amt; tgt.drawBar(); floatText(p.x, p.y - 60, `+${amt}`, REPAIR, 34);
  await wait(520); await settle(); camTo(W / 2, H / 2, 1, 260);
}
async function bolt(att: Unit, tgt0: Unit, skill: string, color: number, mult: number) {
  banner(att, skill); att.busy = true;
  const tgt = await cover(tgt0);
  camTo((att.root.x + tgt.root.x) / 2, 360, 1.08, 220); tween(att.c.arm, { rotation: -0.5 }, 160); pose(att, { lean: -0.1, squash: 0.04, nod: -0.08 }, 160);
  await wait(240); sfx.beam(); pose(att, { lean: 0.18, squash: -0.03, nod: 0.12 }, 90); att.kick = 6;
  const from = att.d.look.weapon === 'drone' ? { x: att.root.x + 34 * att.facing, y: att.root.y - 165 } : { x: att.root.x + att.facing * 14, y: att.root.y - 140 * att.s };
  line(from.x, from.y, tgt.chest.x, tgt.chest.y, color, 6, 240); ring(from.x, from.y, color, 1, 240);
  await hit(att, tgt, mult);
  await wait(240); await settle(); camTo(W / 2, H / 2, 1, 260);
}
async function hymn(att: Unit) {
  if (Math.random() < 0.5) bark(att, pick(BARKS.hymn));
  banner(att, 'Hymn of Stillness'); att.busy = true; letterbox(true);
  const hx = att.root.x, hy = att.root.y - 148 * att.s;
  await Promise.all([camTo(hx - 60, hy + 60, 1.45, 320), tween(att.c.arm, { rotation: -0.55 }, 300), pose(att, { lean: -0.1, nod: -0.18, squash: -0.03 }, 300)]);
  sfx.beam();
  for (let i = 0; i < 3; i++) { ring(hx, hy, 0xffe9a8, 3 + i, 700, 0.35); await wait(130); }
  flash(0xfff3c4, 0.4, 300);
  await camTo(W / 2, H / 2, 0.93, 260, E.out);
  for (const t of sideOf(1 - att.side)) {
    if (!t.alive) continue;
    sfx.beam(); line(hx + att.facing * 14, hy, t.chest.x, t.chest.y, 0xffe9a8, 9, 300);
    await hit(att, t, 0.62);
    if (over()) break; await wait(120);
  }
  letterbox(false); await wait(200); await settle(); camTo(W / 2, H / 2, 1, 260);
}
async function daybreak(att: Unit) {
  banner(att, 'Reveille Call: Daybreak'); att.busy = true;
  bark(att, pick(BARKS.daybreak)); sfx.daybreak(); await cutIn(att, 'REVEILLE CALL', 'DAYBREAK');
  letterbox(true);
  const choose = () => { const f = frontOf(1); return f.find((u) => u.guard > 0) ?? f.sort((a, b) => a.hp - b.hp)[0]; };
  let tgt = choose();
  for (let i = 0; i < 3 && tgt; i++) {
    const far = i % 2 === 0 ? 1 : -1;
    camTo(tgt.root.x, 350, 1.22 + i * 0.05, 140, E.out);
    att.c.arm.rotation = -1.9; att.trail = true; sfx.dash(); speedLines(true); att.lean = -0.2; att.squash = -0.1;
    await tween(att.root, { x: tgt.root.x + far * 104, y: tgt.root.y + (i - 1) * 8 }, 95, E.in);
    att.flip.scale.x = -far * att.s; sfx.slash();
    slashArc(tgt.chest.x, tgt.chest.y, far, att.d.look.accent, 1.15); tween(att.c.arm, { rotation: 0.85 }, 60); pose(att, { lean: 0.3, squash: 0.08, nod: 0.2 }, 60); att.kick = 8;
    await hit(att, tgt, 0.55);
    await wait(80);
    if (!tgt.alive) tgt = over() ? undefined! : choose();
  }
  att.trail = false; speedLines(false);
  if (tgt && !over()) {
    att.flip.scale.x = att.s;
    await Promise.all([tween(att.root, { x: tgt.root.x - 100, y: tgt.root.y }, 150, E.out), tween(att, { hover: 190 }, 190, E.out), tween(att.c.arm, { rotation: -2.3 }, 150), camTo(tgt.root.x - 30, 300, 1.38, 190, E.out)]);
    // wing gatlings rake the target on the way up
    for (let i = 0; i < 6; i++) { sfx.shot(); line(att.root.x - 70, att.root.y - att.hover - 110, tgt.chest.x + rand(-16, 16), tgt.chest.y + rand(-24, 24), 0xff8fb0, 3, 90); await hit(att, tgt, 0.2, { quiet: true }); await wait(45); if (!tgt.alive) break; }
    if (tgt.alive) {
      speedLines(true); sfx.dash(); att.trail = true;
      await Promise.all([tween(att, { hover: tgt.hover }, 85, E.in), tween(att.c.arm, { rotation: 1.0 }, 85, E.in)]);
      att.trail = false; speedLines(false); sfx.slash();
      slashArc(tgt.chest.x, tgt.chest.y, 1, att.d.look.accent, 2); ring(tgt.root.x, tgt.root.y, 0xff8fb0, 4, 500, 0.3);
      emit(tgt.root.x, tgt.root.y, { n: 18, color: 0x7fb8c4, speed: [200, 600], angle: -Math.PI / 2, spread: 1.1, life: 700, len: 10, size: 5, grav: 1200 });
      await hit(att, tgt, 1.75, { heavy: true });
    }
  }
  letterbox(false); await wait(260); await settle(); camTo(W / 2, H / 2, 1, 280);
}

// ---- the Hymn as a charm (mission 3)
function setCharmed(u: Unit, on: boolean) {
  if (u.d.side === 0 && u.alive) bark(u, pick(on ? BARKS.charmed : BARKS.freed), true);
  u.charmed = on ? 2 : 0; u.flip.tint = u.restTint; u.drawBar();
  if (!on) floatText(u.chest.x, u.chest.y - 80, 'HYMN BROKEN', ALLY, 30);
}
async function charm(att: Unit) {
  const cands = units.filter((u) => u.alive && u.d.side !== att.d.side && !u.charmed && u.d.name !== HERO);
  if (!cands.length) return hymn(att);
  const t = pick(cands);
  banner(att, 'Litany of Stillness'); att.busy = true; letterbox(true);
  const hx = att.root.x, hy = att.root.y - 148 * att.s;
  await Promise.all([camTo(hx - 60, hy + 60, 1.45, 320), tween(att.c.arm, { rotation: -0.55 }, 300), pose(att, { lean: -0.1, nod: -0.18, squash: -0.03 }, 300)]);
  sfx.beam();
  for (let i = 0; i < 3; i++) { ring(hx, hy, 0xffe9a8, 3 + i, 700, 0.35); await wait(130); }
  await camTo((hx + t.root.x) / 2, 380, 1.1, 260, E.out);
  sfx.beam(); line(hx + att.facing * 14, hy, t.chest.x, t.chest.y, 0xffe9a8, 9, 500);
  for (let i = 0; i < 3; i++) { ring(t.root.x, t.root.y - 148 * t.s, 0xffe9a8, 1.6, 500, 0.3); await wait(120); }
  setCharmed(t, true); clock.stop = 120; flash(0xfff3c4, 0.5, 300); sfx.cut();
  floatText(t.chest.x, t.chest.y - 90, 'THE HYMN TAKES HOLD', CHOIR, 30);
  await wait(500); letterbox(false); await settle(); camTo(W / 2, H / 2, 1, 260);
}

// ---- the sealed lock (mission 2)
const LOCK = { x: 70, y: 600 };
let lockProp: Graphics | null = null;
function drawLockProp(open: boolean) {
  if (!lockProp) { lockProp = new Graphics(); lockProp.position.set(LOCK.x, LOCK.y); propL.addChild(lockProp); }
  const g = lockProp.clear(), col = 0x0d1a24, edge = 0x25384a;
  g.rect(-60, -230, 22, 240).fill(col).rect(38, -230, 22, 240).fill(col);
  g.rect(-60, -230, 22, 240).stroke({ width: 2, color: edge }).rect(38, -230, 22, 240).stroke({ width: 2, color: edge });
  g.rect(-62, -244, 124, 16).fill(col).stroke({ width: 2, color: edge });
  if (open) { g.rect(-38, -228, 20, 228).fill({ color: 0x10273a, alpha: 0.9 }).rect(18, -228, 20, 228).fill({ color: 0x10273a, alpha: 0.9 }); }
  else { g.rect(-38, -228, 76, 228).fill(0x152230); for (let y = -210; y < -20; y += 34) g.rect(-38, y, 76, 3).fill(0x0b141c); }
  g.circle(0, -200, 7).fill(open ? ALLY : 0xffb347).circle(0, -200, 14).fill({ color: open ? ALLY : 0xffb347, alpha: 0.25 });
}
function drawLockHud() {
  if (!scenario.lock) { lockHud.visible = false; return; }
  const need = scenario.lock.need, k = Math.min(1, lockProgress / need), w = 320;
  lockHud.visible = true;
  lockG.clear().roundRect(-w / 2, -8, w, 16, 4).fill({ color: INK, alpha: 0.75 }).roundRect(-w / 2, -8, w, 16, 4).stroke({ width: 2, color: 0x4c5a6e });
  if (k > 0) lockG.roundRect(-w / 2 + 3, -5, (w - 6) * k, 10, 3).fill(lockOpen ? ALLY : REPAIR);
  lockT.text = lockOpen ? 'LOCK OPEN' : `LOCK OVERRIDE  ${lockProgress} / ${need}`;
}
const repairer = () => allies().find((u) => u.d.cls === 'Tender') ?? allies().find((u) => u.d.name === HERO);
async function workLock(att: Unit) {
  banner(att, 'Lock Override'); att.busy = true;
  camTo((att.root.x + LOCK.x) / 2 + 60, 430, 1.2, 240);
  att.flip.scale.x = -att.facing * att.s;
  tween(att.c.arm, { rotation: -0.6 }, 160); pose(att, { lean: 0.1, nod: 0.12 }, 200);
  await wait(220); sfx.heal();
  const from = att.d.look.weapon === 'drone' ? { x: att.root.x - 34, y: att.root.y - 165 } : { x: att.root.x - 14, y: att.root.y - 140 * att.s };
  line(from.x, from.y, LOCK.x, LOCK.y - 200, REPAIR, 4, 460);
  emit(LOCK.x, LOCK.y - 200, { n: 14, color: REPAIR, speed: [60, 220], life: 600, len: 5, size: 4, add: true });
  ring(LOCK.x, LOCK.y - 200, REPAIR, 1.4, 400);
  lockProgress++; drawLockHud();
  floatText(LOCK.x + 60, LOCK.y - 250, `OVERRIDE ${lockProgress}/${scenario.lock!.need}`, REPAIR, 30);
  await wait(520); await settle(); camTo(W / 2, H / 2, 1, 260);
  if (lockProgress >= scenario.lock!.need) await openLock();
}
async function openLock() {
  lockOpen = true; letterbox(true); drawLockHud();
  await camTo(LOCK.x + 120, 470, 1.3, 400);
  sfx.shatter(); flash(0x9fd8ff, 0.7, 400); shake(26); drawLockProp(true);
  ring(LOCK.x, LOCK.y - 120, ALLY, 4, 700, 0.5);
  emit(LOCK.x, LOCK.y - 60, { n: 40, color: 0x9fd8ff, speed: [200, 700], angle: 0, spread: 0.6, life: 900, len: 14, size: 4, grav: 400, add: true });
  await wait(500, true);
  camTo(W / 2, H / 2, 1, 400);
  const swept = foes();
  for (const f of swept) {
    f.alive = false; f.bar.visible = false; f.label.visible = false;
    tween(f.root, { x: f.root.x + 760, y: f.root.y + 60 }, 800, E.in); tween(f.flip, { alpha: 0, rotation: 1.1 }, 800, E.lin);
  }
  await caption('LOCK OPEN', 'The drydock floods. The ambush is swept out to sea.', ALLY, 1200);
  swept.forEach((f) => { f.root.visible = false; });
  letterbox(false);
}

// ---- waves
async function spawnWave(w: Wave) {
  letterbox(true); sfx.dash();
  const fresh = w.enemies.map((d) => new Unit(d)); units.push(...fresh);
  for (const u of fresh) { u.root.x = u.home.x + 560; u.hover = u.homeHover + (u.d.flying ? 160 : 0); u.trail = true; }
  camTo(W / 2 + 200, 420, 1.1, 300);
  await Promise.all(fresh.map((u, i) => wait(i * 120, true).then(() => Promise.all([tween(u.root, { x: u.home.x }, 520, E.out), tween(u, { hover: u.homeHover }, 520, E.out)]))));
  fresh.forEach((u) => { u.trail = false; ring(u.root.x, u.root.y, 0xffe9a8, 1.6, 380, 0.3); });
  await caption(w.big, w.sub, CHOIR, 800);
  letterbox(false); await camTo(W / 2, H / 2, 1, 300);
}

async function act(u: Unit) {
  const enemySide = 1 - u.side, front = frontOf(enemySide);
  if (!front.length) return;
  if (scenario.lock && !lockOpen && u.side === 0 && u === repairer()) return workLock(u);
  switch (u.d.cls) {
    case 'Vanguard': if (++u.charge >= 2) { u.charge = 0; return daybreak(u); } return melee(u, pick(front), 'Rising Cut', 1.0);
    case 'Bulwark': return melee(u, pick(front), u.d.side ? 'Ward Bash' : 'Shield Bash', 0.9);
    case 'Gunner': return gatling(u, 'Drumfire');
    case 'Tender': {
      const w = sideOf(u.side).sort((a, b) => a.hp / a.d.hp - b.hp / b.d.hp)[0];
      return w.hp / w.d.hp < 0.7 ? repair(u, w) : bolt(u, pick(front), 'Drone Spark', REPAIR, 0.95);
    }
    case 'Blade': return melee(u, pick(front), 'Unison Cut', 1.0);
    case 'Lance': { const all = sideOf(enemySide), back = all.filter((t) => t.d.row === 1); return dive(u, pick(back.length ? back : all), 'Descant Dive'); }
    case 'Cantor': {
      ++u.charge;
      // a charmer opens with the charm, then verse, hymn, charm again, ...
      if (u.d.charmer) return u.charge % 3 === 1 ? charm(u) : u.charge % 3 === 2 ? bolt(u, pick(front), 'Verse', 0xffe9a8, 1.0) : hymn(u);
      return u.charge % 2 === 1 ? hymn(u) : bolt(u, pick(front), 'Verse', 0xffe9a8, 1.0);
    }
  }
}

// ---------------------------------------------------------------- the fight
export interface BattleResult {
  won: boolean;
  /** Squad HP by name after the fight (0 for the fallen). */
  hp: Record<string, number>;
  lost: string[];
  /** The enemy leader, relieved and ready to join. */
  recruited?: Def;
  heroDown: boolean;
}
async function script(sc: Scenario): Promise<BattleResult> {
  cam.x = 960; cam.y = 400; cam.zoom = 1.35; letterbox(true);
  const loc = mkText(sc.loc, 22, PAPER, { fontStyle: 'normal', fontWeight: '600', letterSpacing: 3 });
  loc.position.set(W / 2, H - 38); capL.addChild(loc);
  await wait(500, true);
  await camTo(330, 400, 1.35, 1900, E.io);
  await wait(250, true);
  fade(loc, 250, true); letterbox(false);
  await camTo(W / 2, H / 2, 1, 420);
  await caption(`MISSION ${sc.id + 1}`, sc.name, 0xffffff, 700);
  await caption('ENGAGE', sc.engage, 0xffffff, 520);
  const spawned = new Set<Wave>();
  for (let round = 1; round <= sc.maxRounds && !over(); round++) {
    units.forEach((u) => { u.covered = false; });
    const order = units.filter((u) => u.alive).map((u) => ({ u, k: u.d.spd + rand(0, 6) })).sort((a, b) => b.k - a.k);
    for (const { u } of order) {
      if (over()) break; if (!u.alive) continue;
      await act(u);
      if (u.charmed && u.alive && --u.charmed <= 0) setCharmed(u, false);
      await wait(240, true);
      for (const w of sc.waves ?? []) {
        if (spawned.has(w) || over()) continue;
        if ((w.atLock != null && lockProgress >= w.atLock) || (w.atRound != null && round >= w.atRound)) { spawned.add(w); await spawnWave(w); }
      }
    }
  }
  return finish(sc);
}
async function finish(sc: Scenario): Promise<BattleResult> {
  units.forEach((u) => { if (u.charmed) { u.charmed = 0; u.flip.tint = u.restTint; u.drawBar(); } });
  const hero = heroAlive();
  const won = hero && (leaderDown() || !foes().length || lockOpen);
  if (won && leaderDown() && foes().length) {
    for (const u of foes()) { u.flip.tint = 0xc4cbdb; tween(u.c.arm, { rotation: 1.1 }, 500, E.io); u.busy = true; ring(u.root.x, u.root.y - 148 * u.s, 0xffe9a8, 2, 600, 0.3); }
    await caption('HYMN BROKEN', 'The Choir stands down.', 0xfff3c4, 900);
  }
  const lost = units.filter((u) => u.d.side === 0 && !u.alive).map((u) => u.d.name);
  const recruited = won ? units.find((u) => u.d.leader && u.relieved)?.d : undefined;
  const hp: Record<string, number> = {};
  for (const u of units) if (u.d.side === 0) hp[u.d.name] = u.alive ? u.hp : 0;
  const lines = won
    ? [recruited ? `${recruited.name}'s watch is ended. She joins the roster.` : sc.lock && !lockOpen ? 'The ambush is destroyed before the lock opens.' : sc.winText, lost.length ? `Lost for good: ${lost.join(', ')}` : 'No Vigils lost.']
    : hero ? [sc.patrol != null ? 'The squad withdraws. The patrol is still out there.' : 'The squad withdraws. The site is still held.', lost.length ? `Lost for good: ${lost.join(', ')}` : 'No Vigils lost.'] : ['Reveille squad has gone silent.'];
  const wiped = hero && !allies().length;
  if (wiped) lines.splice(0, 1, 'The squad has gone silent. Reveille fights on elsewhere.');
  await showResult(won ? 'VICTORY' : !hero ? 'DEFEAT' : wiped ? 'SQUAD LOST' : 'WITHDRAWN', lines, won ? ALLY : hero && !wiped ? CHOIR : LOST);
  return { won, hp, lost, recruited, heroDown: !hero };
}

// ---------------------------------------------------------------- result screen and lifecycle
const resultL = new Container();
function showResult(title: string, lines: string[], color: number): Promise<void> {
  resultL.removeChildren().forEach((c) => c.destroy({ children: true }));
  const dim = new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.6 });
  const t = mkText(title, 110, color, { letterSpacing: 12 }); t.position.set(W / 2, 250);
  resultL.addChild(dim, t);
  lines.forEach((s, i) => { const l = mkText(s, 26, PAPER, { fontStyle: 'normal', fontWeight: '600', letterSpacing: 2 }); l.position.set(W / 2, 350 + i * 40); resultL.addChild(l); });
  return new Promise((res) => {
    resultL.addChild(mkButton('CONTINUE', W / 2, 500, 280, 64, () => res(), true).c);
    resultL.visible = true; resultL.alpha = 0; tween(resultL, { alpha: 1 }, 400, E.lin, true);
  });
}
function cleanup() {
  clearTweens(); clock.scale = 1; clock.stop = 0; shakeAmp = 0; speedTarget = speedA = 0;
  parts.forEach((p) => p.g.destroy()); parts = [];
  for (const l of [unitL, fxL, cutL, capL, propL]) l.removeChildren().forEach((c) => c.destroy({ children: true }));
  lockProp = null; lockProgress = 0; lockOpen = false;
  resultL.visible = false; flashG.alpha = 0; bannerT.alpha = 0; barTop.y = -76; barBot.y = H; lockHud.visible = false;
  cam.x = W / 2; cam.y = H / 2; cam.zoom = 1; units = [];
}

let current: { sc: Scenario; squad: SquadMember[]; res: (r: BattleResult) => void } | null = null;
function start() {
  cleanup();
  const { sc, squad } = current!; scenario = sc; paintScene(sc.bg);
  units = [...squad.map((m) => new Unit(m.def, m.hp)), ...sc.enemies.map((d) => new Unit(d))];
  if (sc.lock) { drawLockProp(false); drawLockHud(); }
  const mine = current;
  script(sc).then((r) => { if (current === mine) { current = null; cleanup(); battleRoot.visible = false; mine!.res(r); } });
}
/** Play one scenario. Resolves once the player taps CONTINUE on the result screen. */
export function runBattle(sc: Scenario, squad: SquadMember[]): Promise<BattleResult> {
  return new Promise((res) => { current = { sc, squad, res }; battleRoot.visible = true; start(); });
}
/** Replay the current fight from the top; dropping every tween strands the running script. */
export function restartBattle() { if (current) start(); }
export const battleActive = () => current !== null;

// ---------------------------------------------------------------- scenery
let shimmer: Graphics, shimmerColor = 0xf6c58c;
const procFar = new Container(), procGround = new Container(), paintFar = new Container(), paintGround = new Container();
const SHIMMER: Record<string, number> = { slipway: 0xf6c58c, quay: 0xf6c58c, drydock: 0x9fc8e8, factory: 0xe8f0c8 };
/** Put the scenario's painting behind the fight: the far part parallaxes (see updateScene), the floor
 *  moves with the units. Falls back to the drawn harbour when the painting did not load. */
function paintScene(name: string) {
  const b = backdrop(name);
  paintFar.removeChildren().forEach((c) => c.destroy()); paintGround.removeChildren().forEach((c) => c.destroy());
  procFar.visible = procGround.visible = !b; paintFar.visible = paintGround.visible = !!b;
  shimmerColor = SHIMMER[name] ?? 0xf6c58c;
  if (!b) return;
  // the far layer is 2680 wide like the drawn sky, its horizon on the units' ground line (y 440)
  const SW = 2680, s = SW / b.w, far = new Sprite(b.far), floor = new Sprite(b.floor);
  far.scale.set(s); far.position.set(-700, 440 - b.h * b.horizon * s);
  floor.scale.set(s); floor.position.set(-700, 440);
  // a dark pool under the lower lane so the nearer figures stand on something
  const tint = new Graphics().rect(-700, 700, SW, 600).fill({ color: 0x05080d, alpha: 0.35 });
  paintFar.addChild(far); paintGround.addChild(floor, tint);
}
function buildScene() {
  const cv = document.createElement('canvas'); cv.width = 8; cv.height = 256;
  const cx = cv.getContext('2d')!, gr = cx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#060b16'); gr.addColorStop(0.5, '#10293a'); gr.addColorStop(0.82, '#3b6d74'); gr.addColorStop(0.95, '#d99a6c'); gr.addColorStop(1, '#f6c58c');
  cx.fillStyle = gr; cx.fillRect(0, 0, 8, 256);
  const sky = new Sprite(Texture.from(cv)); sky.position.set(-700, -500); sky.width = 2680; sky.height = 940;
  const sun = new Graphics().circle(0, 0, 150).fill({ color: 0xf6c58c, alpha: 0.18 }).circle(0, 0, 90).fill({ color: 0xffe2b8, alpha: 0.3 }).circle(0, 0, 54).fill(0xfff1d6);
  sun.position.set(860, 408);
  const far = new Graphics(), SIL = 0x0b1a25, SIL2 = 0x132b38;
  const crane = (x: number, h: number, flip: number, col: number) => {
    far.rect(x - 9, 440 - h, 18, h).fill(col).rect(x - 26, 432, 52, 10).fill(col);
    far.poly([x, 440 - h, x + flip * 210, 440 - h - 26, x + flip * 210, 440 - h - 14, x, 440 - h + 20]).fill(col);
    far.poly([x, 440 - h - 40, x - flip * 70, 440 - h + 6, x, 440 - h + 10]).fill(col);
    far.rect(x + flip * 170, 440 - h - 16, 3, 110).fill(col).rect(x + flip * 162, 440 - h + 92, 19, 12).fill(col);
    for (let y = 440 - h + 30; y < 430; y += 36) far.moveTo(x - 9, y).lineTo(x + 9, y + 30).stroke({ width: 2, color: 0x1d3d4d });
  };
  crane(-120, 300, 1, SIL2); crane(420, 380, -1, SIL2); crane(1180, 330, -1, SIL2); crane(1560, 260, 1, SIL2);
  far.poly([560, 440, 610, 300, 1010, 250, 1090, 285, 1130, 440]).fill(SIL);        // listing hull
  far.poly([700, 290, 720, 215, 800, 205, 815, 277]).fill(SIL).rect(748, 150, 12, 60).fill(SIL);
  for (let i = 0; i < 9; i++) far.rect(650 + i * 46, 330 + i * -3, 12, 8).fill({ color: 0xf6c58c, alpha: 0.12 });
  crane(140, 240, 1, SIL); crane(940, 200, 1, SIL);
  procFar.addChild(sky, sun, far); bgFar.addChild(procFar, paintFar);

  const g = new Graphics();
  g.rect(-700, 438, 2680, 800).fill(0x0a1c26);
  g.rect(-700, 438, 2680, 5).fill({ color: 0xf6c58c, alpha: 0.4 });
  g.poly([760, 440, 960, 440, 1160, 1000, 420, 1000]).fill({ color: 0xf6c58c, alpha: 0.07 });
  for (let i = 0; i < 9; i++) { const y = 452 + i * i * 4.2; g.rect(-700, y, 2680, 2).fill({ color: 0x050d13, alpha: 0.5 }); }
  for (let i = -6; i <= 16; i++) g.moveTo(640 + (i - 5) * 70, 440).lineTo(640 + (i - 5) * 300, 1000).stroke({ width: 2, color: 0x050d13, alpha: 0.35 });
  shimmer = new Graphics(); shimmer.blendMode = 'add';
  procGround.addChild(g); ground.addChild(procGround, paintGround, shimmer);
}
function updateScene() {
  bgFar.x = (cam.x - W / 2) * 0.55; bgFar.y = (cam.y - H / 2) * 0.4;
  const t = performance.now() / 1000; shimmer.clear();
  for (let i = 0; i < 26; i++) {
    const y = 446 + ((i * 37) % 250), x = 700 + Math.sin(i * 12.9) * 620 + Math.sin(t * 0.6 + i) * 24, w = 30 + ((i * 53) % 110);
    shimmer.rect(x, y, w, 2).fill({ color: shimmerColor, alpha: 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.1)) });
  }
}

/** Build the scene once; call after preloadArt(). */
export function initBattle() {
  unitL.sortableChildren = true;
  world.addChild(bgFar, ground, propL, unitL, fxL);
  battleRoot.addChild(world, overlay);
  buildScene();
  flashG.rect(0, 0, W, H).fill(0xffffff); flashG.alpha = 0; flashG.blendMode = 'add';
  barTop.rect(0, 0, W, 76).fill(0x000000); barBot.rect(0, 0, W, 76).fill(0x000000); barTop.y = -76; barBot.y = H;
  speedG.blendMode = 'add'; bannerT.position.set(W / 2, 108); bannerT.alpha = 0;
  lockHud.addChild(lockG, lockT); lockHud.position.set(W / 2, 62); lockT.y = -24; lockHud.visible = false;
  overlay.addChild(speedG, barTop, barBot, cutL, flashG, bannerT, lockHud, capL, resultL);
  resultL.visible = false; battleRoot.visible = false;
}
/** One frame: dt is game time (slow motion applies), real is wall-clock ms times the speed setting. */
export function updateBattle(dt: number, real: number) {
  updateUnits(dt); updateParts(dt); updateScene();
  shakeAmp *= Math.exp(-real / 110);
  const sx = shakeAmp > 0.3 ? rand(-1, 1) * shakeAmp : 0, sy = shakeAmp > 0.3 ? rand(-1, 1) * shakeAmp : 0;
  world.pivot.set(cam.x + sx, cam.y + sy); world.position.set(W / 2, H / 2); world.scale.set(cam.zoom);
  speedA += (speedTarget - speedA) * 0.35; speedG.clear();
  if (speedA > 0.03) for (let i = 0; i < 38; i++) speedG.rect(rand(-200, W), rand(0, H), rand(180, 640), rand(1, 3.5)).fill({ color: 0xffffff, alpha: rand(0.05, 0.4) * speedA });
}
