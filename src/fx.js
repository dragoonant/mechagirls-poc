// Effects: particles, slashes, beams, explosions, shields, damage numbers. All canvas-2D, mostly additive.
(() => {
  const M = MG;
  const sprites = {};
  const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  // cached soft radial glow sprite
  const glowSprite = (col) => {
    if (sprites[col]) return sprites[col];
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), [r, g, b] = hex(col), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, `rgba(${r},${g},${b},0.85)`);
    gr.addColorStop(0.5, `rgba(${r},${g},${b},0.25)`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    return (sprites[col] = c);
  };
  const glow = (ctx, x, y, r, col, a = 1) => { if (a <= 0 || r <= 0) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(glowSprite(col), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; };

  class FX {
    constructor() { this.fx = []; this.pt = []; this.rand = M.rng(99); }
    clear() { this.fx.length = 0; this.pt.length = 0; }
    // effect: {life, layer:'back'|'front'|'top'|'screen', add:bool, draw(ctx,p,e)}
    add(e) { e.t = 0; e.layer = e.layer || 'front'; this.fx.push(e); return e; }
    update(dt) {
      for (const e of this.fx) e.t += dt;
      this.fx = this.fx.filter((e) => e.t < e.life);
      for (const p of this.pt) {
        p.t += dt; p.vy += p.g * dt; const d = Math.pow(p.drag, dt * 60);
        p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.spin * dt;
        if (p.floor !== undefined && p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; }
      }
      this.pt = this.pt.filter((p) => p.t < p.life);
    }
    draw(ctx, layer) {
      for (const pass of [false, true]) {
        ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
        for (const e of this.fx) if (e.layer === layer && !!e.add === pass) { ctx.save(); e.draw(ctx, e.t / e.life, e); ctx.restore(); }
        if (layer !== 'front') continue;
        for (const p of this.pt) {
          if ((p.kind !== 'smoke' && p.kind !== 'shard' && p.kind !== 'debris') !== pass) continue;
          const k = p.t / p.life;
          if (p.kind === 'spark') {
            const l = p.len * (1 - k * 0.6), v = Math.hypot(p.vx, p.vy) || 1;
            ctx.globalAlpha = 1 - k * k; ctx.strokeStyle = k < 0.3 ? '#fff' : p.col; ctx.lineWidth = p.size * (1 - k);
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - (p.vx / v) * l, p.y - (p.vy / v) * l); ctx.stroke();
          } else if (p.kind === 'glow') glow(ctx, p.x, p.y, p.size * (1 - k * 0.5), p.col, (1 - k) * (p.a || 1));
          else if (p.kind === 'smoke') {
            ctx.globalAlpha = (1 - k) * 0.5 * Math.min(1, k * 8); ctx.fillStyle = p.col;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + k * 1.3), 0, 7); ctx.fill();
          } else { // shard / debris
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = (1 - k * k) * (p.a || 1);
            ctx.fillStyle = p.col; ctx.beginPath(); ctx.moveTo(-p.size, -p.size * 0.5); ctx.lineTo(p.size, 0); ctx.lineTo(-p.size * 0.4, p.size * 0.8); ctx.fill();
            if (p.kind === 'shard') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
            ctx.restore();
          }
        }
        ctx.globalAlpha = 1;
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    p(o) { this.pt.push(Object.assign({ t: 0, vx: 0, vy: 0, g: 0, drag: 1, rot: 0, spin: 0, life: 0.5, size: 3, len: 30, col: '#fff', kind: 'spark' }, o)); }

    // ---- emitters ----
    sparks(x, y, n, col, speed = 900, dir = 0, spread = Math.PI, o = {}) {
      const R = this.rand;
      for (let i = 0; i < n; i++) {
        const a = dir + (R() - 0.5) * 2 * spread, v = speed * (0.25 + R() * 0.9);
        this.p(Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 900, drag: 0.94, life: 0.25 + R() * 0.45, size: 2 + R() * 3.5, len: 20 + R() * 50, col }, o));
      }
    }
    motes(x, y, n, col, rad = 60, speed = 120, o = {}) {
      const R = this.rand;
      for (let i = 0; i < n; i++) {
        const a = R() * 7, d = R() * rad;
        this.p(Object.assign({ kind: 'glow', x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, vx: (R() - 0.5) * speed, vy: -R() * speed, drag: 0.97, life: 0.5 + R() * 0.8, size: 6 + R() * 16, col }, o));
      }
    }
    smoke(x, y, n, col = '#2a2140', rad = 60, o = {}) {
      const R = this.rand;
      for (let i = 0; i < n; i++) this.p(Object.assign({ kind: 'smoke', x: x + (R() - 0.5) * rad * 2, y: y + (R() - 0.5) * rad, vx: (R() - 0.5) * 220, vy: -60 - R() * 200, drag: 0.95, life: 0.9 + R() * 1.3, size: 26 + R() * 50, col }, o));
    }
    shards(x, y, n, col, speed = 700, kind = 'shard', o = {}) {
      const R = this.rand;
      for (let i = 0; i < n; i++) {
        const a = R() * 7, v = speed * (0.3 + R());
        this.p(Object.assign({ kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200, g: 1500, drag: 0.98, spin: (R() - 0.5) * 20, life: 0.6 + R() * 0.7, size: 6 + R() * 16, col }, o));
      }
    }
    ring(x, y, r0, r1, col, life = 0.4, lw = 10, squash = 1, layer = 'front') {
      this.add({ life, layer, add: true, draw: (ctx, p) => {
        const e = M.ease.out3(p); ctx.globalAlpha = 1 - p; ctx.strokeStyle = col; ctx.lineWidth = lw * (1 - p) + 1;
        ctx.beginPath(); ctx.ellipse(x, y, M.lerp(r0, r1, e), M.lerp(r0, r1, e) * squash, 0, 0, 7); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = (lw * (1 - p)) / 3; ctx.stroke();
      } });
    }
    flash(x, y, r, col, life = 0.25) {
      this.add({ life, add: true, draw: (ctx, p) => {
        glow(ctx, x, y, r * (0.6 + p * 0.6), col, 1 - p);
        ctx.globalAlpha = (1 - p) * 0.9; ctx.fillStyle = '#fff'; // 4-point star
        const s = r * (1 - p * 0.5);
        for (const a of [0, Math.PI / 2]) { ctx.save(); ctx.translate(x, y); ctx.rotate(a + 0.3); ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(0, -s * 0.05); ctx.lineTo(s, 0); ctx.lineTo(0, s * 0.05); ctx.fill(); ctx.restore(); }
      } });
    }
    // crescent slash sweeping from angle a0 to a1
    slash(x, y, r, a0, a1, col, life = 0.28, thick = 0.26) {
      this.add({ life, add: true, draw: (ctx, p) => {
        const head = M.lerp(a0, a1, M.ease.out5(Math.min(1, p * 1.7))), tail = M.lerp(a0, a1, M.ease.in2(p));
        const n = 26, fade = 1 - M.ease.in3(p);
        for (const [c, k, a] of [[col, 1, 0.75], ['#ffffff', 0.5, 0.95]]) {
          ctx.beginPath();
          for (let i = 0; i <= n; i++) { const u = i / n, a2 = M.lerp(tail, head, u); ctx.lineTo(x + Math.cos(a2) * r, y + Math.sin(a2) * r); }
          for (let i = n; i >= 0; i--) { const u = i / n, a2 = M.lerp(tail, head, u), rr = r * (1 - thick * k * Math.pow(u, 1.5)); ctx.lineTo(x + Math.cos(a2) * rr, y + Math.sin(a2) * rr); }
          ctx.globalAlpha = a * fade; ctx.fillStyle = c; ctx.fill();
        }
        glow(ctx, x + Math.cos(head) * r * 0.92, y + Math.sin(head) * r * 0.92, r * 0.35, col, fade);
      } });
    }
    // straight piercing streak
    streak(x0, y0, x1, y1, col, life = 0.3, w = 26, layer = 'front') {
      this.add({ life, layer, add: true, draw: (ctx, p) => {
        const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0), f = 1 - M.ease.in2(p), h = M.ease.out5(Math.min(1, p * 2.5));
        ctx.translate(x0, y0); ctx.rotate(a);
        const t0 = L * M.ease.in3(p), t1 = L * h;
        for (const [c, k, al] of [[col, 1, 0.6], ['#fff', 0.4, 1]]) {
          ctx.globalAlpha = al * f; ctx.fillStyle = c; ctx.beginPath();
          ctx.moveTo(t0, 0); ctx.lineTo(t1 - 60, -w * k * f); ctx.lineTo(t1 + 40, 0); ctx.lineTo(t1 - 60, w * k * f); ctx.fill();
        }
        glow(ctx, t1, 0, w * 4, col, f);
      } });
    }
    explosion(x, y, s, col, col2 = '#ffd27a') {
      const R = this.rand;
      this.flash(x, y, 420 * s, col, 0.5);
      this.ring(x, y, 40 * s, 620 * s, col, 0.7, 26 * s);
      this.ring(x, y + 60 * s, 60 * s, 900 * s, '#ffffff', 0.9, 14 * s, 0.22);
      this.sparks(x, y, 70 * s, col2, 1900 * s, 0, Math.PI, { life: 0.5 + R() * 0.6, g: 700 });
      this.sparks(x, y, 40 * s, col, 1300 * s);
      this.shards(x, y, 26 * s, '#3a3348', 1100 * s, 'debris', { floor: 20 });
      for (let i = 0; i < 9; i++) {
        const a = R() * 7, d = R() * 150 * s, dl = R() * 0.3;
        this.add({ life: 0.55 + dl, add: true, draw: (ctx, p) => {
          const q = M.clamp((p * (0.55 + dl) - dl) / 0.55); if (q <= 0) return;
          glow(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, (110 + 130 * q) * s, i % 2 ? col : col2, (1 - q) * 1.2);
        } });
      }
      this.smoke(x, y, 22 * s, '#2a2140', 170 * s);
      this.smoke(x, y, 10 * s, '#5d4a78', 120 * s);
    }
    // floating damage number (world space)
    dmg(x, y, text, o = {}) {
      const R = this.rand, dx = (R() - 0.5) * 60, size = o.size || 74, col = o.col || '#ffffff', col2 = o.col2 || '#ffd34d';
      this.add({ life: o.life || 1.1, layer: 'top', draw: (ctx, p) => {
        const pop = p < 0.14 ? M.lerp(2.2, 1, M.ease.out3(p / 0.14)) : 1, a = p > 0.75 ? 1 - (p - 0.75) / 0.25 : 1;
        ctx.translate(x + dx, y - 70 * M.ease.out3(p)); ctx.scale(pop, pop); ctx.transform(1, 0, -0.18, 1, 0, 0);
        ctx.globalAlpha = a; ctx.font = `900 ${size}px "Arial Black", Impact, "Helvetica Neue", Arial, sans-serif`; ctx.textAlign = 'center';
        ctx.lineJoin = 'round'; ctx.lineWidth = size * 0.2; ctx.strokeStyle = o.stroke || '#1a1038'; ctx.strokeText(text, 0, 0);
        const g = ctx.createLinearGradient(0, -size * 0.8, 0, 0); g.addColorStop(0, col); g.addColorStop(1, col2);
        ctx.fillStyle = g; ctx.fillText(text, 0, 0);
        if (o.tag) { ctx.font = `900 ${size * 0.36}px "Arial Black", Arial, sans-serif`; ctx.lineWidth = size * 0.09; ctx.strokeText(o.tag, 0, -size * 0.92); ctx.fillStyle = o.tagCol || '#ff5a7a'; ctx.fillText(o.tag, 0, -size * 0.92); }
      } });
    }
  }
  M.FX = FX;
  M.glow = glow;

  // thruster flame: additive teardrop along direction (dx,dy)
  M.flame = (ctx, x, y, ang, len, w, col, t) => {
    const fl = 0.8 + 0.2 * Math.sin(t * 47 + x) + 0.1 * Math.sin(t * 91);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    for (const [c, k, a] of [[col, 1, 0.55], ['#ffffff', 0.45, 0.9]]) {
      ctx.globalAlpha = a; ctx.fillStyle = c; ctx.beginPath();
      ctx.moveTo(0, -w * k); ctx.quadraticCurveTo(len * 0.5 * k * fl, -w * k * 0.8, len * k * fl, 0); ctx.quadraticCurveTo(len * 0.5 * k * fl, w * k * 0.8, 0, w * k); ctx.fill();
    }
    ctx.restore();
    glow(ctx, x, y, w * 3.4, col, 0.7);
  };

  // sustained energy beam
  M.beam = (ctx, x0, y0, x1, y1, w, col, t, a = 1) => {
    const ang = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
    ctx.save(); ctx.translate(x0, y0); ctx.rotate(ang);
    const fl = 1 + 0.12 * Math.sin(t * 80);
    for (const [c, k, al] of [[col, 2.6, 0.18], [col, 1.5, 0.45], [col, 1, 0.8], ['#fff', 0.5, 1]]) {
      ctx.globalAlpha = al * a; ctx.fillStyle = c; ctx.beginPath();
      const h = w * k * fl; ctx.moveTo(0, 0);
      for (let i = 0; i <= 24; i++) { const u = i / 24; ctx.lineTo(30 + u * (L - 30), -h * (1 + 0.1 * Math.sin(u * 40 - t * 60 + k))); }
      for (let i = 24; i >= 0; i--) { const u = i / 24; ctx.lineTo(30 + u * (L - 30), h * (1 + 0.1 * Math.sin(u * 36 - t * 50 + k * 2))); }
      ctx.fill();
    }
    ctx.globalAlpha = a * 0.7; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    for (let i = 0; i < 5; i++) { const u = ((t * 2.4 + i / 5) % 1) * L; ctx.beginPath(); ctx.ellipse(u, 0, w * 0.5, w * 2.1, 0, 0, 7); ctx.stroke(); }
    ctx.restore();
    glow(ctx, x0, y0, w * 5, col, a); glow(ctx, x1, y1, w * 7 * fl, col, a); glow(ctx, x1, y1, w * 3.4, '#ffffff', a);
  };

  // hexagonal energy barrier facing +x (or -x when dir=-1)
  M.hexShield = (ctx, x, y, r, col, a, t, dir = 1, hit = 0) => {
    if (a <= 0) return;
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 1.12, 0, -1.25, 1.25); ctx.ellipse(-r * 0.25, 0, r * 0.9, r * 1.12, 0, 1.25, -1.25, true); ctx.clip();
    const s = 30, hgt = s * Math.sqrt(3);
    for (let i = -2; i < 9; i++) for (let j = -8; j < 8; j++) {
      const cx = i * s * 1.5, cy = j * hgt + (i & 1 ? hgt / 2 : 0), d = Math.hypot(cx - r, cy) / r;
      const pulse = 0.35 + 0.3 * Math.sin(t * 6 - d * 5) + hit * Math.max(0, 1 - d * 1.3) * 1.5;
      ctx.beginPath(); for (let k = 0; k < 6; k++) ctx.lineTo(cx + Math.cos((k * Math.PI) / 3) * s * 0.92, cy + Math.sin((k * Math.PI) / 3) * s * 0.92); ctx.closePath();
      ctx.globalAlpha = a * M.clamp(pulse) * 0.35; ctx.fillStyle = col; ctx.fill();
      ctx.globalAlpha = a * M.clamp(pulse + 0.3); ctx.strokeStyle = hit > 0.3 ? '#fff' : col; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.globalAlpha = a; ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 1.12, 0, -1.25, 1.25); ctx.stroke(); ctx.restore();
    glow(ctx, x + dir * r * 0.8, y, r * (0.7 + hit), col, a * (0.35 + hit * 0.6));
  };
})();
