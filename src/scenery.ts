/// <reference types="vite/client" />
// Painted backdrops (Flux, art/bg/*.jpg): the battle scenes and the overworld terrain.
//
// Loaded the same way as the character layers (see preloadArt in rig.ts): through <img>, never
// fetch, because the artifact sandbox refuses fetch() of the inlined data: URLs. A battle backdrop
// is split into two textures from one painting: the far part (sky to just below the horizon) that
// parallaxes behind the fight, and the floor, whose top edge is feathered so the seam at the
// horizon never shows while the camera pans.
import { Assets, Texture } from 'pixi.js';

const urls = import.meta.glob('../art/bg/*.jpg', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
const urlFor = (name: string) => urls[`../art/bg/${name}.jpg`];

export interface Backdrop { far: Texture; floor: Texture; /** horizon row as a fraction of the painting's height */ horizon: number; w: number; h: number }
const cache = new Map<string, Backdrop>();
/** Horizon per painting, measured by eye (fraction of height); the floor begins there. */
const HORIZON: Record<string, number> = { slipway: 0.47, drydock: 0.56, factory: 0.67, quay: 0.5 };

export async function preloadScenery() {
  Assets.setPreferences({ preferCreateImageBitmap: false, preferWorkers: false });
  const r = await Promise.allSettled(Object.values(urls).map((u) => Assets.load<Texture>(u)));
  const failed = r.filter((x) => x.status === 'rejected').length;
  if (failed) console.warn(`scenery: ${failed}/${r.length} paintings failed to load`);
}
export const hasScenery = (name: string) => { const u = urlFor(name); return !!u && Assets.cache.has(u); };
export const sceneryTexture = (name: string): Texture | undefined => (hasScenery(name) ? Assets.get<Texture>(urlFor(name)) : undefined);

/** The far and floor textures for a battle painting, built once from the loaded image. */
export function backdrop(name: string): Backdrop | undefined {
  const hit = cache.get(name); if (hit) return hit;
  const tex = sceneryTexture(name); if (!tex) return undefined;
  const src = tex.source.resource as CanvasImageSource & { width: number; height: number };
  const w = tex.width, h = tex.height, hz = HORIZON[name] ?? 0.5, hy = Math.round(h * hz);
  // far: the whole painting (its water or floor shows below the horizon while the camera is high)
  const far = tex;
  // floor: from the horizon down, top 14% feathered to transparent, darkened toward the bottom so the
  // units and their health bars read against it
  const fh = h - hy, cv = document.createElement('canvas'); cv.width = w; cv.height = fh;
  const cx = cv.getContext('2d')!;
  cx.drawImage(src, 0, hy, w, fh, 0, 0, w, fh);
  const dark = cx.createLinearGradient(0, 0, 0, fh); dark.addColorStop(0, 'rgba(5,10,16,0)'); dark.addColorStop(1, 'rgba(5,10,16,0.45)');
  cx.fillStyle = dark; cx.fillRect(0, 0, w, fh);
  cx.globalCompositeOperation = 'destination-out';
  const fade = cx.createLinearGradient(0, 0, 0, fh * 0.14); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  cx.fillStyle = fade; cx.fillRect(0, 0, w, fh * 0.14);
  const b: Backdrop = { far, floor: Texture.from(cv), horizon: hz, w, h };
  cache.set(name, b); return b;
}
