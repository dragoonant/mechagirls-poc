// Shared stage constants and the two widgets every screen uses: outlined text and a flat button.
import { Container, Graphics, Text } from 'pixi.js';

export const W = 1280, H = 720;
export const FONT = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", system-ui, sans-serif';
export const ALLY = 0x6fe3ff, CHOIR = 0xffd98a, INK = 0x05070b, PAPER = 0xe8edf5, LOST = 0xff5a6e, REPAIR = 0x7dffb8;

export function mkText(s: string, size: number, fill: number, extra: any = {}) {
  const t = new Text({ text: s, style: { fontFamily: FONT, fontSize: size, fill, fontWeight: '900', fontStyle: 'italic', letterSpacing: 1, stroke: { color: INK, width: Math.max(3, size / 7), join: 'round' }, ...extra } });
  t.anchor.set(0.5); t.resolution = 2; return t;
}
/** Plain (non-italic) label text for HUDs. */
export const mkLabel = (s: string, size: number, fill: number, extra: any = {}) => mkText(s, size, fill, { fontStyle: 'normal', fontWeight: '600', letterSpacing: 2, ...extra });

export interface Button { c: Container; set(s: string): void; enable(on: boolean): void }
export function mkButton(label: string, x: number, y: number, w: number, h: number, onTap: () => void, primary = false): Button {
  const c = new Container(), g = new Graphics(), t = mkText(label, primary ? 30 : 16, primary ? INK : PAPER, { fontStyle: 'normal', letterSpacing: 3, stroke: undefined });
  let enabled = true;
  const draw = (hot: boolean) => {
    g.clear().roundRect(-w / 2, -h / 2, w, h, 6).fill(primary ? (hot ? 0xffffff : ALLY) : { color: INK, alpha: hot ? 0.95 : 0.7 }).roundRect(-w / 2, -h / 2, w, h, 6).stroke({ width: 2, color: primary ? 0xffffff : 0x4c5a6e });
    c.alpha = enabled ? 1 : 0.35;
  };
  draw(false); c.addChild(g, t); c.position.set(x, y); c.eventMode = 'static'; c.cursor = 'pointer';
  c.on('pointerover', () => draw(true)).on('pointerout', () => draw(false)).on('pointertap', () => { if (enabled) onTap(); });
  return { c, set: (s: string) => { t.text = s; }, enable: (on: boolean) => { enabled = on; c.cursor = on ? 'pointer' : 'default'; draw(false); } };
}
