// Squad screen: the roster on the left, one 2x2 formation grid on the right for the squad whose tab
// is open. Click a Vigil, then a slot. Front row (row 0) is the column nearer the enemy, who comes
// from the right in battle. Up to three squads can be on the map; a squad with nobody in it is not.
import { Container, Graphics } from 'pixi.js';
import { drawChibi } from './chibi';
import { riggedChibi } from './rig';
import { sfx } from './engine';
import { W, H, ALLY, CHOIR, INK, PAPER, LOST, mkText, mkLabel, mkButton, type Button } from './ui';
import { HERO, SLOTS, MAX_SQUADS, squadOf, squadSize, type GameState } from './data';

export const squadRoot = new Container();
const cardsL = new Container(), gridL = new Container(), tabsL = new Container();
let game: GameState, sel: string | null = null, cur = 0, onClose: () => void, deploy: Button, noteT: ReturnType<typeof mkLabel>;

const SLOT_W = 190, SLOT_H = 170;
const slotPos = (i: number) => ({ x: SLOTS[i][0] === 0 ? 1010 : 790, y: SLOTS[i][1] === 0 ? 270 : 460 });

export function initSquad(close: () => void) {
  onClose = close;
  squadRoot.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.88 }));
  const t = mkText('SQUAD FORMATION', 54, PAPER, { letterSpacing: 8 }); t.position.set(W / 2, 56);
  const h1 = mkLabel('ROSTER', 16, ALLY); h1.anchor.set(0, 0.5); h1.position.set(120, 128);
  const h2 = mkLabel('BACK', 16, PAPER); h2.position.set(790, 160);
  const h3 = mkLabel('FRONT', 16, PAPER); h3.position.set(1010, 160);
  const h4 = mkLabel('ENEMY  →', 16, CHOIR); h4.position.set(1190, 160);
  const l0 = mkLabel('LANE 0', 12, 0x8a98ac, { stroke: undefined }); l0.anchor.set(1, 0.5); l0.position.set(680, 270);
  const l1 = mkLabel('LANE 1', 12, 0x8a98ac, { stroke: undefined }); l1.anchor.set(1, 0.5); l1.position.set(680, 460);
  const help = mkLabel('Click a Vigil, then a slot. Click a filled slot to withdraw her. Reveille leads Squad 1. A second squad can take a relay or a patrol while she takes a site.', 14, 0x8a98ac, { stroke: undefined, wordWrap: true, wordWrapWidth: 1000, align: 'center' });
  help.position.set(W / 2, 592);
  noteT = mkLabel('', 15, LOST, { stroke: undefined }); noteT.position.set(W / 2, 628);
  deploy = mkButton('DEPLOY', W / 2, 672, 260, 56, () => { if (game.squads[0].formation.includes(HERO)) onClose(); }, true);
  squadRoot.addChild(t, h1, h2, h3, h4, l0, l1, tabsL, cardsL, gridL, help, noteT, deploy.c);
  squadRoot.visible = false;
}
export function openSquad(g: GameState) { game = g; sel = null; cur = 0; squadRoot.visible = true; redraw(); }
export function closeSquad() { squadRoot.visible = false; }

function place(name: string, k: number, slot: number) {
  const fromK = squadOf(game, name), f = game.squads[k].formation, other = f[slot];
  if (fromK >= 0) { const ff = game.squads[fromK].formation, i = ff.indexOf(name); ff[i] = null; if (other && other !== name) ff[i] = other; }
  else if (other) { const free = f.indexOf(null); if (free >= 0) f[free] = other; }
  f[slot] = name;
}
function redraw() {
  cardsL.removeChildren().forEach((c) => c.destroy({ children: true }));
  gridL.removeChildren().forEach((c) => c.destroy({ children: true }));
  tabsL.removeChildren().forEach((c) => c.destroy({ children: true }));
  // squad tabs
  for (let k = 0; k < MAX_SQUADS; k++) {
    const s = game.squads[k], on = k === cur, n = squadSize(s);
    const c = new Container(); c.position.set(690 + k * 200, 110);
    const g = new Graphics().roundRect(0, 0, 190, 40, 6).fill({ color: on ? 0x12222e : 0x0c121a, alpha: 0.95 }).roundRect(0, 0, 190, 40, 6).stroke({ width: 2, color: on ? ALLY : 0x2a3644 });
    const t = mkLabel(`${s.name.toUpperCase()}  ·  ${n}`, 12, on ? ALLY : n ? PAPER : 0x5a6a80, { stroke: undefined }); t.position.set(95, 20);
    c.addChild(g, t); c.eventMode = 'static'; c.cursor = 'pointer';
    c.on('pointertap', () => { cur = k; sfx.click(); redraw(); });
    tabsL.addChild(c);
  }
  game.roster.forEach((v, i) => {
    const k = squadOf(game, v.def.name), slot = k >= 0 ? game.squads[k].formation.indexOf(v.def.name) : -1, hot = sel === v.def.name, ratio = v.hp / v.def.hp;
    const c = new Container(); c.position.set(120, 150 + i * 66);
    const g = new Graphics().roundRect(0, 0, 440, 58, 6).fill({ color: hot ? 0x12222e : 0x0c121a, alpha: 0.95 }).roundRect(0, 0, 440, 58, 6).stroke({ width: 2, color: hot ? ALLY : 0x2a3644 });
    const n = mkLabel(v.def.name.toUpperCase(), 19, PAPER); n.anchor.set(0, 0.5); n.position.set(16, 18);
    const cl = mkLabel(v.def.title.toUpperCase(), 11, 0x8a98ac, { stroke: undefined }); cl.anchor.set(0, 0.5); cl.position.set(16, 40);
    const where = k >= 0 ? `SQUAD ${k + 1}  ·  ${SLOTS[slot][0] === 0 ? 'FRONT' : 'BACK'} ${SLOTS[slot][1]}` : 'RESERVE';
    const st = mkLabel(where, 12, k >= 0 ? (k === cur ? ALLY : PAPER) : CHOIR, { stroke: undefined }); st.anchor.set(1, 0.5); st.position.set(424, 18);
    const hp = mkLabel(`${v.hp} / ${v.def.hp}`, 11, PAPER, { stroke: undefined }); hp.anchor.set(1, 0.5); hp.position.set(424, 40);
    const bar = new Graphics().roundRect(210, 37, 130, 6, 3).fill(0x0b1118); if (ratio > 0) bar.roundRect(210, 37, 130 * ratio, 6, 3).fill(ratio < 0.3 ? LOST : ALLY);
    c.addChild(g, n, cl, st, hp, bar); c.eventMode = 'static'; c.cursor = 'pointer';
    c.on('pointertap', () => { sel = hot ? null : v.def.name; noteT.text = ''; sfx.click(); redraw(); });
    cardsL.addChild(c);
  });
  const f = game.squads[cur].formation;
  SLOTS.forEach((_, i) => {
    const { x, y } = slotPos(i), name = f[i], v = name ? game.roster.find((r) => r.def.name === name) : undefined;
    const c = new Container(); c.position.set(x, y);
    const g = new Graphics().roundRect(-SLOT_W / 2, -SLOT_H / 2, SLOT_W, SLOT_H, 8).fill({ color: 0x0c121a, alpha: 0.9 }).roundRect(-SLOT_W / 2, -SLOT_H / 2, SLOT_W, SLOT_H, 8).stroke({ width: 2, color: sel ? ALLY : 0x2a3644, alpha: sel ? 0.9 : 1 });
    g.ellipse(0, SLOT_H / 2 - 22, 46, 10).fill({ color: 0x000000, alpha: 0.5 });
    c.addChild(g);
    if (v) {
      const ch = (riggedChibi(v.def.art ?? v.def.name) ?? drawChibi(v.def.look)).view;
      ch.scale.set(0.62); ch.position.set(0, SLOT_H / 2 - 22); c.addChild(ch);
      const n = mkLabel(v.def.name.toUpperCase(), 14, ALLY); n.position.set(0, -SLOT_H / 2 + 16); c.addChild(n);
    } else { const e = mkLabel('EMPTY', 14, 0x3d4d60, { stroke: undefined }); e.position.set(0, 0); c.addChild(e); }
    c.eventMode = 'static'; c.cursor = 'pointer';
    c.on('pointertap', () => {
      sfx.click();
      if (sel) {
        if (sel === HERO && cur !== 0) noteT.text = 'Reveille leads Squad 1; she cannot move to another squad.';
        else { place(sel, cur, i); sel = null; }
      } else if (name === HERO) noteT.text = 'Reveille leads the squad; she cannot be withdrawn.';
      else if (name) f[i] = null;
      redraw();
    });
    gridL.addChild(c);
  });
  const ok = game.squads[0].formation.includes(HERO);
  deploy.enable(ok);
  if (!ok) noteT.text = 'Reveille must be deployed in Squad 1.';
  else if (noteT.text === 'Reveille must be deployed in Squad 1.') noteT.text = '';
}
