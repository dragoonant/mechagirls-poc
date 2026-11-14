// The directed battle: staging, camera, choreography timeline, HUD and compositing.
(() => {
  const M = MG, E = M.ease, W = 1920, H = 1080;
  const FONT = '"Arial Black", Impact, "Helvetica Neue", Arial, sans-serif';

  class Scene {
    constructor(glr) {
      this.glr = glr; this.tw = new M.Tweens(); this.fx = new M.FX();
      this.bg = M.buildBG();
      this.hero = new M.Char(glr, 'lancer', this.tw);
      this.rival = new M.Char(glr, 'siege', this.tw);
      this.rival.flip = -1;
      this.hero.scale = this.rival.scale = 1.1;
      this.hero.name = 'LYRA'; this.hero.title = 'HALBERD FRAME  HF-07'; this.hero.maxhp = 38400;
      this.rival.name = 'NOX'; this.rival.title = 'SIEGE FRAME  SG-13'; this.rival.maxhp = 61200;
      this.cam = { x: 0, y: -300, zoom: 1, shake: 0, sx: 0, sy: 0 };
      this.rand = M.rng(5); this.showMesh = false;
      this.build(); this.reset();
    }

    reset() {
      const S = this, h = S.hero, r = S.rival;
      S.tw.clear(); S.fx.clear(); S.tl.reset(); S.t = 0; S.freeze = 0;
      Object.assign(S.cam, { x: 0, y: -1250, zoom: 0.9, shake: 0 });
      Object.assign(S, { fade: 1, bars: 1, hud: 0, dark: 0, flashA: 0, speed: 0, speedX: 0.5, speedY: 0.5 });
      S.beam = { a: 0, w: 30 }; S.shield = { a: 0, hit: 0 }; S.cutin = { p: 0 }; S.charge = { a: 0, who: r };
      for (const c of [h, r]) { c.hp = 1; c.hpLag = 1; c.flash = 0; c.trail = 0; c.alpha = 1; c.thrust = 1; c.wglow = 0.35; c.hover = 1; c.smoke = 0; c.setPose('idle'); }
      h.x = -430; h.y = -1700; r.x = 1700; r.y = -24;
      h.warp(); r.warp();
    }

    // ---------- small direction helpers ----------
    camTo(p, dur, ease = E.io3) { this.tw.to(this.cam, p, dur, ease); }
    shake(a) { this.cam.shake = Math.max(this.cam.shake, a); }
    hitstop(s) { this.freeze = Math.max(this.freeze, s); }
    hit(tgt, text, o = {}) {
      const S = this, c = tgt.socket('chest'), dir = tgt.flip;
      tgt.flash = 1; S.tw.to(tgt, { flash: 0 }, 0.3, E.out2);
      tgt.pose('hit', 0.07); if (o.recover !== false) tgt.pose(o.back || 'idle', 0.45, E.io2, 0.4);
      tgt.hp = Math.max(0, tgt.hp - (o.hp || 0)); S.tw.to(tgt, { hpLag: tgt.hp }, 0.6, E.io2, 0.35);
      S.fx.flash(c.x, c.y, o.big ? 300 : 190, o.col || '#ffffff', 0.22);
      S.fx.sparks(c.x, c.y, o.big ? 46 : 26, o.spark || '#ffd27a', 1500, dir > 0 ? Math.PI : 0, 1.1);
      S.fx.ring(c.x, c.y, 20, o.big ? 300 : 190, o.col || '#ffffff', 0.3, 10);
      if (text) S.fx.dmg(c.x - dir * 30, c.y - 150, text, o);
      S.shake(o.shake || 16); S.hitstop(o.stop || 0.07);
    }
    banner(ch, kind, name) {
      const left = ch === this.hero, col = ch.rig.C.accent, glowc = ch.rig.C.glow;
      this.fx.add({ life: 1.7, layer: 'screen', draw: (ctx, p) => {
        const inn = E.out5(M.clamp(p / 0.14)), out = M.clamp((p - 0.85) / 0.15), w = 640;
        const x = left ? -w + inn * (w + 70) - out * 900 : W - inn * (w + 70) + out * 900, y = 250;
        ctx.globalAlpha = 1 - out; ctx.translate(x, y); ctx.transform(1, 0, -0.3, 1, 0, 0);
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(left ? 0 : 1, 'rgba(12,8,34,0.94)'); g.addColorStop(left ? 1 : 0, 'rgba(12,8,34,0.2)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, 92); ctx.fillStyle = col; ctx.fillRect(left ? 0 : w - 12, 0, 12, 92);
        ctx.fillStyle = glowc; ctx.fillRect(0, 88, w * inn, 4);
        ctx.textAlign = left ? 'left' : 'right'; const tx = left ? 34 : w - 34;
        ctx.font = `900 22px ${FONT}`; ctx.fillStyle = glowc; ctx.fillText(`${ch.name}  //  ${kind}`, tx, 30);
        ctx.font = `900 46px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText(name, tx, 76);
      } });
    }
    bigText(text, sub, life = 1.6, col = '#6ff2ff', y = 520) {
      this.fx.add({ life, layer: 'screen', draw: (ctx, p) => {
        const inn = E.out5(M.clamp(p / 0.16)), out = M.clamp((p - 0.82) / 0.18), a = 1 - out;
        ctx.translate(W / 2, y); ctx.transform(1, 0, -0.2, 1, 0, 0);
        ctx.globalAlpha = a * 0.85; ctx.fillStyle = 'rgba(10,6,30,0.8)'; ctx.fillRect(-W, -86 * inn, W * 2, 172 * inn);
        ctx.fillStyle = col; ctx.fillRect(-W, -90 * inn, W * 2, 4); ctx.fillRect(-W, 86 * inn, W * 2, 4);
        ctx.globalAlpha = a; ctx.textAlign = 'center';
        const sc = M.lerp(2.6, 1, inn) + out * 0.3; ctx.scale(sc, sc);
        ctx.font = `900 124px ${FONT}`; ctx.lineWidth = 16; ctx.lineJoin = 'round'; ctx.strokeStyle = '#140a36'; ctx.strokeText(text, 0, 40);
        const g = ctx.createLinearGradient(0, -60, 0, 40); g.addColorStop(0, '#fff'); g.addColorStop(1, col);
        ctx.fillStyle = g; ctx.fillText(text, 0, 40);
        if (sub) { ctx.font = `900 30px ${FONT}`; ctx.fillStyle = '#fff'; ctx.globalAlpha = a * inn; ctx.fillText(sub, 0, 78); }
      } });
    }
    plate(ch, t0) {
      const left = ch === this.hero, C = ch.rig.C;
      this.fx.add({ life: 1.9, layer: 'screen', draw: (ctx, p) => {
        const inn = E.out5(M.clamp(p / 0.2)), out = M.clamp((p - 0.85) / 0.15);
        const x = left ? 160 - (1 - inn) * 500 : W - 160 + (1 - inn) * 500, y = 780;
        ctx.globalAlpha = (1 - out) * inn; ctx.translate(x, y); ctx.transform(1, 0, -0.25, 1, 0, 0); ctx.textAlign = left ? 'left' : 'right';
        ctx.fillStyle = C.accent; ctx.fillRect(left ? -20 : -540, -78, 560 * inn, 6);
        ctx.font = `900 30px ${FONT}`; ctx.fillStyle = C.glow; ctx.fillText(ch.title, 0, -32);
        ctx.font = `900 120px ${FONT}`; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.strokeStyle = '#140a36'; ctx.strokeText(ch.name, 0, 76); ctx.fillStyle = '#fff'; ctx.fillText(ch.name, 0, 76);
      } });
    }

    // ---------- choreography ----------
    build() {
      const S = this, T = (S.tl = new M.Timeline()), h = S.hero, r = S.rival, fx = S.fx, tw = S.tw, cam = S.cam;
      const CY = '#6ff2ff', OR = '#ff8a3c', RD = '#ff4a6a';

      // --- 0.0 OPENING: sky to battlefield, both units arrive ---
      T.at(0, () => { tw.to(S, { fade: 0 }, 0.9); S.camTo({ y: -330, zoom: 0.86 }, 2.3, E.io3); });
      T.at(0.7, () => {
        h.setPose({ lean: -10, chest: -8, head: 10, headX: 0.3, headY: 0.5, legF1: -34, legF2: 56, footF: 30, legB1: 6, legB2: 60, footB: 40, armF1: 44, armF2: -70, weapon: 30, armB1: -50, armB2: -40, wing: 46, flutter: 3, brow: 0.4 });
        h.thrust = 3.5; h.move({ y: -24 }, 1.25, E.out5); h.pose('idle', 0.7, E.io2, 0.95); tw.to(h, { thrust: 1 }, 0.6, E.out2, 1.0);
      });
      T.at(1.9, () => { fx.ring(h.x, 14, 30, 420, CY, 0.7, 12, 0.2, 'back'); fx.smoke(h.x, 0, 8, '#6a5a96', 120); S.shake(8); });
      T.at(1.5, () => { r.setPose('dash'); r.trail = 1; r.thrust = 3; r.move({ x: 430 }, 0.9, E.out5); r.pose('idle', 0.5, E.io2, 0.7); tw.to(r, { trail: 0, thrust: 1 }, 0.3, E.lin, 0.8); });
      T.at(2.3, () => { fx.smoke(r.x + 60, 0, 8, '#6a5a96', 120); fx.sparks(r.x, 0, 14, OR, 700, -Math.PI / 2, 1.2); });
      T.at(2.5, () => { S.plate(h); S.plate(r); S.camTo({ zoom: 0.9 }, 1.4); });
      T.at(4.2, () => { S.bigText('ENGAGE', 'OPERATION  DUSKFALL', 1.3); S.flashA = 0.7; tw.to(S, { flashA: 0 }, 0.4); tw.to(S, { bars: 0, hud: 1 }, 0.5, E.out3); S.camTo({ zoom: 0.93 }, 0.5); });

      // --- 5.7 NOX: triple howitzer, LYRA parries with the lance ---
      T.at(5.7, () => { S.banner(r, 'SKILL', 'TRIPLE HOWITZER'); r.pose('aim', 0.35); S.camTo({ x: 190, zoom: 1.08 }, 0.5); S.charge.who = r; tw.to(S.charge, { a: 1 }, 0.5); tw.to(r, { wglow: 1 }, 0.5); });
      T.at(6.25, () => { h.pose('guard', 0.25); S.camTo({ x: -40, zoom: 0.98 }, 0.6); });
      [6.5, 6.78, 7.06].forEach((t, i) => {
        T.at(t, () => {
          const m = r.socket('weaponTip'), tip = h.socket('weaponBase');
          const tx = tip.x + 60 + i * 12, ty = tip.y - 40 + i * 34;
          S.charge.a = 0.2; r.pose('recoil', 0.05, E.out2); r.pose('aim', 0.2, E.io2, 0.07); r.move({ x: r.x + 14 }, 0.1); S.shake(9);
          fx.flash(m.x, m.y, 190, OR, 0.16); fx.sparks(m.x, m.y, 12, OR, 900, Math.PI, 0.5); fx.smoke(m.x + 40, m.y, 3, '#4a3f66', 30);
          fx.add({ life: 0.15, add: true, draw: (ctx, p) => { // shell
            const x = M.lerp(m.x, tx, p), y = M.lerp(m.y, ty, p);
            M.glow(ctx, x, y, 70, OR, 1); ctx.strokeStyle = '#fff'; ctx.lineWidth = 9; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 170, y + (m.y - ty) * 0.2); ctx.stroke();
            ctx.strokeStyle = OR; ctx.globalAlpha = 0.5; ctx.lineWidth = 22; ctx.stroke();
          } });
        });
        T.at(t + 0.15, () => {
          const tip = h.socket('weaponBase'), tx = tip.x + 60 + i * 12, ty = tip.y - 40 + i * 34;
          h.set({ weapon: 150 + (i % 2 ? 26 : -22), armF1: -20 + (i % 2 ? -14 : 12) }, 0.07, E.out3); h.set({ weapon: 150, armF1: -20 }, 0.18, E.io2, 0.08);
          fx.flash(tx, ty, 170, CY, 0.2); fx.sparks(tx, ty, 26, '#ffe3a0', 1500, i % 2 ? -0.9 : 0.9, 0.7);
          fx.slash(tx - 40, ty, 150, i % 2 ? 0.9 : -0.9, i % 2 ? -0.9 : 0.9, CY, 0.22);
          fx.dmg(h.x + 60, ty - 120, ['412', '388', '455'][i], { size: 46, col2: '#bfe9ff', tag: i === 0 ? 'PARRY' : null, tagCol: CY });
          h.hp -= 0.011; h.hpLag = h.hp; h.move({ x: h.x - 12 }, 0.1); S.shake(12); S.hitstop(0.05);
        });
      });
      T.at(7.5, () => { tw.to(S.charge, { a: 0 }, 0.2); tw.to(r, { wglow: 0.35 }, 0.4); r.pose('idle', 0.5, E.io2); r.move({ x: 430 }, 0.5, E.io2); h.pose('idle', 0.4, E.io2); h.move({ x: -430 }, 0.4, E.io2); });

      // --- 8.1 LYRA: Comet Thrust, three-hit rush ---
      T.at(8.1, () => { S.banner(h, 'SKILL', 'COMET THRUST'); h.pose('windup', 0.32, E.out3); S.camTo({ x: -260, zoom: 1.16 }, 0.4); tw.to(h, { wglow: 1, thrust: 3 }, 0.3); fx.motes(h.x, -300, 16, CY, 160, 260); });
      T.at(8.62, () => { h.pose('dash', 0.07); h.trail = 1; h.move({ x: 10 }, 0.2, E.in2); S.camTo({ x: 190, zoom: 1.06 }, 0.3, E.out3); tw.to(S, { speed: 1 }, 0.1); S.speedX = 0.7; S.speedY = 0.5; fx.ring(-430, 10, 30, 380, CY, 0.5, 10, 0.2, 'back'); fx.smoke(-470, 0, 6, '#6a5a96', 80); });
      T.at(8.82, () => {
        h.pose('thrust', 0.05); const c = r.socket('chest');
        fx.streak(h.x - 250, c.y, c.x + 520, c.y, CY, 0.36, 34);
        S.hit(r, '2,481', { hp: 0.09, stop: 0.12, shake: 22, recover: false, col: CY }); r.move({ x: 480 }, 0.25, E.out3); tw.to(S, { speed: 0 }, 0.3);
      });
      T.at(9.14, () => {
        h.pose('slashUp', 0.09, E.out3); h.move({ x: 60, y: -70 }, 0.12, E.out3); const c = r.socket('chest');
        fx.slash(c.x - 110, c.y + 40, 310, 0.9, -1.5, CY, 0.3);
        S.hit(r, '1,912', { hp: 0.07, stop: 0.09, recover: false, col: CY }); r.move({ x: 520, y: -70 }, 0.2, E.out3);
      });
      T.at(9.46, () => {
        h.pose('slashDown', 0.08, E.out3); h.move({ x: 120, y: -24 }, 0.12, E.in2); const c = r.socket('chest');
        fx.slash(c.x - 150, c.y - 60, 340, -1.7, 1.0, '#ffffff', 0.32, 0.34); fx.ring(c.x, 10, 40, 520, CY, 0.5, 14, 0.22, 'back');
        S.hit(r, '4,240', { hp: 0.14, stop: 0.16, shake: 30, big: true, col: CY, tag: 'CRITICAL', size: 92, back: 'idle' }); r.move({ x: 600, y: -24 }, 0.35, E.out3);
        S.flashA = 0.4; tw.to(S, { flashA: 0 }, 0.25);
      });
      T.at(9.95, () => { h.set({ lean: -18, chest: -10, legF1: -50, legF2: 70, legB1: -10, legB2: 60, armF1: 40, armF2: -80, weapon: 60, wing: 34, flutter: 2 }, 0.14); h.move({ x: -430 }, 0.5, E.io2); S.camTo({ x: 0, zoom: 0.92 }, 0.6); tw.to(h, { trail: 0, wglow: 0.35, thrust: 1 }, 0.5, E.lin, 0.3); });
      T.at(10.4, () => { h.pose('idle', 0.45, E.io2); r.move({ x: 430 }, 0.7, E.io2); });

      // --- 11.2 NOX: Cinder Ray beam vs LYRA's aegis barrier ---
      T.at(11.2, () => { S.banner(r, 'BURST', 'CINDER RAY'); r.pose('charge', 0.5, E.out3); r.set({ brow: 1, mouth: 0.7 }, 0.2); S.camTo({ x: 250, zoom: 1.16 }, 0.5); tw.to(S, { dark: 0.35 }, 0.4); S.charge.who = r; tw.to(S.charge, { a: 2.2 }, 1.1, E.in2); tw.to(r, { wglow: 1.6 }, 1); });
      T.run(11.3, 1.0, () => { if (S.rand() < 0.6) { const m = r.socket('weaponTip'), a = S.rand() * 7, d = 160 + S.rand() * 120; fx.p({ kind: 'glow', x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, vx: -Math.cos(a) * d * 3.2, vy: -Math.sin(a) * d * 3.2, life: 0.3, size: 20, col: OR }); } S.shake(3); });
      T.at(12.0, () => { h.pose('guard', 0.25); h.set({ weapon: 120, armB1: -96, armB2: -20 }, 0.25); tw.to(S.shield, { a: 1 }, 0.2); fx.ring(h.x + 150, -330, 20, 260, CY, 0.35, 8); S.camTo({ x: 0, zoom: 0.86 }, 0.45, E.out3); });
      T.at(12.4, () => { r.pose('recoil', 0.06); r.set({ wing: 46, flutter: 3 }, 0.1); S.beam.a = 1; S.beam.w = 6; tw.to(S.beam, { w: 44 }, 0.12, E.out3); S.flashA = 0.6; tw.to(S, { flashA: 0 }, 0.3); r.move({ x: 480 }, 1.3, E.out2); h.move({ x: -560 }, 1.3, E.lin); tw.to(h, { hp: h.hp - 0.3 }, 1.3, E.lin); r.thrust = 3; h.thrust = 3.5; });
      T.run(12.4, 1.3, (p) => {
        S.shake(11); S.shield.hit = 0.6 + 0.4 * Math.sin(S.t * 50); h.hpLag = h.hp;
        const sx = h.x + 215, sy = S.beamY;
        fx.sparks(sx, sy, 3, OR, 1300, (S.rand() - 0.5) * 3, 0.5, { life: 0.3 }); if (S.rand() < 0.3) fx.motes(sx, sy, 1, OR, 30, 500);
        if (p > 0.75) S.shield.a = 0.55 + 0.45 * Math.sin(S.t * 70);
      });
      T.at(13.7, () => {
        tw.to(S.beam, { a: 0, w: 4 }, 0.16); tw.to(S.charge, { a: 0 }, 0.2); tw.to(r, { wglow: 0.35, thrust: 1 }, 0.4); tw.to(h, { thrust: 1 }, 0.4);
        const sx = h.x + 190, sy = S.beamY; S.shield.a = 0; S.shield.hit = 0;
        fx.shards(sx, sy, 34, CY, 900); fx.flash(sx, sy, 300, CY, 0.3); fx.ring(sx, sy, 30, 340, CY, 0.4, 12);
        S.hit(h, '5,620', { hp: 0.06, stop: 0.12, shake: 26, col: OR, col2: '#ff9a7a', tag: 'BARRIER BREAK', tagCol: OR, size: 80, recover: false });
        h.move({ x: -600 }, 0.4, E.out3); tw.to(S, { dark: 0 }, 0.5);
      });
      T.at(14.25, () => { r.pose('idle', 0.6, E.io2); r.move({ x: 430 }, 0.6, E.io2); h.pose('idle', 0.6, E.io2); h.set({ brow: 1, mouth: 0 }, 0.6); h.move({ x: -430 }, 0.7, E.io2); S.camTo({ x: 0, zoom: 0.92 }, 0.7); fx.smoke(h.x + 100, -300, 6, '#5d4a78', 80); });

      // --- 15.2 LYRA ULTIMATE: Starfall Halberd ---
      T.at(15.2, () => { tw.to(S, { dark: 0.72 }, 0.25); h.pose('charge', 0.45, E.outBack); h.set({ headX: 0.1, headY: 0, head: 0, mouth: 0, brow: 1 }, 0.3); tw.to(S.cutin, { p: 1 }, 0.28, E.out5); S.camTo({ x: -330, zoom: 1.12 }, 0.5); tw.to(h, { wglow: 2, thrust: 3 }, 0.5); S.charge.who = h; });
      T.run(15.2, 1.7, () => { if (S.rand() < 0.7) fx.motes(h.x + (S.rand() - 0.5) * 300, -60, 1, CY, 30, 60, { vy: -500 - S.rand() * 500, life: 0.7 }); });
      T.at(16.0, () => { h.set({ mouth: 0.9 }, 0.12); });
      T.at(16.75, () => tw.to(S.cutin, { p: 0 }, 0.18, E.in2));
      T.at(16.95, () => {
        h.setPose({ lean: -24, chest: -8, head: -30, headX: 0.3, legF1: 10, legF2: 30, footF: 50, legB1: 26, legB2: 44, footB: 50, armF1: -150, armF2: -20, weapon: 80, armB1: 60, armB2: -30, wing: 50, flutter: 3, brow: 1, mouth: 0.6 });
        h.trail = 1; h.move({ y: -1900, x: -520 }, 0.42, E.in3); fx.ring(h.x, 12, 40, 560, CY, 0.6, 16, 0.2, 'back'); fx.smoke(h.x, 0, 12, '#6a5a96', 160); fx.sparks(h.x, 0, 30, CY, 1200, -Math.PI / 2, 1.3); S.shake(18);
        S.camTo({ x: 240, y: -470, zoom: 0.8 }, 0.7, E.out3); tw.to(S, { dark: 0.45 }, 0.4);
      });
      T.at(17.4, () => { r.pose('aim', 0.3); r.set({ head: 26, headY: -1, headX: 0.1, brow: -0.7, mouth: 0.7, weapon: 110, armF1: -70, lean: -10 }, 0.35); });
      T.at(17.65, () => { fx.flash(-330, -1010, 240, CY, 0.5); fx.ring(-330, -1010, 10, 200, '#fff', 0.5, 6); });
      T.at(18.1, () => {
        h.x = -560; h.y = -1300; h.setPose('skyDive'); h.warp(); h.trail = 1;
        h.move({ x: r.x - 290, y: -150 }, 0.24, E.in2); tw.to(S, { speed: 1 }, 0.1); S.speedX = 0.72; S.speedY = 0.62;
        fx.streak(-560, -1300, r.x + 40, -90, CY, 0.5, 60, 'back');
      });
      T.at(18.34, () => {
        const ix = r.x - 20, iy = -170;
        S.hitstop(0.24); S.flashA = 1; tw.to(S, { flashA: 0 }, 0.7, E.out2); tw.to(S, { speed: 0, dark: 0 }, 0.5);
        fx.explosion(ix, iy, 1.7, CY, '#ffffff');
        fx.add({ life: 1.0, add: true, layer: 'back', draw: (ctx, p) => { // pillar of light
          const w = 260 * (1 - E.in2(p)) + 10, g = ctx.createLinearGradient(ix - w, 0, ix + w, 0);
          g.addColorStop(0, 'rgba(111,242,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${1 - p})`); g.addColorStop(1, 'rgba(111,242,255,0)');
          ctx.fillStyle = g; ctx.fillRect(ix - w, -2600, w * 2, 2640);
        } });
        S.shake(60); h.pose('slashDown', 0.05); tw.to(h, { trail: 0, wglow: 0.5, thrust: 1 }, 0.4);
        S.hit(r, '48,930', { hp: 1, stop: 0.24, shake: 60, big: true, col: CY, size: 132, tag: 'OVERKILL', life: 1.8, recover: false });
        r.set({ weapon: 20 }, 0.1); r.move({ x: 700, y: -90 }, 0.5, E.out3); r.move({ y: -4 }, 0.4, E.in2, 0.5);
        S.camTo({ x: 300, y: -330, zoom: 0.8 }, 0.5, E.out3);
      });
      T.at(18.75, () => S.bigText('BREAK', null, 1.2, '#ffd34d'));
      T.at(19.25, () => { r.pose('kneel', 0.5, E.io2); tw.to(r, { hover: 0, smoke: 1, thrust: 0, wglow: 0 }, 0.4); fx.ring(r.x, 14, 20, 300, '#ffffff', 0.5, 8, 0.2, 'back'); fx.smoke(r.x, 0, 8, '#6a5a96', 100); S.shake(10); });
      T.at(19.5, () => { h.pose('idle', 0.6, E.io2); h.move({ y: -24 }, 0.6, E.io2); S.camTo({ x: 250, zoom: 0.9 }, 1.0); });
      // --- 20.6 victory ---
      T.at(20.6, () => { h.pose('victory', 0.7, E.outBack); S.camTo({ x: 150, y: -350, zoom: 1.22 }, 1.4, E.io3); tw.to(S, { hud: 0 }, 0.4); fx.motes(h.x, -300, 24, CY, 220, 200); });
      T.at(21.3, () => { S.bigText('MISSION COMPLETE', 'RANK  S   //   TURNS 4   //   NO UNITS LOST', 2.6, '#6ff2ff', 850); tw.to(S, { bars: 1 }, 0.6); });
      T.at(24.3, () => tw.to(S, { fade: 1 }, 0.7));
      T.at(25.2, () => {});
    }

    get duration() { return this.tl.end; }

    update(dt) {
      const S = this;
      let sdt = dt;
      if (S.freeze > 0) { S.freeze -= dt; sdt = dt * 0.04; }
      S.t += sdt;
      S.tl.update(sdt); S.tw.update(sdt);
      for (const c of [S.hero, S.rival]) {
        c.update(sdt);
        if (c.smoke > 0 && S.rand() < 0.25 * c.smoke) { const p = c.socket('chest'); S.fx.smoke(p.x + (S.rand() - 0.5) * 120, p.y - 30, 1, '#2a2140', 30, { size: 18 + S.rand() * 22 }); if (S.rand() < 0.3) S.fx.sparks(p.x, p.y, 3, '#ffd27a', 500); }
      }
      S.fx.update(dt * (S.freeze > 0 ? 0.25 : 1));
      const cm = S.cam; cm.shake *= Math.pow(0.86, dt * 60);
      cm.sx = (S.rand() - 0.5) * 2 * cm.shake; cm.sy = (S.rand() - 0.5) * 2 * cm.shake;
    }

    camMatrix(k) {
      const c = this.cam, z = c.zoom;
      return [z * k, 0, 0, z * k, (960 - c.x * z + c.sx) * k, (560 - c.y * z + c.sy) * k];
    }

    // k = device pixels per virtual pixel
    render(ctx, k) {
      const S = this, cam = S.cam, t = S.t, px = S.camMatrix(k), h = S.hero, r = S.rival;
      const virt = () => ctx.setTransform(k, 0, 0, k, 0, 0), world = () => ctx.setTransform(px[0], 0, 0, px[3], px[4], px[5]);
      virt(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      M.drawBG(ctx, S.bg, { x: cam.x - cam.sx, y: cam.y - cam.sy, zoom: cam.zoom }, t);
      if (S.dark > 0) { ctx.fillStyle = `rgba(8,4,30,${S.dark})`; ctx.fillRect(0, 0, W, H); }

      // ground shadows
      world();
      for (const c of [r, h]) {
        const hgt = M.clamp(1 - (-c.y - 24) / 700); if (hgt <= 0) continue;
        ctx.fillStyle = `rgba(10,5,35,${0.5 * hgt * c.alpha})`; ctx.beginPath(); ctx.ellipse(c.x, 22, 150 * (0.5 + hgt * 0.5), 20, 0, 0, 7); ctx.fill();
      }
      S.fx.draw(ctx, 'back');
      // thrusters + charge glow (behind the units)
      ctx.globalCompositeOperation = 'lighter';
      for (const c of [r, h]) {
        const C = c.rig.C;
        if (c.thrust > 0.02) for (const n of ['footB', 'footF']) {
          const s = c.socket(n), m = s.bone.m, a = Math.atan2(m[3], m[2]);
          M.flame(ctx, s.x, s.y, a, 46 * c.thrust, 9 + c.thrust * 2, C.glow, t + (n === 'footB' ? 3 : 0));
        }
        for (const n in c.def.sockets) if (n.startsWith('wing')) {
          const s = c.socket(n), b = s.bone, o = M.mapply(b.m, b.px, b.py);
          if (c.variant === 'lancer') M.flame(ctx, s.x, s.y, Math.atan2(s.y - o[1], s.x - o[0]), 26 + 30 * c.thrust, 5 + c.thrust, C.glow, t + s.x);
          else M.glow(ctx, s.x, s.y, 22 + 20 * c.thrust, C.glow, 0.5 * c.thrust);
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // units (+ water reflections)
      const order = S.t > 15 && S.t < 19 ? [r, h] : [r, h];
      for (const c of order) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        c.draw(ctx, px);
        const gy = px[3] * 26 + px[5]; // pixel y of the waterline
        if (c.y > -500 && c.alpha > 0.5) {
          ctx.save(); ctx.beginPath(); ctx.rect(0, gy, ctx.canvas.width, ctx.canvas.height - gy); ctx.clip();
          ctx.globalAlpha = 0.2; ctx.translate(0, gy * 2); ctx.scale(1, -1); ctx.drawImage(S.glr.canvas, 0, 0); ctx.restore(); ctx.globalAlpha = 1;
        }
      }
      world();
      // weapon energy + muzzle charge + beam + barrier
      ctx.globalCompositeOperation = 'lighter';
      for (const c of [r, h]) {
        const a = c.socket('weaponBase'), b = c.socket('weaponTip'), C = c.rig.C, g = c.wglow * (0.85 + 0.15 * Math.sin(t * 30));
        if (g > 0.02) {
          ctx.lineCap = 'round'; ctx.strokeStyle = C.glow;
          ctx.globalAlpha = Math.min(1, 0.22 * g); ctx.lineWidth = 34 + g * 12; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          ctx.globalAlpha = Math.min(1, 0.5 * g); ctx.lineWidth = 9; ctx.stroke(); ctx.globalAlpha = 1;
          M.glow(ctx, b.x, b.y, 40 + 46 * g, C.glow, Math.min(1, 0.5 * g));
        }
      }
      if (S.charge.a > 0.01) { const m = S.charge.who.socket('weaponTip'), a = S.charge.a; M.glow(ctx, m.x, m.y, 90 + 90 * a + Math.sin(t * 40) * 14, S.charge.who.rig.C.glow, Math.min(1, a)); M.glow(ctx, m.x, m.y, 40 * a, '#ffffff', Math.min(1, a)); }
      const mz = r.socket('weaponTip'); S.beamY = mz.y;
      if (S.beam.a > 0.01) M.beam(ctx, mz.x, mz.y, h.x + 215, mz.y, S.beam.w, '#ff8a3c', t, S.beam.a);
      M.hexShield(ctx, h.x + 20, -330, 210, '#6ff2ff', S.shield.a, t, 1, S.shield.hit);
      ctx.globalCompositeOperation = 'source-over';
      S.fx.draw(ctx, 'front');
      if (S.showMesh) { world(); h.rig.debug(ctx, 0.7); r.rig.debug(ctx, 0.7); }

      virt();
      M.drawFore(ctx, S.bg, cam);
      // drifting embers
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 36; i++) {
        const u = (i * 0.6180339) % 1, v = (i * 0.754877) % 1, d = 0.4 + u * 1.2;
        const x = (((u * 2600 - cam.x * d * 0.6 + t * (18 + v * 30)) % 2100) + 2100) % 2100 - 90, y = (((v * 1300 - t * (22 + u * 34) - cam.y * d * 0.3) % 1180) + 1180) % 1180 - 50;
        M.glow(ctx, x + Math.sin(t * 1.3 + i) * 16, y, 5 + d * 7, i % 3 ? '#ffb27a' : '#8fe9ff', 0.35 + 0.3 * Math.sin(t * 2 + i * 1.7));
      }
      ctx.globalCompositeOperation = 'source-over';
      world(); S.fx.draw(ctx, 'top'); virt();
      S.drawSpeed(ctx); S.drawVignette(ctx);
      if (S.flashA > 0.004) { ctx.fillStyle = `rgba(255,255,255,${M.clamp(S.flashA)})`; ctx.fillRect(0, 0, W, H); }
      S.drawCutin(ctx, k);
      S.drawHUD(ctx);
      S.fx.draw(ctx, 'screen');
      virt();
      if (S.bars > 0.004) { ctx.fillStyle = '#05030f'; ctx.fillRect(0, 0, W, 92 * S.bars); ctx.fillRect(0, H - 92 * S.bars, W, 92 * S.bars); }
      if (S.fade > 0.004) { ctx.fillStyle = `rgba(5,3,15,${M.clamp(S.fade)})`; ctx.fillRect(0, 0, W, H); }
    }

    drawVignette(ctx) {
      if (!this.vg) { this.vg = ctx.createRadialGradient(W / 2, H / 2, 420, W / 2, H / 2, 1150); this.vg.addColorStop(0, 'rgba(10,4,40,0)'); this.vg.addColorStop(1, 'rgba(10,4,40,0.62)'); }
      ctx.fillStyle = this.vg; ctx.fillRect(0, 0, W, H);
    }
    drawSpeed(ctx) {
      const a = this.speed; if (a < 0.01) return;
      const fx = W * this.speedX, fy = H * this.speedY, n = 70, t = this.t;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#dff9ff';
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * M.TAU + Math.sin(i * 12.9898 + Math.floor(t * 30) * 4.1) * 0.08, len = 300 + ((i * 7919) % 500);
        const r0 = 420 + ((i * 104729 + Math.floor(t * 30) * 331) % 380), w = 0.006 + ((i * 31) % 7) * 0.002;
        ctx.globalAlpha = a * (0.25 + ((i * 17) % 10) * 0.05);
        ctx.beginPath(); ctx.moveTo(fx + Math.cos(ang) * r0, fy + Math.sin(ang) * r0);
        ctx.lineTo(fx + Math.cos(ang - w) * (r0 + len + 1400), fy + Math.sin(ang - w) * (r0 + len + 1400));
        ctx.lineTo(fx + Math.cos(ang + w) * (r0 + len + 1400), fy + Math.sin(ang + w) * (r0 + len + 1400)); ctx.fill();
      }
      ctx.restore();
    }

    // ultimate cut-in: slanted panel with a live close-up of the rig
    drawCutin(ctx, k) {
      const p = this.cutin.p; if (p < 0.01) return;
      const S = this, h = S.hero, t = S.t, hh = 210 * p, cy = 470, sl = 0.22;
      const path = () => { ctx.beginPath(); ctx.moveTo(-40, cy - hh + W * sl * 0.5); ctx.lineTo(W + 40, cy - hh - W * sl * 0.5); ctx.lineTo(W + 40, cy + hh - W * sl * 0.5); ctx.lineTo(-40, cy + hh + W * sl * 0.5); ctx.closePath(); };
      ctx.save(); path(); ctx.clip();
      const g = ctx.createLinearGradient(0, cy - 300, W, cy + 300);
      g.addColorStop(0, '#0b1c6b'); g.addColorStop(0.5, '#2f6df0'); g.addColorStop(1, '#bff6ff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 46; i++) { // streaming speed lines along the slant
        const u = ((i * 0.618 + t * (1.2 + (i % 5) * 0.5)) % 1), y = ((i * 0.381) % 1) * 560 - 280, len = 200 + (i % 7) * 90;
        ctx.globalAlpha = 0.12 + (i % 4) * 0.07; ctx.save(); ctx.translate(W * 1.2 - u * W * 1.5, cy + y - (W * 1.2 - u * W * 1.5 - W / 2) * sl); ctx.rotate(-Math.atan(sl)); ctx.fillRect(0, 0, len, 2 + (i % 3) * 3); ctx.restore();
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      // close-up camera on the head
      const hd = h.socket('head'), z = 2.5 * k, slide = (1 - p) * -500 + Math.sin(t * 0.9) * 10 + (t - 15.2) * 26;
      const cm = [z, 0, 0, z, (760 + slide) * k - hd.x * z, (cy + 40) * k - hd.y * z];
      h.rig.render(cm, { flash: [1, 1, 1, 0] });
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(S.glr.canvas, 0, 0); ctx.setTransform(k, 0, 0, k, 0, 0);
      // title
      ctx.translate(1180 + (1 - p) * 600, cy - 30); ctx.rotate(-Math.atan(sl)); ctx.transform(1, 0, -0.2, 1, 0, 0);
      ctx.textAlign = 'left'; ctx.font = `900 34px ${FONT}`; ctx.fillStyle = '#0b1c6b'; ctx.fillText('ULTIMATE  //  LIMIT RELEASE', 4, -74);
      ctx.font = `900 96px ${FONT}`; ctx.lineJoin = 'round'; ctx.lineWidth = 14; ctx.strokeStyle = '#0b1250';
      ctx.strokeText('STARFALL', 0, 14); ctx.strokeText('HALBERD', 60, 104);
      ctx.fillStyle = '#fff'; ctx.fillText('STARFALL', 0, 14); ctx.fillStyle = '#ffe27a'; ctx.fillText('HALBERD', 60, 104);
      ctx.restore();
      ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; path(); ctx.stroke(); ctx.restore();
    }

    drawHUD(ctx) {
      const S = this, a = S.hud; if (a < 0.01) return;
      const unit = (c, left) => {
        const C = c.rig.C, w = 560;
        ctx.save(); ctx.globalAlpha = a; ctx.translate(left ? 70 : W - 70, 64 - (1 - a) * 120); if (!left) ctx.scale(-1, 1); ctx.transform(1, 0, -0.3, 1, 0, 0);
        ctx.fillStyle = 'rgba(10,6,30,0.78)'; ctx.fillRect(-10, -8, w + 20, 86);
        ctx.fillStyle = C.accent; ctx.fillRect(-10, -8, 10, 86);
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(14, 44, w - 28, 20);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(14, 44, (w - 28) * M.clamp(c.hpLag), 20);
        const g = ctx.createLinearGradient(0, 44, 0, 64); g.addColorStop(0, C.glow); g.addColorStop(1, C.accent);
        ctx.fillStyle = c.hp < 0.3 ? '#ff4a6a' : g; ctx.fillRect(14, 44, (w - 28) * M.clamp(c.hp), 20);
        ctx.restore();
        ctx.save(); ctx.globalAlpha = a; ctx.translate(left ? 70 : W - 70, 64 - (1 - a) * 120); ctx.transform(1, 0, -0.3, 1, 0, 0);
        ctx.textAlign = left ? 'left' : 'right'; const s = left ? 1 : -1;
        ctx.font = `900 34px ${FONT}`; ctx.fillStyle = '#fff'; ctx.fillText(c.name, s * 16, 30);
        ctx.font = `900 15px ${FONT}`; ctx.fillStyle = C.glow; ctx.fillText(c.title, s * (c.name.length * 27 + 36), 28);
        ctx.textAlign = left ? 'right' : 'left'; ctx.font = `900 20px ${FONT}`; ctx.fillStyle = '#fff';
        ctx.fillText(`${Math.round(c.maxhp * M.clamp(c.hp)).toLocaleString('en-US')} / ${c.maxhp.toLocaleString('en-US')}`, s * (w - 14), 30);
        ctx.restore();
      };
      unit(S.hero, true); unit(S.rival, false);
      ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, 96 - (1 - a) * 120); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = 'rgba(10,6,30,0.85)'; ctx.fillRect(-40, -40, 80, 80); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3; ctx.strokeRect(-40, -40, 80, 80);
      ctx.rotate(-Math.PI / 4); ctx.textAlign = 'center'; ctx.font = `900 34px ${FONT}`; ctx.fillStyle = '#ffd34d'; ctx.fillText('VS', 0, 12); ctx.restore();
    }
  }
  M.Scene = Scene;
})();
