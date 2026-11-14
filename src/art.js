// Painting helpers used to author part textures procedurally (no image assets).
(() => {
  const M = MG;
  const A = (M.art = {});
  let S = 1, C = null, noise = null, LW = 1;

  A.begin = (ctx, scale, palette, lw = 1) => { S = scale; C = palette; LW = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; };

  // after a part is painted: optional far-side dimming + painterly grain, both clipped to the paint
  A.finish = (ctx, dim, x, y, w, h) => {
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    if (dim) { ctx.globalAlpha = dim === true ? 0.34 : dim; ctx.fillStyle = C.dim; ctx.fillRect(x, y, w, h); }
    if (!noise) {
      noise = document.createElement('canvas'); noise.width = noise.height = 160;
      const n = noise.getContext('2d'), r = M.rng(7);
      for (let i = 0; i < 2600; i++) {
        n.fillStyle = r() > 0.5 ? `rgba(255,255,255,${r() * 0.5})` : `rgba(20,10,40,${r() * 0.5})`;
        const s = 1 + r() * 5; n.beginPath(); n.ellipse(r() * 160, r() * 160, s, s * (0.3 + r() * 0.5), r() * 3, 0, 7); n.fill();
      }
    }
    ctx.globalAlpha = 0.045; ctx.fillStyle = ctx.createPattern(noise, 'repeat'); ctx.fillRect(x, y, w, h);
    ctx.restore();
  };

  // fill spec: 'color' | ['l',x0,y0,x1,y1,c0,c1,...] | ['r',cx,cy,r,c0,c1,...]
  A.fillOf = (ctx, f) => {
    if (typeof f === 'string') return f;
    let g, cols;
    if (f[0] === 'l') { g = ctx.createLinearGradient(f[1], f[2], f[3], f[4]); cols = f.slice(5); }
    else { g = ctx.createRadialGradient(f[1], f[2], 0, f[1], f[2], f[3]); cols = f.slice(4); }
    cols.forEach((c, i) => g.addColorStop(cols.length === 1 ? 0 : i / (cols.length - 1), c));
    return g;
  };

  // Filled shape with inner (clipped, optionally blurred) shading and a coloured outline.
  // o.in: [[path, fill, blur?, alpha?]], o.line: colour|null, o.lw
  A.shape = (ctx, path, fill, o = {}) => {
    ctx.fillStyle = A.fillOf(ctx, fill); ctx.fill(path);
    if (o.in) {
      ctx.save(); ctx.clip(path);
      for (const it of o.in) {
        ctx.filter = it[2] ? `blur(${it[2] * S}px)` : 'none';
        ctx.globalAlpha = it[3] === undefined ? 1 : it[3];
        ctx.fillStyle = A.fillOf(ctx, it[1]); ctx.fill(it[0]);
      }
      ctx.restore(); ctx.filter = 'none'; ctx.globalAlpha = 1;
    }
    if (o.line !== null) { ctx.strokeStyle = o.line || C.line; ctx.lineWidth = (o.lw || 3) * LW; ctx.stroke(path); }
  };
  // inner rim light + shadow-side rim, clipped to the shape: reads as bevelled metal
  A.bevel = (ctx, path) => {
    ctx.save(); ctx.clip(path);
    ctx.lineWidth = 9 * LW; ctx.strokeStyle = 'rgba(10,8,30,0.28)'; ctx.translate(-1.5, 2); ctx.stroke(path);
    ctx.translate(3, -4); ctx.lineWidth = 5 * LW; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke(path);
    ctx.restore();
  };
  A.outline = (ctx, path, lw = 3) => { ctx.strokeStyle = C.line; ctx.lineWidth = lw * LW; ctx.stroke(path); };
  A.stroke = (ctx, path, color, lw, alpha = 1) => {
    ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke(path); ctx.globalAlpha = 1;
  };
  A.glow = (ctx, path, color, lw, blur = 5) => {
    ctx.save(); ctx.filter = `blur(${blur * S}px)`; ctx.strokeStyle = color; ctx.lineWidth = lw * 2.4; ctx.globalAlpha = 0.8; ctx.stroke(path);
    ctx.restore(); ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 0.45; ctx.stroke(path);
    ctx.strokeStyle = color; ctx.globalAlpha = 0.6; ctx.lineWidth = lw; ctx.stroke(path); ctx.globalAlpha = 1;
  };

  // ---- path builders (all return Path2D) ----
  A.pl = (pts, close = true) => {
    const p = new Path2D();
    pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
    if (close) p.closePath();
    return p;
  };
  // smooth curve through points; a point with a truthy 3rd element is a sharp corner
  A.sm = (pts, close = true, t = 0.5) => {
    const p = new Path2D(), n = pts.length;
    const at = (i) => (close ? pts[(i + n) % n] : pts[M.clamp(i, 0, n - 1)]);
    p.moveTo(pts[0][0], pts[0][1]);
    const segs = close ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const k1 = p1[2] ? 0 : t / 3 * 2, k2 = p2[2] ? 0 : t / 3 * 2;
      p.bezierCurveTo(p1[0] + (p2[0] - p0[0]) * k1 * 0.5, p1[1] + (p2[1] - p0[1]) * k1 * 0.5,
        p2[0] - (p3[0] - p1[0]) * k2 * 0.5, p2[1] - (p3[1] - p1[1]) * k2 * 0.5, p2[0], p2[1]);
    }
    if (close) p.closePath();
    return p;
  };
  // tapered capsule (limb)
  A.cap = (x0, y0, x1, y1, r0, r1) => {
    const a = Math.atan2(y1 - y0, x1 - x0), p = new Path2D();
    p.arc(x0, y0, r0, a + Math.PI / 2, a - Math.PI / 2); p.arc(x1, y1, r1, a - Math.PI / 2, a + Math.PI / 2); p.closePath();
    return p;
  };
  A.el = (cx, cy, rx, ry, rot = 0) => { const p = new Path2D(); p.ellipse(cx, cy, rx, ry || rx, rot, 0, M.TAU); return p; };
  A.rect = (x, y, w, h) => { const p = new Path2D(); p.rect(x, y, w, h); return p; };
  // ribbon around a centre polyline with per-point half-widths; ends in a sharp tip when the last width is 0
  A.ribbon = (c, w) => {
    const L = [], R = [], n = c.length;
    for (let i = 0; i < n; i++) {
      const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      if (w[i] === 0) { L.push([c[i][0], c[i][1], 1]); continue; }
      L.push([c[i][0] - dy * w[i], c[i][1] + dx * w[i]]); R.push([c[i][0] + dy * w[i], c[i][1] - dx * w[i]]);
    }
    return A.sm(L.concat(R.reverse()));
  };
  // transform helper: paint with a temporary translate/rotate
  A.at = (ctx, x, y, deg, fn) => { ctx.save(); ctx.translate(x, y); ctx.rotate(M.rad(deg)); fn(); ctx.restore(); };
})();
