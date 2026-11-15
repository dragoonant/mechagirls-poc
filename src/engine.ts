// Game clock, tweens and tiny synth sound effects.
export type Ease = (t: number) => number;
export const E = {
  lin: (t: number) => t,
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t ** 3,
  io: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t: number) => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
};

interface Tw { o: any; from: Record<string, number>; to: Record<string, number>; d: number; t: number; e: Ease; res: () => void; real: boolean }

/** scale = slow motion, speed = player's 1x/2x, stop = hitstop milliseconds remaining */
export const clock = { scale: 1, speed: 1, stop: 0, time: 0 };
let tws: Tw[] = [];

/** `real` tweens ignore slow motion and hitstop (camera, overlays, cut-ins). */
export function tween(o: any, to: Record<string, number>, d: number, e: Ease = E.out, real = false): Promise<void> {
  return new Promise((res) => {
    const from: Record<string, number> = {};
    for (const k in to) from[k] = o[k];
    tws.push({ o, from, to, d: Math.max(1, d), t: 0, e, res, real });
  });
}
export const wait = (d: number, real = false) => tween({}, {}, d, E.lin, real);
/** Dropping every tween strands any running battle script, which is how a replay cancels it. */
export function clearTweens() { tws = []; }

export function tick(realMs: number): number {
  let dt = realMs * clock.scale * clock.speed;
  if (clock.stop > 0) { clock.stop -= realMs; dt = 0; }
  clock.time += dt;
  for (const tw of [...tws]) {
    tw.t += tw.real ? realMs * clock.speed : dt;
    const k = Math.min(1, tw.t / tw.d), v = tw.e(k);
    for (const key in tw.to) tw.o[key] = tw.from[key] + (tw.to[key] - tw.from[key]) * v;
    if (k >= 1) { const i = tws.indexOf(tw); if (i >= 0) tws.splice(i, 1); tw.res(); }
  }
  return dt;
}

export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

// ---- sound ----
// Samples (art/sfx/*.mp3, made with tools/sfx-gen.mjs through ElevenLabs) with the old synth as the
// fallback for any sound that has no file. The build inlines the files as data: URLs; they are decoded
// from base64 here rather than fetched, because the artifact sandbox refuses fetch() of data: URLs.
const sampleUrls = import.meta.glob(['../art/sfx/*.mp3', '../art/prologue/*.mp3'], { eager: true, import: 'default', query: '?url' }) as Record<string, string>;
const samples = new Map<string, AudioBuffer>();
let ac: AudioContext | null = null;
let master: GainNode | null = null, ambGain: GainNode | null = null, ambSrc: AudioBufferSourceNode | null = null, ambName = '';
export let muted = false;
/** Create the context at boot (it stays suspended until a gesture) so the samples can decode early. */
export function initAudio() {
  if (ac) return;
  try {
    ac = new AudioContext(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    ambGain = ac.createGain(); ambGain.gain.value = 0; ambGain.connect(master);
  } catch { ac = null; }
}
/** Call from a click: browsers only start audio after a gesture. */
export function resumeAudio() { ac?.resume().catch(() => {}); }
export function setMuted(m: boolean) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }
async function bytesOf(u: string): Promise<ArrayBuffer> {
  if (!u.startsWith('data:')) return (await fetch(u)).arrayBuffer();
  const bin = atob(u.slice(u.indexOf(',') + 1)), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr.buffer;
}
/** Resolves once every sample has been tried (the prologue waits on it before narrating). */
export let samplesReady: Promise<void> = Promise.resolve();
export function loadSamples() { samplesReady = loadAll(); return samplesReady; }
async function loadAll() {
  if (!ac) return;
  const ctx = ac;
  const r = await Promise.allSettled(Object.entries(sampleUrls).map(async ([k, u]) => {
    const name = k.slice(k.lastIndexOf('/') + 1, -4);
    samples.set(name, await ctx.decodeAudioData(await bytesOf(u)));
  }));
  const failed = r.filter((x) => x.status === 'rejected').length;
  if (failed) console.warn(`sfx: ${failed}/${r.length} samples failed to decode`);
}
export const hasSample = (name: string) => samples.has(name);
let voiceSrc: AudioBufferSourceNode | null = null;
/** Play a narration clip to its end; false at once when it is missing or audio is unavailable. */
export function playVoice(name: string, vol = 1): Promise<boolean> {
  const b = samples.get(name); if (!b || !ac || !master) return Promise.resolve(false);
  stopVoice();
  const s = ac.createBufferSource(); s.buffer = b;
  const g = ac.createGain(); g.gain.value = vol; s.connect(g).connect(master); s.start(); voiceSrc = s;
  return new Promise((res) => { s.onended = () => { if (voiceSrc === s) voiceSrc = null; res(true); }; });
}
export function stopVoice() { if (voiceSrc) { try { voiceSrc.stop(); } catch {} voiceSrc = null; } }
/** Play a sample once; false when it is missing (the caller then synthesizes). */
function play(name: string, vol = 1, rate = 1): boolean {
  const b = samples.get(name); if (!b || !ac || !master) return false;
  const s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
  const g = ac.createGain(); g.gain.value = vol; s.connect(g).connect(master); s.start();
  return true;
}
/** Cross-fade to a looping ambience, or to silence with null. */
export function ambient(name: string | null, vol = 0.35) {
  if (!ac || !ambGain || name === ambName) return;
  const now = ac.currentTime, old = ambSrc, oldGain = ambGain;
  oldGain.gain.cancelScheduledValues(now); oldGain.gain.setValueAtTime(oldGain.gain.value, now); oldGain.gain.linearRampToValueAtTime(0, now + 1.2);
  if (old) setTimeout(() => { try { old.stop(); } catch {} }, 1400);
  ambSrc = null; ambName = name ?? '';
  const b = name ? samples.get(name) : undefined; if (!b || !master) return;
  const g = ac.createGain(); g.gain.value = 0; g.connect(master); ambGain = g;
  const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.connect(g); s.start(); ambSrc = s;
  g.gain.linearRampToValueAtTime(vol, now + 1.5);
}
const jit = () => 0.94 + Math.random() * 0.12;

function noise(d: number, freq: number, type: BiquadFilterType, vol: number, sweep?: number) {
  if (!ac || !master) return;
  const n = Math.floor(ac.sampleRate * d), buf = ac.createBuffer(1, n, ac.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq;
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, ac.currentTime + d);
  const g = ac.createGain(); g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d);
  src.connect(f).connect(g).connect(master); src.start();
}
function tone(f: number, d: number, type: OscillatorType, vol: number, slide?: number) {
  if (!ac || !master) return;
  const o = ac.createOscillator(); o.type = type; o.frequency.value = f;
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, ac.currentTime + d);
  const g = ac.createGain(); g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d);
  o.connect(g).connect(master); o.start(); o.stop(ac.currentTime + d);
}
export const sfx = {
  hit() { if (!play('hit', 0.7, jit())) { noise(0.12, 900, 'lowpass', 0.5); tone(120, 0.12, 'sine', 0.5, 50); } },
  heavy() { if (!play('heavy', 1, jit())) { noise(0.35, 500, 'lowpass', 0.9); tone(80, 0.4, 'sine', 0.9, 30); } },
  slash() { if (!play('slash', 0.6, jit())) noise(0.15, 2500, 'highpass', 0.3, 6000); },
  shot() { if (!play('shot', 0.45, 0.9 + Math.random() * 0.25)) noise(0.05, 1800, 'bandpass', 0.22); },
  heal() { if (!play('heal', 0.6)) { tone(660, 0.12, 'sine', 0.2); setTimeout(() => tone(990, 0.22, 'sine', 0.2), 90); } },
  cut() { if (!play('cut', 0.9)) { tone(200, 0.45, 'sawtooth', 0.14, 1200); noise(0.4, 400, 'bandpass', 0.25, 4000); } },
  beam() { if (!play('beam', 0.7, jit())) { tone(880, 0.6, 'sawtooth', 0.1, 220); tone(440, 0.6, 'sine', 0.2, 110); } },
  shatter() { if (!play('shatter', 0.9)) { noise(0.4, 4000, 'highpass', 0.5); tone(1400, 0.25, 'triangle', 0.2, 300); } },
  dash() { if (!play('dash', 0.5, jit())) noise(0.2, 600, 'bandpass', 0.22, 3000); },
  guard() { if (!play('guard', 0.7, jit())) { tone(520, 0.1, 'square', 0.12, 260); noise(0.08, 3000, 'highpass', 0.25); } },
  relieved() { if (!play('relieved', 0.9)) { tone(523, 0.5, 'sine', 0.2); setTimeout(() => tone(659, 0.5, 'sine', 0.2), 160); setTimeout(() => tone(784, 0.9, 'sine', 0.2), 320); } },
  lost() { if (!play('lost', 0.9)) tone(300, 0.9, 'sine', 0.3, 70); },
  /** Reveille's own call, on the Daybreak cut-in. */
  daybreak() { if (!play('daybreak', 0.9)) { tone(392, 0.12, 'square', 0.1); setTimeout(() => tone(523, 0.12, 'square', 0.1), 130); setTimeout(() => tone(659, 0.4, 'square', 0.1), 260); } },
  capture() { if (!play('capture', 0.8)) { tone(440, 0.2, 'sine', 0.15); setTimeout(() => tone(880, 0.4, 'sine', 0.15), 180); } },
  click() { if (!play('click', 0.5)) tone(900, 0.04, 'square', 0.06); },
  mission() { if (!play('mission', 1)) { noise(0.5, 200, 'lowpass', 0.8); tone(60, 0.7, 'sine', 0.8, 35); } },
  alarm() { if (!play('alarm', 0.6)) { tone(740, 0.12, 'square', 0.08); setTimeout(() => tone(620, 0.16, 'square', 0.08), 150); } },
};
