// Painted parallax battlefield: dusk sky, ringed moon, orbital spire, ruined skyline, flooded plaza.
(() => {
  const M = MG;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const W = 1920, H = 1080, LW = 3400;

  M.buildBG = () => {
    const r = M.rng(42), L = {};
    // ---- sky ----
    {
      const [c, x] = mk(2300, 1500); L.sky = c;
      const g = x.createLinearGradient(0, 0, 0, 1500);
      [[0, '#0d0b2b'], [0.3, '#231a55'], [0.52, '#5a2f86'], [0.7, '#c24f86'], [0.82, '#ff8f6b'], [0.9, '#ffd08a'], [1, '#ffe9b8']]
        .forEach((s) => g.addColorStop(s[0], s[1]));
      x.fillStyle = g; x.fillRect(0, 0, 2300, 1500);
      for (let i = 0; i < 420; i++) { // stars
        const y = Math.pow(r(), 1.8) * 900, a = (1 - y / 900) * (0.3 + r() * 0.7);
        x.fillStyle = `rgba(255,${230 + r() * 25},${220 + r() * 35},${a})`;
        const s = r() < 0.06 ? 2.4 : 0.6 + r() * 1.1; x.beginPath(); x.arc(r() * 2300, y, s, 0, 7); x.fill();
      }
      // ringed moon
      const mx = 1560, my = 420, mr = 210;
      let rg = x.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 2.6);
      rg.addColorStop(0, 'rgba(255,190,220,0.4)'); rg.addColorStop(1, 'rgba(255,160,200,0)');
      x.fillStyle = rg; x.fillRect(mx - 600, my - 600, 1200, 1200);
      const ring = (front) => {
        x.save(); x.translate(mx, my); x.rotate(-0.38); x.scale(1, 0.2);
        x.beginPath(); x.rect(-600, front ? 0 : -600, 1200, 600); x.clip();
        for (let i = 0; i < 5; i++) { x.strokeStyle = `rgba(255,${214 - i * 14},${236 - i * 6},${0.5 - i * 0.07})`; x.lineWidth = 16 - i * 2; x.beginPath(); x.arc(0, 0, mr * 1.45 + i * 24, 0, 7); x.stroke(); }
        x.restore();
      };
      ring(false);
      rg = x.createRadialGradient(mx - 70, my - 80, 20, mx, my, mr);
      rg.addColorStop(0, '#fff3f0'); rg.addColorStop(0.6, '#f1b9d6'); rg.addColorStop(1, '#8d5fae');
      x.fillStyle = rg; x.beginPath(); x.arc(mx, my, mr, 0, 7); x.fill();
      x.save(); x.beginPath(); x.arc(mx, my, mr, 0, 7); x.clip();
      for (let i = 0; i < 26; i++) { x.fillStyle = `rgba(120,70,150,${0.08 + r() * 0.12})`; x.beginPath(); x.ellipse(mx - mr + r() * mr * 2, my - mr + r() * mr * 2, 12 + r() * 50, 8 + r() * 30, r() * 3, 0, 7); x.fill(); }
      x.fillStyle = 'rgba(30,14,70,0.5)'; x.beginPath(); x.arc(mx + 90, my + 70, mr * 1.1, 0, 7); x.fill();
      x.restore();
      ring(true);
      // clouds: soft banks lit from below
      x.filter = 'blur(14px)';
      for (let i = 0; i < 70; i++) {
        const cy = 620 + r() * 620, cx = r() * 2300, w = 140 + r() * 380, t = (cy - 620) / 620;
        x.fillStyle = `rgba(${M.lerp(70, 255, t)},${M.lerp(40, 150, t)},${M.lerp(120, 130, t)},${0.16 + r() * 0.2})`;
        x.beginPath(); x.ellipse(cx, cy, w, 14 + r() * 30, 0, 0, 7); x.fill();
        x.fillStyle = `rgba(255,${200 + r() * 40},170,${0.1 + t * 0.2})`;
        x.beginPath(); x.ellipse(cx + 20, cy + 14, w * 0.8, 6 + r() * 10, 0, 0, 7); x.fill();
      }
      x.filter = 'none';
    }
    // ---- skyline layers ----
    const skyline = (col, lit, hmin, hmax, wmin, wmax, haze) => {
      const [c, x] = mk(LW, 900);
      let px = -40;
      while (px < LW) {
        const w = wmin + r() * (wmax - wmin), h = hmin + Math.pow(r(), 1.6) * (hmax - hmin), top = 900 - h;
        x.fillStyle = col; x.beginPath(); x.moveTo(px, 900); x.lineTo(px, top + r() * 30);
        const n = 2 + Math.floor(r() * 4); // broken roofline
        for (let i = 1; i <= n; i++) x.lineTo(px + (w * i) / n, top + (r() < 0.45 ? r() * 90 : 0));
        x.lineTo(px + w, 900); x.fill();
        if (r() < 0.5) { x.fillRect(px + w * 0.3, top - 30 - r() * 60, 3 + r() * 5, 100); } // antenna / rebar
        for (let i = 0; i < h / 22; i++) for (let j = 0; j < w / 20; j++) if (r() < lit) {
          x.fillStyle = r() < 0.7 ? 'rgba(255,190,110,0.8)' : 'rgba(140,240,255,0.8)';
          x.fillRect(px + 6 + j * 20, top + 40 + i * 22, 7, 9);
        }
        px += w + (r() < 0.25 ? 30 + r() * 120 : -4);
      }
      const g = x.createLinearGradient(0, 300, 0, 900);
      g.addColorStop(0, 'rgba(255,150,130,0)'); g.addColorStop(1, haze);
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(0, 0, LW, 900);
      return [c, x];
    };
    {
      const [c, x] = skyline('#5a3b86', 0.015, 80, 360, 60, 150, 'rgba(255,150,130,0.75)'); L.far = c;
      x.globalCompositeOperation = 'destination-over';
      // orbital spire
      const sx = 1180; let g = x.createLinearGradient(sx - 40, 0, sx + 40, 0);
      g.addColorStop(0, '#4b3477'); g.addColorStop(0.5, '#a57fc8'); g.addColorStop(1, '#4b3477');
      x.fillStyle = g; x.beginPath(); x.moveTo(sx - 46, 900); x.lineTo(sx - 7, 0); x.lineTo(sx + 7, 0); x.lineTo(sx + 46, 900); x.fill();
      x.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 7; i++) { const y = 120 + i * 105, w = 12 + i * 5.4; x.fillStyle = '#7a58a8'; x.fillRect(sx - w - 10, y, w * 2 + 20, 7); x.fillStyle = 'rgba(140,240,255,0.9)'; x.fillRect(sx - 2, y + 14, 4, 20); }
    }
    L.mid = skyline('#2f2152', 0.03, 60, 300, 90, 240, 'rgba(190,90,130,0.5)')[0];
    {
      const x = L.mid.getContext('2d'); x.globalCompositeOperation = 'source-over';
      // broken elevated highway
      x.fillStyle = '#261a45';
      for (const [hx, dir] of [[300, 1], [1500, -1], [2500, 1]]) {
        x.save(); x.translate(hx, 640); x.rotate(dir * -0.07);
        x.fillRect(0, 0, 620, 30); x.fillRect(0, -14, 620, 6);
        for (let i = 0; i < 4; i++) x.fillRect(40 + i * 170, 30, 36, 300);
        for (let i = 0; i < 12; i++) x.fillRect(620 + i * 4, 4 + i * i * 0.9, 3, 30 + r() * 40);
        x.restore();
      }
    }
    // ---- flooded plaza floor ----
    {
      const [c, x] = mk(LW, 420); L.floor = c;
      const g = x.createLinearGradient(0, 0, 0, 420);
      [[0, '#ffc79a'], [0.05, '#e7809a'], [0.22, '#7c4aa0'], [0.6, '#2b1f5c'], [1, '#110d2c']].forEach((s) => g.addColorStop(s[0], s[1]));
      x.fillStyle = g; x.fillRect(0, 0, LW, 420);
      for (let i = 0; i < 520; i++) {
        const y = Math.pow(r(), 1.5) * 420, k = y / 420;
        x.fillStyle = r() < 0.6 ? `rgba(255,${190 + r() * 50},${170 + r() * 60},${(1 - k) * 0.3 * r() + 0.02})` : `rgba(20,10,50,${0.12 * r()})`;
        x.beginPath(); x.ellipse(r() * LW, y, (40 + r() * 220) * (0.4 + k), 1 + k * 3.5 * r(), 0, 0, 7); x.fill();
      }
      // cracked slab seams in perspective
      x.strokeStyle = 'rgba(20,10,50,0.35)';
      for (let i = 0; i < 9; i++) { const y = 14 + i * i * 5.2; x.lineWidth = 1 + i * 0.35; x.beginPath(); x.moveTo(0, y); x.lineTo(LW, y); x.stroke(); }
      for (let i = -30; i < 60; i++) { x.lineWidth = 1.4; x.beginPath(); x.moveTo(LW / 2 + i * 60, 0); x.lineTo(LW / 2 + i * 60 * 5, 420); x.stroke(); }
    }
    // ---- foreground silhouettes ----
    {
      const [c, x] = mk(LW, 360); L.fore = c; x.fillStyle = '#0b0820';
      let px = 0;
      while (px < LW) {
        const w = 120 + r() * 380, h = 30 + r() * 150;
        if (r() < 0.6) {
          x.beginPath(); x.moveTo(px, 360); x.lineTo(px + w * 0.1, 360 - h * 0.7); x.lineTo(px + w * 0.35, 360 - h); x.lineTo(px + w * 0.6, 360 - h * 0.8); x.lineTo(px + w * 0.9, 360 - h * 0.3); x.lineTo(px + w, 360); x.fill();
          for (let i = 0; i < 4; i++) { x.save(); x.translate(px + w * (0.2 + r() * 0.5), 360 - h * 0.8); x.rotate(-0.5 + r()); x.fillRect(0, -90 - r() * 90, 4, 180); x.restore(); }
        }
        px += w + r() * 500;
      }
    }
    return L;
  };

  // cam: {x,y,zoom}; drawn in virtual 1920x1080 coordinates. groundY = virtual y of world y=0.
  M.drawBG = (ctx, L, cam, t) => {
    const layer = (img, f, baseY, zf) => {
      const z = 1 + (cam.zoom - 1) * zf;
      const hy = baseY + (-cam.y - 300) * f * 0.9;
      ctx.save(); ctx.translate(W / 2, hy); ctx.scale(z, z);
      ctx.drawImage(img, -img.width / 2 - cam.x * f, -img.height);
      ctx.restore();
    };
    const gz = cam.zoom, gy = (0 - cam.y) * gz + 560; // virtual y of world ground
    ctx.drawImage(L.sky, -190 - cam.x * 0.015, Math.min(0, -420 + (-cam.y - 300) * 0.12 + (cam.zoom - 1) * -40));
    const hz = gy - 78 * gz; // horizon: far edge of the plaza
    layer(L.far, 0.07, hz + 6, 0.25);
    // sun glow on the horizon
    const g = ctx.createRadialGradient(W * 0.3 - cam.x * 0.05, hz, 0, W * 0.3 - cam.x * 0.05, hz, 900);
    g.addColorStop(0, 'rgba(255,225,170,0.75)'); g.addColorStop(0.25, 'rgba(255,150,120,0.3)'); g.addColorStop(1, 'rgba(255,120,120,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
    layer(L.mid, 0.2, hz + 4, 0.5);
    // floor
    ctx.save(); ctx.translate(W / 2, hz); ctx.scale(gz, gz);
    ctx.drawImage(L.floor, -L.floor.width / 2 - cam.x, 0, L.floor.width, 420 * 1.6);
    ctx.restore();
    // shimmer streaks on the water
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 16; i++) {
      const k = (i * 0.618) % 1, y = hz + 12 + k * k * 380 * gz, w = 80 + k * 260;
      const x = ((i * 733 + Math.sin(t * 0.35 + i) * 60 - cam.x * (0.6 + k * 0.5)) % 2400 + 2400) % 2400 - 240;
      ctx.fillStyle = `rgba(255,200,170,${0.05 + 0.06 * Math.sin(t * 1.3 + i * 2) ** 2})`;
      ctx.beginPath(); ctx.ellipse(x, y, w, 1.5 + k * 3, 0, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  M.drawFore = (ctx, L, cam) => {
    const z = 1 + (cam.zoom - 1) * 1.3;
    ctx.save(); ctx.translate(W / 2, H + 40 + (-cam.y - 300) * 1.2); ctx.scale(z, z);
    ctx.drawImage(L.fore, -L.fore.width / 2 - cam.x * 1.5, -L.fore.height);
    ctx.restore();
  };
})();
