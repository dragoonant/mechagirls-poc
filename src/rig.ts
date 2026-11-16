/// <reference types="vite/client" />
// Generated art, rigged in code. Reads art/<name>/rig.json and the cut-out layers, and returns the
// same Chibi shape as the placeholder so main.ts animates both the same way.
//
// Conventions shared with chibi.ts: the character faces +x (right); the origin is between the feet;
// the head and hair containers sit at (0, -104); arm rotation 0 points the weapon forward.
// The art is drawn facing the viewer's left, so each sprite is mirrored and its x offset negated.
import { Assets, Container, Sprite, Texture } from 'pixi.js';
import type { Chibi } from './chibi';

interface Part { file: string; scale: number; pivot: [number, number]; pos: [number, number];
  /** Overrides the rig's `mirrored` for this layer's sprite only (its position still follows the rig), e.g. a shield that must stay in front. */
  mirrored?: boolean }
interface Rig {
  name: string; stageHeight: number; order: ('back' | 'hairBack' | 'body' | 'head' | 'arm')[];
  parts: Record<string, Part>; expressions?: Record<string, string>;
  /** Extra rotation applied to the arm sprite so that container rotation 0 points the weapon forward. */
  armRest?: number;
  /** false when the art already faces right (default: art faces the viewer's left and is mirrored). */
  mirrored?: boolean;
}
export type Face = 'neutral' | 'eyesClosed' | 'mouthOpen' | 'angry';
export interface Rigged extends Chibi { setFace(f: Face): void; face: Face; blinkT: number }

const rigs = import.meta.glob('../art/*/rig.json', { eager: true, import: 'default' }) as Record<string, Rig>;
const urls = import.meta.glob('../art/*/*.png', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
const HEAD_Y = -104;

const rigFor = (name: string) => rigs[`../art/${name.toLowerCase()}/rig.json`];
// a file may live in another character's folder, written as "../choir/body.png" (the Choir variants share layers)
const urlFor = (name: string, file: string) => urls[file.startsWith('../') ? `../art/${file.slice(3)}` : `../art/${name.toLowerCase()}/${file}`];

/** True when generated art exists for this character. */
export const hasArt = (name: string) => !!rigFor(name);

/** Load every layer texture up front so building a rig is synchronous.
 *  The single-file build inlines the PNGs as data: URLs, and the artifact sandbox's Content Security
 *  Policy refuses fetch() of those (connect-src), which is how PixiJS loads textures by default. Plain
 *  <img> loading is allowed (img-src data:), so force that path. Failures are logged, not fatal: a unit
 *  whose layers are missing falls back to the drawn placeholder (see riggedChibi). */
export async function preloadArt() {
  Assets.setPreferences({ preferCreateImageBitmap: false, preferWorkers: false });
  const list = Object.values(urls).filter((u) => !u.includes('/raw/'));
  const results = await Promise.allSettled(list.map((u) => Assets.load<Texture>(u)));
  const failed = results.filter((r) => r.status === 'rejected').length;
  if (failed) console.warn(`art: ${failed}/${list.length} layers failed to load`, (results.find((r) => r.status === 'rejected') as PromiseRejectedResult | undefined)?.reason);
}

export function riggedChibi(name: string): Rigged | undefined {
  const rig = rigFor(name);
  if (!rig) return undefined;
  // every layer must have loaded, otherwise the placeholder is better than an invisible unit
  if (!rig.order.every((k) => Assets.cache.has(urlFor(name, rig.parts[k].file)))) return undefined;
  const view = new Container(), back = new Container(), hair = new Container(), body = new Container(), head = new Container(), arm = new Container();
  const by = { back, hairBack: hair, body, head, arm };
  view.addChild(back, hair, body, head, arm);
  hair.position.set(0, HEAD_Y); head.position.set(0, HEAD_Y);
  const mx = rig.mirrored === false ? 1 : -1;
  const mk = (key: string, p: Part, parent: Container) => {
    const s = new Sprite(Assets.get<Texture>(urlFor(name, p.file)));
    s.anchor.set(p.pivot[0] / s.texture.width, p.pivot[1] / s.texture.height);
    s.scale.set((p.mirrored === undefined ? mx : p.mirrored ? -1 : 1) * p.scale, p.scale);
    if (key === 'arm') { parent.position.set(mx * p.pos[0], p.pos[1]); s.rotation = rig.armRest ?? 0; }
    else if (key === 'head' || key === 'hairBack') s.position.set(mx * p.pos[0], p.pos[1] - HEAD_Y);
    else s.position.set(mx * p.pos[0], p.pos[1]);
    parent.addChild(s);
    return s;
  };
  let headSprite!: Sprite;
  for (const key of rig.order) {
    const s = mk(key, rig.parts[key], by[key]);
    if (key === 'head') headSprite = s;
  }
  const faces: Partial<Record<Face, Texture>> = { neutral: headSprite.texture };
  for (const [k, file] of Object.entries(rig.expressions ?? {})) {
    const u = urlFor(name, file); if (u) faces[k as Face] = Assets.get<Texture>(u);
  }
  const r: Rigged = {
    view, back, hair, body, head, arm, drones: [], face: 'neutral', blinkT: 1200 + Math.random() * 2500,
    setFace(f: Face) { const t = faces[f] ?? faces.neutral!; if (headSprite.texture !== t) headSprite.texture = t; r.face = f; },
  };
  return r;
}

/** Idle blink: call every frame with the elapsed ms. Only blinks from the neutral face. */
export function blink(r: Rigged, dt: number) {
  r.blinkT -= dt;
  if (r.face === 'neutral' && r.blinkT <= 0) { r.setFace('eyesClosed'); r.blinkT = 110; }
  else if (r.face === 'eyesClosed' && r.blinkT <= 0) { r.setFace('neutral'); r.blinkT = 1800 + Math.random() * 3200; }
}
