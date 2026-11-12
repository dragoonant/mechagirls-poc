// Core: namespace, math, easing, tweens, timeline.
window.MG = {};
(() => {
  const M = MG;
  M.TAU = Math.PI * 2;
  M.rad = (d) => (d * Math.PI) / 180;
  M.clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
  M.lerp = (a, b, t) => a + (b - a) * t;
  M.smooth = (a, b, x) => {
    const t = M.clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  M.rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  M.ease = {
    lin: (t) => t,
    in2: (t) => t * t,
    out2: (t) => 1 - (1 - t) * (1 - t),
    io2: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
    in3: (t) => t * t * t,
    out3: (t) => 1 - Math.pow(1 - t, 3),
    io3: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    out5: (t) => 1 - Math.pow(1 - t, 5),
    in5: (t) => t * t * t * t * t,
    outBack: (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2),
    outElastic: (t) =>
      t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * (M.TAU / 3)) + 1,
  };

  // --- 2x3 affine matrices [a,b,c,d,e,f] ---
  M.mmul = (a, b) => [
    a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
  ];
  // translate(tx,ty) * rotate(deg) * scale(sx,sy) * translate(-px,-py)
  M.mpivot = (px, py, deg, sx, sy, tx, ty) => {
    const r = M.rad(deg), c = Math.cos(r), s = Math.sin(r);
    const a = c * sx, b = s * sx, c2 = -s * sy, d = c * sy;
    return [a, b, c2, d, tx - (a * px + c2 * py), ty - (b * px + d * py)];
  };
  M.mapply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  // --- Tweens: property animation driven by scene time ---
  class Tweens {
    constructor() { this.list = []; }
    to(obj, props, dur, ease = M.ease.io2, delay = 0) {
      this.list.push({ obj, props, dur: Math.max(dur, 1e-4), ease, t: -delay, from: null });
    }
    update(dt) {
      const L = this.list;
      for (let i = 0; i < L.length; i++) {
        const w = L[i];
        w.t += dt;
        if (w.t < 0) continue;
        if (!w.from) {
          w.from = {};
          for (const k in w.props) w.from[k] = w.obj[k] || 0;
          // newer tween wins: drop overlapping keys from older tweens on the same object
          for (let j = 0; j < i; j++) if (L[j].obj === w.obj && L[j].from) for (const k in w.props) delete L[j].props[k];
        }
        const p = M.clamp(w.t / w.dur), e = w.ease(p);
        for (const k in w.props) w.obj[k] = w.from[k] + (w.props[k] - w.from[k]) * e;
        if (p >= 1) w.done = true;
      }
      this.list = L.filter((w) => !w.done);
    }
    clear() { this.list.length = 0; }
  }
  M.Tweens = Tweens;

  // --- Timeline: schedules callbacks (cues) and per-frame runners at absolute times ---
  class Timeline {
    constructor() { this.cues = []; this.t = 0; this.end = 0; }
    at(t, fn) { this.cues.push({ t, fn, dur: 0 }); this.end = Math.max(this.end, t); return this; }
    run(t, dur, fn) { this.cues.push({ t, fn, dur }); this.end = Math.max(this.end, t + dur); return this; }
    reset() { this.t = 0; for (const c of this.cues) c.fired = c.done = false; }
    update(dt) {
      const t1 = this.t + dt;
      for (const c of this.cues) {
        if (c.done || t1 < c.t) continue;
        if (c.dur === 0) { c.fn(); c.done = true; continue; }
        const p = M.clamp((t1 - c.t) / c.dur);
        c.fn(p, dt);
        if (p >= 1) c.done = true;
      }
      this.t = t1;
    }
  }
  M.Timeline = Timeline;
})();
