/// <reference types="vite/client" />
// The prologue cinematic: Reveille's log entry over eight painted stills (art/prologue/*.jpg, Flux),
// narrated by ElevenLabs clips of the same lines (art/prologue/*.mp3) over a music bed. The script,
// prompts and voice settings live in art/prologue/script.json; tools/prologue-gen.mjs makes the assets.
// Each shot lasts as long as its narration clip (plus a beat); without a clip it is timed by its word
// count, so the scene plays with subtitles alone. A click or key skips the whole thing.
import { Assets, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { E, tween, wait, ambient, playVoice, stopVoice, hasSample, samplesReady, sfx } from './engine';
import { W, H, INK, PAPER, ALLY, mkText, mkLabel } from './ui';
import script from '../art/prologue/script.json';

const urls = import.meta.glob('../art/prologue/*.jpg', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
const urlFor = (id: string) => urls[`../art/prologue/${id}.jpg`];
const BAR = 84, FADE = 900;

export const prologueRoot = new Container();
const stage = new Container(), over = new Container();
let subT: Text, tagT: Text, hintT: Text, titleT: Text, black: Graphics;
let active = false, skip: (() => void) | null = null;

export async function preloadPrologue() {
  Assets.setPreferences({ preferCreateImageBitmap: false, preferWorkers: false });
  const r = await Promise.allSettled(Object.values(urls).map((u) => Assets.load<Texture>(u)));
  const failed = r.filter((x) => x.status === 'rejected').length;
  if (failed) console.warn(`prologue: ${failed}/${r.length} stills failed to load`);
}
const still = (id: string): Texture | undefined => { const u = urlFor(id); return u && Assets.cache.has(u) ? Assets.get<Texture>(u) : undefined; };

export function initPrologue() {
  const back = new Graphics().rect(0, 0, W, H).fill(INK);
  const bars = new Graphics().rect(0, 0, W, BAR).fill(INK).rect(0, H - BAR, W, BAR).fill(INK);
  black = new Graphics().rect(0, 0, W, H).fill(INK); black.alpha = 1;
  // both in the top bar's left half: the right half is under the SPEED and SOUND buttons
  tagT = mkLabel('LOG ENTRY  ·  REVEILLE', 13, ALLY, { stroke: undefined }); tagT.anchor.set(0, 0.5); tagT.position.set(36, BAR / 2 - 11);
  hintT = mkLabel('click or Space to skip  ▸', 12, 0x8a98ac, { stroke: undefined }); hintT.anchor.set(0, 0.5); hintT.position.set(36, BAR / 2 + 13);
  subT = mkText('', 24, PAPER, { fontStyle: 'normal', fontWeight: '600', letterSpacing: 1, stroke: undefined, wordWrap: true, wordWrapWidth: 1040, align: 'center', lineHeight: 30 });
  subT.position.set(W / 2, H - BAR / 2); subT.alpha = 0;
  titleT = mkText('LAST POST', 92, 0xffffff, { letterSpacing: 10 }); titleT.position.set(W / 2, H / 2); titleT.alpha = 0;
  over.addChild(bars, tagT, hintT, subT, black, titleT);
  prologueRoot.addChild(back, stage, over); prologueRoot.visible = false;
  prologueRoot.eventMode = 'static'; prologueRoot.hitArea = new Rectangle(0, 0, W, H); prologueRoot.cursor = 'pointer';
  prologueRoot.on('pointertap', () => skip?.());
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); skip?.(); }
  }, true);
}
export const prologueActive = () => active;

/** A still that covers the frame, slowly pushing in or pulling out while it is up. */
function shotSprite(tex: Texture, i: number): Sprite {
  const s = new Sprite(tex); s.anchor.set(0.5); s.position.set(W / 2, H / 2);
  const cover = Math.max(W / tex.width, H / tex.height);
  const zoomIn = i % 2 === 0, a = cover * 1.04, b = cover * 1.16;
  s.scale.set(zoomIn ? a : b);
  void tween(s.scale, { x: zoomIn ? b : a, y: zoomIn ? b : a }, 14000, E.lin, true);
  // a slight drift sideways, alternating, so the cuts do not all feel the same
  void tween(s.position, { x: W / 2 + ((i % 3) - 1) * 26 }, 14000, E.lin, true);
  return s;
}

/** Plays the whole cinematic; resolves when it ends or is skipped. */
export async function playPrologue(): Promise<void> {
  active = true; prologueRoot.visible = true; stage.removeChildren(); subT.alpha = 0; titleT.alpha = 0; black.alpha = 1;
  let skipped = false;
  const skipP = new Promise<void>((res) => { skip = () => { skipped = true; sfx.click(); res(); }; });
  const race = <T,>(p: Promise<T>) => Promise.race([p, skipP]);
  await race(Promise.race([samplesReady, wait(2500, true)]));
  ambient('ambPrologue', 0.32);
  let prev: Sprite | null = null;
  for (const [i, sh] of script.shots.entries()) {
    if (skipped) break;
    const tex = still(sh.id);
    const s = tex ? shotSprite(tex, i) : new Sprite(Texture.EMPTY);
    s.alpha = 0; stage.addChild(s);
    const old = prev; prev = s;
    // crossfade in (the first shot also lifts the black)
    void tween(s, { alpha: 1 }, FADE, E.io, true);
    if (i === 0) void tween(black, { alpha: 0 }, 1400, E.io, true);
    if (old) void wait(FADE, true).then(() => { stage.removeChild(old); old.destroy(); });
    subT.text = sh.text; void tween(subT, { alpha: 1 }, 350, E.lin, true);
    const words = sh.text.split(/\s+/).length;
    if (hasSample(sh.id)) await race(playVoice(sh.id, 1).then(() => wait(700, true)));
    else await race(wait(Math.max(4200, words * 430), true));
    if (skipped) break;
    await race(tween(subT, { alpha: 0 }, 300, E.lin, true));
  }
  stopVoice();
  if (!skipped) {
    // fade to black, the title, the bugle
    await race(tween(black, { alpha: 1 }, 1600, E.io, true));
    if (!skipped) { sfx.relieved(); await race(tween(titleT, { alpha: 1 }, 1400, E.io, true)); }
    if (!skipped) await race(wait(2600, true));
    await tween(titleT, { alpha: 0 }, 700, E.lin, true);
  } else {
    await tween(black, { alpha: 1 }, 350, E.lin, true);
  }
  ambient(null);
  active = false; skip = null; prologueRoot.visible = false; stage.removeChildren();
}
