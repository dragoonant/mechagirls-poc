// Character: owns a rig, a pose-parameter set, idle motion layers and rendering (afterimages, flashes).
(() => {
  const M = MG;
  const KEYS = ['lean', 'bodyY', 'hips', 'chest', 'head', 'headX', 'headY', 'armF1', 'armF2', 'handF', 'weapon',
    'armB1', 'armB2', 'handB', 'legF1', 'legF2', 'footF', 'legB1', 'legB2', 'footB', 'pack', 'wing', 'brow', 'mouth', 'eye', 'flutter'];
  const Z = () => { const o = {}; for (const k of KEYS) o[k] = 0; o.eye = 1; return o; };

  // Pose library. Angles in degrees; for a hanging limb negative swings toward the facing direction.
  const base = {
    rest: {},
    idle: { lean: 5, chest: -5, head: -2, headX: 0.25, legF1: -26, legF2: 40, footF: 24, legB1: 12, legB2: 34, footB: 32,
      armF1: 30, armF2: -64, weapon: 46, armB1: -34, armB2: -48, wing: 6, brow: 0.25 },
    guard: { lean: -4, chest: -8, head: 4, headX: 0.3, legF1: -34, legF2: 58, footF: 20, legB1: 24, legB2: 40, footB: 36,
      armF1: -20, armF2: -96, weapon: 150, armB1: -70, armB2: -70, wing: -8, brow: 0.8, mouth: 0.3 },
    dash: { lean: 34, chest: 6, head: -30, headX: 0.5, legF1: 10, legF2: 62, footF: 40, legB1: 44, legB2: 30, footB: 46,
      armF1: 62, armF2: -40, weapon: -32, armB1: 70, armB2: -20, wing: 26, brow: 1, mouth: 0.5, flutter: 1.5 },
    windup: { lean: -10, chest: -14, head: 8, headX: 0.4, legF1: -40, legF2: 50, footF: 20, legB1: 30, legB2: 46, footB: 40,
      armF1: 92, armF2: -70, weapon: -16, armB1: -76, armB2: -30, wing: 16, brow: 1, mouth: 0.2 },
    thrust: { lean: 24, chest: 10, head: -22, headX: 0.5, legF1: -52, legF2: 30, footF: 30, legB1: 58, legB2: 14, footB: 50,
      armF1: -62, armF2: -14, weapon: 56, armB1: 80, armB2: -24, wing: 30, brow: 1, mouth: 1, flutter: 2 },
    slashUp: { lean: -6, chest: -16, head: 0, headX: 0.3, legF1: -30, legF2: 60, footF: 20, legB1: 36, legB2: 30, footB: 44,
      armF1: -140, armF2: -24, weapon: 60, armB1: 50, armB2: -40, wing: 34, brow: 1, mouth: 0.9, flutter: 1.5 },
    slashDown: { lean: 26, chest: 14, head: -18, headX: 0.5, legF1: -60, legF2: 70, footF: 20, legB1: 40, legB2: 50, footB: 44,
      armF1: -30, armF2: -10, weapon: 84, armB1: 84, armB2: -30, wing: 10, brow: 1, mouth: 1, flutter: 2 },
    hit: { lean: -22, chest: -14, head: -20, headX: -0.5, headY: -0.3, legF1: -44, legF2: 30, footF: 30, legB1: -10, legB2: 50, footB: 30,
      armF1: 50, armF2: -30, weapon: 70, armB1: -90, armB2: -40, wing: -14, brow: -0.6, mouth: 0.9, eye: 0.1, flutter: 2 },
    aim: { lean: -3, chest: -4, head: 2, headX: 0.5, legF1: -36, legF2: 50, footF: 24, legB1: 30, legB2: 30, footB: 40,
      armF1: -48, armF2: -40, weapon: 86, armB1: -70, armB2: -50, wing: 14, brow: 0.9 },
    recoil: { lean: -12, chest: -10, head: 0, headX: 0.4, legF1: -40, legF2: 56, footF: 24, legB1: 24, legB2: 40, footB: 40,
      armF1: -36, armF2: -70, weapon: 96, armB1: -60, armB2: -60, wing: 22, brow: 1, mouth: 0.6, flutter: 2 },
    charge: { lean: -8, chest: -12, head: -6, headX: 0.2, headY: -0.4, legF1: -20, legF2: 64, footF: 30, legB1: 20, legB2: 70, footB: 40,
      armF1: 130, armF2: -50, weapon: -30, armB1: -120, armB2: -60, wing: 44, brow: 0.8, mouth: 0.4, flutter: 2.5 },
    skyDive: { lean: 58, chest: 8, head: -44, headX: 0.6, legF1: 20, legF2: 40, footF: 44, legB1: 50, legB2: 20, footB: 50,
      armF1: -70, armF2: -8, weapon: 62, armB1: 90, armB2: -10, wing: 40, brow: 1, mouth: 1, flutter: 3 },
    kneel: { lean: 12, bodyY: 172, chest: 12, head: 16, headX: -0.2, headY: 0.6, legF1: -107, legF2: 95, footF: 0, legB1: 3, legB2: 80, footB: 44,
      armF1: 20, armF2: -20, weapon: 60, armB1: 10, armB2: -30, wing: -22, brow: -0.8, mouth: 0.5, eye: 0.35 },
    victory: { lean: -2, chest: -8, head: -4, headX: -0.5, legF1: -14, legF2: 22, footF: 26, legB1: 10, legB2: 30, footB: 34,
      armF1: 36, armF2: -112, weapon: -24, armB1: -24, armB2: -100, handB: -20, wing: 22, brow: -0.3, mouth: 0.6 },
  };
  const over = {
    siege: {
      idle: { armF1: 16, armF2: -34, weapon: 14, armB1: -24, armB2: -60, headX: 0.25 },
      aim: { armF1: -30, armF2: -44, weapon: 86, lean: -6 },
      recoil: { armF1: -8, armF2: -76, weapon: 100, lean: -16 },
      hit: { weapon: 20, armF1: 40 },
      kneel: { weapon: -8, armF1: 30, armF2: -30 },
      charge: { armF1: -20, armF2: -60, weapon: 102, armB1: -60, armB2: -80, lean: -10, wing: 40 },
    },
    lancer: {},
  };

  class Char {
    constructor(glr, variant, tweens) {
      this.variant = variant; this.tw = tweens;
      this.def = M.girlDef(variant);
      this.rig = new M.Rig(glr, this.def, M.PALETTES[variant]);
      this.P = Z(); this.Q = Z();
      this.x = 0; this.y = 0; this.scale = 1; this.flip = 1; this.alpha = 1;
      this.flash = 0; this.flashCol = [1, 1, 1]; this.trail = 0; this.hover = 1; this.hist = [];
      this.t = variant === 'siege' ? 1.7 : 0; this.blink = 2;
      this.setPose('idle');
    }
    poseOf(name) {
      if (typeof name !== 'string') return Object.assign(Z(), name);
      return Object.assign(Z(), base[name], (over[this.variant] || {})[name]);
    }
    setPose(name) { Object.assign(this.P, this.poseOf(name)); }
    pose(name, dur = 0.3, ease = M.ease.out3, delay = 0) { this.tw.to(this.P, this.poseOf(name), dur, ease, delay); }
    set(props, dur = 0.3, ease = M.ease.out3, delay = 0) { this.tw.to(this.P, props, dur, ease, delay); }
    move(props, dur = 0.3, ease = M.ease.out3, delay = 0) { this.tw.to(this, props, dur, ease, delay); }
    warp() { this.rig.resetPhysics(); this.hist.length = 0; }

    update(dt) {
      this.t += dt;
      const t = this.t, P = this.P, Q = this.Q, b = this.rig.bone, br = Math.sin(t * 2.2), hv = this.hover;
      Object.assign(Q, P);
      // blink
      this.blink -= dt;
      if (this.blink < 0) this.blink = 2.2 + ((t * 7.31) % 2.4);
      if (this.blink < 0.14) Q.eye = P.eye * Math.abs(this.blink - 0.07) / 0.07;
      const s = this.scale;
      // SD proportions (~3 heads): big head, compact body, short thighs, chunky boots, oversized weapon.
      // Applied as uniform deformer scales so the same painted parts serve any build.
      const PR = M.PROPORTIONS, sc = (n, v) => { b[n].sx = b[n].sy = v; };
      sc('hips', PR.body); sc('head', PR.head / PR.body); sc('weapon', PR.weapon / (PR.body * PR.arm)); sc('pack', PR.pack);
      for (const f of ['F', 'B']) { sc('leg' + f + '1', PR.thigh); sc('leg' + f + '2', PR.boot / PR.thigh); sc('arm' + f + '1', PR.arm); }
      for (const n of ['tailF1', 'tailB1']) if (b[n]) sc(n, PR.tail);
      const drop = 335 - PR.body * (17 + PR.thigh * 140 + PR.boot * 178);
      this.rig.root = [this.flip * s, 0, 0, s, this.x, this.y + (P.bodyY * PR.body * 0.8 + drop + Math.sin(t * 1.6) * 7 * hv) * s];
      b.root.a = P.lean + Math.sin(t * 1.6 + 1) * 1.2 * hv;
      b.hips.a = P.hips;
      b.chest.a = P.chest + br * 0.9; b.chest.sy = 1 + br * 0.012;
      b.head.a = P.head - br * 0.7;
      this.rig.parX = P.headX * 9; this.rig.parY = P.headY * 6;
      b.armF1.a = P.armF1 + br * 1.4; b.armF2.a = P.armF2 - br * 1.2; b.handF.a = P.handF; b.weapon.a = P.weapon;
      b.pauldF.a = P.armF1 * 0.3; b.pauldF.ty = -br * 1.4;
      b.armB1.a = P.armB1 - br * 1.4; b.armB2.a = P.armB2 + br * 1.2; b.handB.a = P.handB;
      b.legF1.a = P.legF1 + br * 0.8 * hv; b.legF2.a = P.legF2 - br * 1.4 * hv; b.footF.a = P.footF;
      b.legB1.a = P.legB1 - br * 0.8 * hv; b.legB2.a = P.legB2 + br * 1.4 * hv; b.footB.a = P.footB;
      b.pack.a = P.pack;
      const sp = { U: 1, M: 0.25, L: -1 };
      let i = 0;
      for (const k in sp) for (const f of ['F', 'B']) {
        const w = b['wing' + k + f]; if (!w) continue;
        w.a = P.wing * sp[k] + Math.sin(t * 1.9 + i++ * 1.3) * 2.2;
      }
      this.rig.update(dt, Q);
      if (dt > 0) { this.hist.unshift([this.x, this.y]); if (this.hist.length > 14) this.hist.pop(); }
    }

    // ctx: 2D target (pixel space), cam: world->pixel matrix
    draw(ctx, cam) {
      const g = this.rig.glr, blit = (a) => { ctx.globalAlpha = a; ctx.drawImage(g.canvas, 0, 0); ctx.globalAlpha = 1; };
      if (this.alpha <= 0.003) return;
      if (this.trail > 0.02) {
        const C = this.rig.C, c = C.glow, col = [parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255];
        for (let i = 4; i >= 1; i--) {
          const h = this.hist[Math.min(this.hist.length - 1, i * 2)]; if (!h) continue;
          const dx = h[0] - this.x, dy = h[1] - this.y;
          if (Math.abs(dx) + Math.abs(dy) < 6) continue;
          const c2 = cam.slice(); c2[4] += cam[0] * dx + cam[2] * dy; c2[5] += cam[1] * dx + cam[3] * dy;
          this.rig.render(c2, { flash: [col[0], col[1], col[2], 0.85] });
          blit(this.trail * this.alpha * (0.5 - i * 0.09));
        }
      }
      this.rig.render(cam, { flash: [this.flashCol[0], this.flashCol[1], this.flashCol[2], M.clamp(this.flash)] });
      blit(this.alpha);
    }
    socket(n) { return this.rig.socket(n); }
  }
  M.PROPORTIONS = { head: 1.42, body: 0.85, thigh: 0.72, boot: 0.95, arm: 0.95, weapon: 1.0, pack: 1.1, tail: 0.66 };
  M.Char = Char;
  M.POSES = Object.keys(base);
})();
