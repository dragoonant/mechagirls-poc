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
let ac: AudioContext | null = null;
let master: GainNode | null = null;
export let muted = false;
export function initAudio() {
  if (ac) return;
  try { ac = new AudioContext(); master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination); } catch { ac = null; }
}
export function setMuted(m: boolean) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }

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
  hit() { noise(0.12, 900, 'lowpass', 0.5); tone(120, 0.12, 'sine', 0.5, 50); },
  heavy() { noise(0.35, 500, 'lowpass', 0.9); tone(80, 0.4, 'sine', 0.9, 30); },
  slash() { noise(0.15, 2500, 'highpass', 0.3, 6000); },
  shot() { noise(0.05, 1800, 'bandpass', 0.22); },
  heal() { tone(660, 0.12, 'sine', 0.2); setTimeout(() => tone(990, 0.22, 'sine', 0.2), 90); },
  cut() { tone(200, 0.45, 'sawtooth', 0.14, 1200); noise(0.4, 400, 'bandpass', 0.25, 4000); },
  beam() { tone(880, 0.6, 'sawtooth', 0.1, 220); tone(440, 0.6, 'sine', 0.2, 110); },
  shatter() { noise(0.4, 4000, 'highpass', 0.5); tone(1400, 0.25, 'triangle', 0.2, 300); },
  dash() { noise(0.2, 600, 'bandpass', 0.22, 3000); },
  guard() { tone(520, 0.1, 'square', 0.12, 260); noise(0.08, 3000, 'highpass', 0.25); },
  relieved() { tone(523, 0.5, 'sine', 0.2); setTimeout(() => tone(659, 0.5, 'sine', 0.2), 160); setTimeout(() => tone(784, 0.9, 'sine', 0.2), 320); },
  lost() { tone(300, 0.9, 'sine', 0.3, 70); },
};
