// Squad screen: the roster on the left, the 2x2 formation grid on the right. Click a Vigil, then a
// slot. Front row (row 0) is the column nearer the enemy, who comes from the right in battle.
import { Container, Graphics } from 'pixi.js';
import { drawChibi } from './chibi';
import { riggedChibi } from './rig';
import { W, H, ALLY, CHOIR, INK, PAPER, LOST, mkText, mkLabel, mkButton, type Button } from './ui';
import { HERO, SLOTS, type GameState } from './data';

export const squadRoot = new Container();
const cardsL = new Container(), gridL = new Container();
let game: GameState, sel: string | null = null, onClose: () => void, deploy: Button, noteT: ReturnType<typeof mkLabel>;

const SLOT_W = 190, SLOT_H = 170;
const slotPos = (i: number) => ({ x: SLOTS[i][0] === 0 ? 1010 : 790, y: SLOTS[i][1] === 0 ? 240 : 430 });

export function initSquad(close: () => void) {
  onClose = close;
  squadRoot.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.88 }));
  const t = mkText('SQUAD FORMATION', 54, PAPER, { letterSpacing: 8 }); t.position.set(W / 2, 64);
  const h1 = mkLabel('ROSTER', 16, ALLY); h1.anchor.set(0, 0.5); h1.position.set(120, 128);
  const h2 = mkLabel('BACK', 16, PAPER); h2.position.set(790, 128);
  const h3 = mkLabel('FRONT', 16, PAPER); h3.position.set(1010, 128);
  const h4 = mkLabel('ENEMY  →', 16, CHOIR); h4.position.set(1190, 128);
  const l0 = mkLabel('LANE 0', 12, 0x8a98ac, { stroke: undefined }); l0.anchor.set(1, 0.5); l0.position.set(680, 240);
  const l1 = mkLabel('LANE 1', 12, 0x8a98ac, { stroke: undefined }); l1.anchor.set(1, 0.5); l1.position.set(680, 430);
  const help = mkLabel('Click a Vigil, then a slot. Click a filled slot to withdraw her. Reveille must be deployed.', 15, 0x8a98ac, { stroke: undefined });
  help.position.set(W / 2, 580);
  noteT = mkLabel('', 15, LOST, { stroke: undefined }); noteT.position.set(W / 2, 606);
  deploy = mkButton('DEPLOY', W / 2, 660, 260, 60, () => { if (game.formation.includes(HERO)) onClose(); }, true);
  squadRoot.addChild(t, h1, h2, h3, h4, l0, l1, cardsL, gridL, help, noteT, deploy.c);
  squadRoot.visible = false;
}
export function openSquad(g: GameState) { game = g; sel = null; squadRoot.visible = true; redraw(); }
export function closeSquad() { squadRoot.visible = false; }

function place(name: string, slot: number) {
  const from = game.formation.indexOf(name), other = game.formation[slot];
  game.formation[slot] = name;
  if (from >= 0) game.formation[from] = other && other !== name ? other : null;
}
function redraw() {
  cardsL.removeChildren().forEach((c) => c.destroy({ children: true }));
  gridL.removeChildren().forEach((c) => c.destroy({ children: true }));
  game.roster.forEach((v, i) => {
    const slot = game.formation.indexOf(v.def.name), hot = sel === v.def.name, k = v.hp / v.def.hp;
    const c = new Container(); c.position.set(120, 150 + i * 78);
    const g = new Graphics().roundRect(0, 0, 440, 68, 6).fill({ color: hot ? 0x12222e : 0x0c121a, alpha: 0.95 }).roundRect(0, 0, 440, 68, 6).stroke({ width: 2, color: hot ? ALLY : 0x2a3644 });
    const n = mkLabel(v.def.name.toUpperCase(), 20, PAPER); n.anchor.set(0, 0.5); n.position.set(16, 20);
    const cl = mkLabel(v.def.title.toUpperCase(), 12, 0x8a98ac, { stroke: undefined }); cl.anchor.set(0, 0.5); cl.position.set(16, 44);
    const st = mkLabel(slot >= 0 ? `DEPLOYED  ·  ${SLOTS[slot][0] === 0 ? 'FRONT' : 'BACK'} ${SLOTS[slot][1]}` : 'RESERVE', 12, slot >= 0 ? ALLY : CHOIR, { stroke: undefined }); st.anchor.set(1, 0.5); st.position.set(424, 20);
    const hp = mkLabel(`${v.hp} / ${v.def.hp}`, 12, PAPER, { stroke: undefined }); hp.anchor.set(1, 0.5); hp.position.set(424, 44);
    const bar = new Graphics().roundRect(200, 40, 140, 7, 3).fill(0x0b1118); if (k > 0) bar.roundRect(200, 40, 140 * k, 7, 3).fill(k < 0.3 ? LOST : ALLY);
    c.addChild(g, n, cl, st, hp, bar); c.eventMode = 'static'; c.cursor = 'pointer';
    c.on('pointertap', () => { sel = hot ? null : v.def.name; noteT.text = ''; redraw(); });
    cardsL.addChild(c);
  });
  SLOTS.forEach((_, i) => {
    const { x, y } = slotPos(i), name = game.formation[i], v = name ? game.roster.find((r) => r.def.name === name) : undefined;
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
      if (sel) { place(sel, i); sel = null; }
      else if (name === HERO) { noteT.text = 'Reveille leads the squad; she cannot be withdrawn.'; }
      else if (name) game.formation[i] = null;
      redraw();
    });
    gridL.addChild(c);
  });
  const ok = game.formation.includes(HERO);
  deploy.enable(ok);
  if (!ok) noteT.text = 'Reveille must be deployed.';
  else if (noteT.text === 'Reveille must be deployed.') noteT.text = '';
}
