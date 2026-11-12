// Character model: skeleton, procedurally painted parts, sockets.
// Model space: feet at (0,0), y up is negative, character faces +x in 3/4 view.
// Two variants share the skeleton: 'lancer' (Lyra) and 'siege' (Nox).
(() => {
  const M = MG;

  M.PALETTES = {
    lancer: {
      skin: '#ffe9dc', skinSh: '#f0b3a4', blush: '#ff8f8f',
      hair: '#f1f5ff', hairSh: '#9db0e8', hairDk: '#6276bd', hairTip: '#bfe6ff',
      suit: '#262d55', suitHi: '#46559a', armor: '#fbfcff', armorSh: '#b4c0e6', armorDk: '#7f8cc0',
      accent: '#2f6df0', accentSh: '#1a3ca6', gold: '#f8c95a', goldSh: '#b9812a',
      glow: '#6ff2ff', eye: '#ffb52e', eyeDk: '#7a3410', eyeLt: '#fff3b8', skinLine: '#7a3b3f', line: '#1b1c3c', dim: '#3a3f86', metal: '#59608c',
    },
    siege: {
      skin: '#ffe3d6', skinSh: '#e8a79c', blush: '#ff7f8f',
      hair: '#3a2d4d', hairSh: '#1c1428', hairDk: '#0d0914', hairTip: '#e0304f',
      suit: '#1b1622', suitHi: '#3e3350', armor: '#5d5869', armorSh: '#2e2a38', armorDk: '#1b1822',
      accent: '#de2148', accentSh: '#86102b', gold: '#c9c6d6', goldSh: '#6d6a80',
      glow: '#ff8a3c', eye: '#ff3d6a', eyeDk: '#560a26', eyeLt: '#ffc6d2', skinLine: '#6e3038', line: '#0c0810', dim: '#1c1230', metal: '#3a3646',
    },
  };

  const rot = (x, y, deg) => { const r = M.rad(deg), c = Math.cos(r), s = Math.sin(r); return [x * c - y * s, x * s + y * c]; };

  M.girlDef = (variant) => {
    const V = variant === 'siege';
    const bones = [], parts = [], sockets = {};
    const B = (name, parent, x, y, phys) => bones.push({ name, parent, x, y, phys });
    const P = (name, bone, z, draw, o = {}) => parts.push(Object.assign({ name, bone, z, draw, lw: /^(head|tail|lock)/.test(bone) ? 0.6 : 1 }, o));
    const ph = (tip, stiff, damp, grav = 0.25, limit = 70) => ({ tip, stiff, damp, grav, limit });

    // ---------------- skeleton ----------------
    B('root', null, 0, -335);
    B('hips', 'root', 0, -335);
    B('chest', 'hips', 2, -392);
    B('head', 'chest', 6, -496);
    B('pack', 'chest', -28, -440);
    for (const s of ['F', 'B']) {
      const ox = s === 'B' ? 44 : 0, lx = s === 'B' ? 24 : 0;
      B('arm' + s + '1', 'chest', -20 + ox, -462);
      B('arm' + s + '2', 'arm' + s + '1', -22 + ox, -390);
      B('hand' + s, 'arm' + s + '2', -22 + ox, -318);
      B('leg' + s + '1', 'hips', -10 + lx, -318);
      B('leg' + s + '2', 'leg' + s + '1', -8 + lx, -178);
      B('foot' + s, 'leg' + s + '2', -6 + lx, -48);
    }
    B('pauldF', 'chest', -20, -466);
    B('weapon', 'handF', -22, -302);
    B('skirtF', 'hips', -20, -352, ph([-18, -280], 0.2, 0.86, 0.3, 35));
    B('skirtFr', 'hips', 24, -350, ph([30, -290], 0.22, 0.86, 0.3, 30));
    B('skirtB', 'hips', -30, -352, ph([-52, -280], 0.18, 0.86, 0.3, 40));

    // ---------------- shared paint helpers ----------------
    const plate = (ctx, C, A, path, g, extra) => {
      A.shape(ctx, path, ['l', g[0], g[1], g[2], g[3], C.armor, C.armor, C.armorSh, C.armorDk], { in: extra, line: null });
      A.bevel(ctx, path); A.outline(ctx, path);
    };
    const dark = (ctx, C, A, path, g, extra) => {
      A.shape(ctx, path, ['l', g[0], g[1], g[2], g[3], C.suitHi, C.suit], { in: extra, line: null });
      A.bevel(ctx, path); A.outline(ctx, path);
    };
    const bolt = (ctx, C, A, x, y, r = 3) => A.shape(ctx, A.el(x, y, r, r), C.armorDk, { lw: 1.2, in: [[A.el(x + r * 0.3, y - r * 0.3, r * 0.4, r * 0.4), '#fff', 0, 0.7]] });

    // ---------------- backpack + wings ----------------
    const wingRest = V ? { U: 52, L: -30 } : { U: 44, M: 10, L: -26 };
    const wingLen = V ? 160 : 222;
    const blade = (ctx, C, A, sc) => {
      if (V) { // heavy shield binder
        const p = A.pl([[6, -14], [-28, -38], [-124, -40], [-160, -12], [-160, 26], [-116, 44], [-20, 36], [6, 12]]);
        plate(ctx, C, A, p, [-60, -40, -80, 44], [
          [A.pl([[-36, -38], [-64, -38], [-44, 40], [-16, 38]]), C.accent],
          [A.pl([[-124, -40], [-160, -12], [-160, 26], [-116, 44], [-108, 20], [-140, 6], [-138, -10], [-112, -22]]), C.armorDk],
          [A.el(-90, -30, 60, 14), '#fff', 8, 0.18]]);
        for (let i = 0; i < 3; i++) A.shape(ctx, A.el(-78 - i * 20, 4, 6.5, 6.5), C.armorDk, { lw: 1.4, in: [[A.el(-78 - i * 20, 5, 3, 3), C.glow]] });
        A.stroke(ctx, A.pl([[-70, -34], [-104, -34]], false), C.gold, 2.5);
      } else { // energy blade wing
        const p = A.pl([[4, -9], [-30, -20], [-150, -12], [-222, 6], [-158, 13], [-44, 18], [4, 9]]);
        plate(ctx, C, A, p, [-100, -20, -110, 18], [
          [A.pl([[-34, 2], [-150, 2], [-222, 6], [-158, 13], [-44, 18]]), C.accent],
          [A.pl([[-60, 8], [-150, 6], [-200, 8], [-158, 13], [-70, 16]]), C.accentSh],
          [A.pl([[-30, -20], [-70, -18], [-60, 18], [-44, 18]]), C.armorSh, 0, 0.8]]);
        A.glow(ctx, A.pl([[-40, -3], [-150, -4], [-206, 4]], false), C.glow, 2.4);
        A.shape(ctx, A.pl([[4, -9], [-14, -14], [-22, 0], [-14, 14], [4, 9]]), C.gold, { lw: 1.6 });
      }
    };
    for (const far of [true, false]) {
      const ox = far ? 22 : 0, oy = far ? -10 : 0;
      for (const k of Object.keys(wingRest)) {
        const name = 'wing' + k + (far ? 'B' : 'F'), px = -50 + ox, py = (V ? -448 : -452) + oy + (k === 'L' ? 22 : k === 'M' ? 10 : 0);
        const ang = wingRest[k] + (far ? 9 : 0);
        B(name, 'pack', px, py);
        P(name, name, far ? -60 : -40, (ctx, C, A) => A.at(ctx, px, py, ang, () => blade(ctx, C, A)), { dim: far ? 0.45 : 0, cell: 40 });
        const t = rot(-wingLen, 4, ang);
        sockets[name] = [name, px + t[0], py + t[1]];
      }
    }
    P('pack', 'pack', -30, (ctx, C, A) => {
      dark(ctx, C, A, A.pl([[-22, -474], [-52, -470], [-66, -436], [-56, -402], [-26, -404]]), [-30, -470, -60, -400],
        [[A.pl([[-40, -468], [-52, -466], [-62, -436], [-50, -436]]), C.accent]]);
      A.shape(ctx, A.el(-50, -438, 8, 8), C.gold, { lw: 1.6, in: [[A.el(-50, -438, 4, 4), C.glow]] });
    });

    // ---------------- hair (back) ----------------
    const tails = [];
    if (!V) {
      // twin tails: 3-bone physics chains with smooth skinning
      for (const far of [true, false]) {
        const s = far ? 'B' : 'F', ox = far ? 34 : 0, oy = far ? -6 : 0, k = far ? 0.86 : 1;
        const c = [[-42 + ox, -598 + oy], [-74 * k + ox, -530 + oy], [-92 * k + ox, -440 + oy], [-84 * k + ox, -350 + oy], [-66 * k + ox, -282 + oy]];
        B('tail' + s + '1', 'head', c[0][0], c[0][1], ph(c[1], 0.1, 0.9, 0.5, 50));
        B('tail' + s + '2', 'tail' + s + '1', c[1][0], c[1][1], ph(c[2], 0.07, 0.91, 0.6, 55));
        B('tail' + s + '3', 'tail' + s + '2', c[2][0], c[2][1], ph(c[3], 0.06, 0.92, 0.7, 60));
        tails.push('tail' + s + '3');
        P('tail' + s, 'tail' + s + '1', far ? -55 : -35, (ctx, C, A) => {
          const rb = A.ribbon(c, [15, 27, 29, 20, 0]);
          A.shape(ctx, rb, ['l', c[0][0], c[0][1], c[4][0], c[4][1], C.hair, C.hair, C.hairTip], { in: [
            [A.ribbon(c.map((q) => [q[0] - 14, q[1] + 4]), [8, 12, 14, 10, 0]), C.hairSh, 5, 0.9],
            [A.ribbon(c.map((q) => [q[0] + 12, q[1]]), [3, 6, 6, 4, 0]), '#fff', 3, 0.9]] });
          A.stroke(ctx, A.sm([[c[0][0] - 2, c[0][1] + 20], [c[1][0] + 4, c[1][1]], [c[2][0] + 2, c[2][1]], [c[3][0] + 2, c[3][1] + 10]], false), C.hairSh, 1.6, 0.8);
          A.stroke(ctx, A.sm([[c[1][0] - 12, c[1][1] + 10], [c[2][0] - 12, c[2][1]], [c[3][0] - 8, c[3][1] + 20]], false), C.hairDk, 1.3, 0.6);
        }, { skin: { bones: ['tail' + s + '1', 'tail' + s + '2', 'tail' + s + '3'], r: 34, tip: c[4] }, dim: far ? 0.3 : 0, cell: 26 });
      }
      P('hairTie', 'head', 62, (ctx, C, A) => {
        plate(ctx, C, A, A.pl([[-30, -612], [-52, -618], [-60, -598], [-50, -582], [-32, -588]]), [-30, -615, -55, -585],
          [[A.pl([[-44, -616], [-52, -618], [-60, -598], [-52, -594]]), C.accent]]);
        A.shape(ctx, A.el(-42, -599, 4.5, 4.5), C.glow, { lw: 1.2 });
      });
    } else {
      // long thin braid tipped with a blade
      const c = [[-40, -560], [-78, -500], [-104, -420], [-108, -340], [-96, -270]];
      B('tailF1', 'head', c[0][0], c[0][1], ph(c[1], 0.1, 0.9, 0.5, 50));
      B('tailF2', 'tailF1', c[1][0], c[1][1], ph(c[2], 0.07, 0.91, 0.6, 55));
      B('tailF3', 'tailF2', c[2][0], c[2][1], ph(c[3], 0.06, 0.92, 0.7, 60));
      tails.push('tailF3');
      P('tailF', 'tailF1', -35, (ctx, C, A) => {
        A.shape(ctx, A.ribbon(c.slice(0, 4), [9, 10, 9, 7]), ['l', c[0][0], c[0][1], c[3][0], c[3][1], C.hair, C.hairSh, C.hairTip]);
        for (let i = 1; i < 9; i++) {
          const t = i / 9, j = Math.min(2, Math.floor(t * 3)), u = t * 3 - j;
          const x = M.lerp(c[j][0], c[j + 1][0], u), y = M.lerp(c[j][1], c[j + 1][1], u);
          A.stroke(ctx, A.pl([[x - 9, y - 3], [x + 9, y + 5]], false), C.hairDk, 1.5, 0.7);
        }
        A.shape(ctx, A.pl([[-118, -344], [-98, -344], [-90, -300], [-98, -250], [-112, -300]]), ['l', -118, -340, -92, -260, C.gold, C.accent], { lw: 1.8 });
      }, { skin: { bones: ['tailF1', 'tailF2', 'tailF3'], r: 34, tip: c[4] }, cell: 26 });
    }
    P('hairBack', 'head', -20, (ctx, C, A) => {
      const p = V
        ? A.sm([[62, -590], [42, -626], [0, -636], [-38, -622], [-56, -586], [-58, -540], [-52, -500, 1], [-40, -520], [-34, -488, 1], [-20, -520], [10, -540]])
        : A.sm([[62, -590], [42, -626], [0, -636], [-38, -622], [-56, -586], [-56, -545], [-46, -500], [-34, -470, 1], [-26, -510], [-14, -482, 1], [-6, -530], [20, -545]]);
      A.shape(ctx, p, ['l', 0, -630, -20, -480, C.hair, C.hairSh], { in: [[A.el(-10, -530, 40, 50), C.hairDk, 12, 0.7]] });
    }, { par: -0.5 });
    P('lockB', 'head', -6, (ctx, C, A) => {
      A.shape(ctx, A.sm([[54, -592], [69, -586], [73, -540], [71, -500], [65, -458, 1], [61, -510], [58, -545]]), ['l', 60, -590, 64, -460, C.hair, C.hair, C.hairTip]);
    }, { dim: 0.25, par: -0.3 });

    // ---------------- limbs ----------------
    const arm = (s) => {
      const far = s === 'B', ox = far ? 44 : 0, z = far ? -28 : 60, dim = far ? 0.36 : 0;
      P('arm' + s + '1', 'arm' + s + '1', z, (ctx, C, A) => {
        ctx.translate(ox, 0);
        A.shape(ctx, A.cap(-20, -462, -22, -392, 13, 10.5), ['l', -32, 0, -8, 0, C.skinSh, C.skin, C.skin], {
          in: [[A.rect(-40, -420, 40, 40), C.suit], [A.rect(-40, -424, 40, 4), C.gold], [A.el(-30, -440, 6, 30), C.skinSh, 4, 0.7]] });
      }, { dim });
      P('arm' + s + '2', 'arm' + s + '2', z + 2, (ctx, C, A) => {
        ctx.translate(ox, 0);
        A.shape(ctx, A.el(-22, -392, 10, 10), C.metal, { lw: 1.6 });
        const g = V ? [[-42, -404], [-8, -400], [-2, -336], [-8, -310], [-38, -310], [-46, -350]] : [[-38, -402], [-10, -398], [-5, -332], [-10, -312], [-34, -312], [-42, -346]];
        plate(ctx, C, A, A.pl(g), [-10, -400, -44, -320], [
          [A.pl([[-42, -350], [-24, -372], [-22, -312], [-36, -312]]), C.accent],
          [A.pl([[-38, -402], [-10, -398], [-12, -386], [-36, -390]]), C.gold],
          [A.el(-8, -360, 5, 30), '#fff', 4, 0.5]]);
        A.glow(ctx, A.pl([[-14, -380], [-12, -330]], false), C.glow, 1.8, 3);
      }, { dim });
      P('hand' + s, 'hand' + s, far ? z + 1 : 72, (ctx, C, A) => {
        ctx.translate(ox, 0);
        dark(ctx, C, A, A.sm([[-34, -314], [-10, -314], [-8, -298], [-12, -286], [-28, -284], [-35, -296]]), [-10, -314, -34, -286]);
        A.stroke(ctx, A.pl([[-30, -300], [-12, -300]], false), C.line, 1.2, 0.6);
        A.stroke(ctx, A.pl([[-29, -293], [-13, -293]], false), C.line, 1.2, 0.6);
      }, { dim });
      sockets['hand' + s] = ['hand' + s, -22 + ox, -298];
    };
    const leg = (s) => {
      const far = s === 'B', ox = far ? 24 : 0, z = far ? -16 : 10, dim = far ? 0.36 : 0;
      P('thigh' + s, 'leg' + s + '1', z, (ctx, C, A) => {
        ctx.translate(ox, 0);
        A.shape(ctx, A.cap(-10, -318, -8, -182, 27, 17.5), ['l', -36, 0, 16, 0, C.skinSh, C.skin, C.skin], { in: [
          [A.rect(-50, -262, 90, 100), ['l', -30, 0, 14, 0, C.suit, C.suitHi, C.suit]],
          [A.rect(-50, -267, 90, 6), C.gold],
          [A.el(-34, -290, 10, 40), C.skinSh, 6, 0.8],
          [A.el(6, -230, 4, 30), '#fff', 4, 0.25]] });
        A.stroke(ctx, A.pl([[-26, -306], [-18, -264]], false), C.line, 4.5); A.stroke(ctx, A.pl([[-26, -306], [-18, -264]], false), C.suitHi, 2);
      }, { dim });
      P('shin' + s, 'leg' + s + '2', z + 2, (ctx, C, A) => {
        ctx.translate(ox, 0);
        // flared greave
        plate(ctx, C, A, A.pl([[-32, -178], [26, -180], [36, -112], [40, -62], [31, -40], [-37, -40], [-46, -70], [-41, -122]]), [30, -180, -40, -40], [
          [A.pl([[-41, -122], [-46, -70], [-37, -40], [-22, -40], [-26, -110]]), C.accent],
          [A.pl([[-7, -178], [11, -178], [18, -62], [-9, -62]]), C.armorSh, 0, 0.75],
          [A.pl([[-46, -62], [40, -62], [31, -40], [-37, -40]]), C.gold],
          [A.pl([[22, -170], [30, -112], [33, -70], [26, -70], [22, -112]]), '#fff', 0, 0.8]]);
        for (let i = 0; i < 3; i++) A.stroke(ctx, A.pl([[-36, -108 + i * 12], [-28, -111 + i * 12]], false), C.line, 2, 0.8);
        A.glow(ctx, A.pl([[1, -168], [4, -74]], false), C.glow, 2.2, 3);
        bolt(ctx, C, A, 26, -52); bolt(ctx, C, A, -30, -52); bolt(ctx, C, A, 24, -150, 2.5);
        // knee block
        dark(ctx, C, A, A.pl([[-32, -214], [16, -224], [31, -198], [25, -170], [-31, -168], [-40, -192]]), [20, -224, -30, -170], [
          [A.pl([[16, -224], [31, -198], [25, -170], [10, -172], [14, -200]]), C.armor],
          [A.pl([[-32, -214], [-12, -218], [-18, -170], [-31, -168], [-40, -192]]), C.accent]]);
        A.shape(ctx, A.el(-6, -193, 9, 9), C.metal, { lw: 1.6, in: [[A.el(-6, -193, 4, 4), C.glow]] });
      }, { dim });
      P('foot' + s, 'foot' + s, z + 1, (ctx, C, A) => {
        ctx.translate(ox, 0);
        dark(ctx, C, A, A.pl([[-40, -30], [-54, -22], [-56, 0], [-38, 0]]), [-40, -30, -56, 0], [[A.rect(-56, -8, 20, 4), C.glow]]);
        plate(ctx, C, A, A.pl([[-34, -58], [26, -58], [37, -35], [67, -19], [71, 0], [-40, 0], [-41, -30]]), [30, -58, -30, 0], [
          [A.pl([[37, -35], [67, -19], [71, 0], [42, 0], [34, -18]]), C.accent],
          [A.rect(-60, -9, 140, 9), C.armorDk],
          [A.pl([[-34, -58], [-18, -58], [-22, -9], [-41, -9], [-41, -30]]), C.armorSh, 0, 0.8]]);
        A.shape(ctx, A.el(-6, -44, 9, 9), C.metal, { lw: 1.5, in: [[A.el(-6, -44, 4, 4), C.glow]] });
        bolt(ctx, C, A, 20, -22, 2.5);
      }, { dim });
      sockets['foot' + s] = ['foot' + s, -48 + ox, -6];
    };
    arm('B'); leg('B');

    // ---------------- torso ----------------
    P('skirtB', 'skirtB', -12, (ctx, C, A) => {
      plate(ctx, C, A, A.pl([[-26, -362], [-52, -352], [-74, -288], [-54, -262], [-36, -300]]), [-30, -360, -70, -270],
        [[A.pl([[-52, -352], [-74, -288], [-54, -262], [-58, -300]]), C.accent]]);
    }, { dim: 0.15 });
    P('hips', 'hips', 0, (ctx, C, A) => {
      dark(ctx, C, A, A.sm([[-25, -374], [27, -374], [35, -338], [22, -312], [6, -298, 1], [-12, -310], [-32, -338]]), [20, -374, -20, -300], [
        [A.pl([[-32, -350], [-14, -372], [-25, -374]]), C.armor],
        [A.el(22, -345, 8, 20), C.suitHi, 5, 0.8]]);
      A.stroke(ctx, A.sm([[-28, -340], [-6, -318], [8, -300]], false), C.gold, 1.6, 0.9);
      A.stroke(ctx, A.sm([[35, -340], [22, -318], [8, -300]], false), C.gold, 1.6, 0.9);
    });
    P('waist', 'hips', 1, (ctx, C, A) => {
      dark(ctx, C, A, A.sm([[-24, -402], [26, -402], [23, -384], [27, -362], [-25, -362], [-21, -384]]), [22, -400, -22, -364],
        [[A.el(14, -382, 6, 18), C.suitHi, 4, 0.9]]);
      A.glow(ctx, A.pl([[10, -400], [9, -366]], false), C.glow, 1.4, 2.5);
    }, { skin: { bones: ['hips', 'chest'], r: 16, tip: [4, -450] }, cell: 14 });
    leg('F');
    P('skirt', 'hips', 12, (ctx, C, A) => {
      const hem = [[50, -292], [30, -286], [8, -284], [-16, -284], [-42, -288]];
      const p = A.sm([[-30, -368], [32, -368], [41, -330], [50, -292, 1], [39, -298], [30, -286, 1], [19, -295], [8, -284, 1], [-4, -293], [-16, -284, 1], [-28, -293], [-42, -288, 1], [-45, -302], [-38, -336]]);
      A.shape(ctx, p, ['l', 30, -368, -30, -286, C.suitHi, C.suit], { in: [
        [A.pl([[30, -286], [24, -350], [19, -295]]), C.accent], [A.pl([[8, -284], [6, -350], [-4, -293]]), C.accent],
        [A.pl([[-16, -284], [-12, -350], [-28, -293]]), C.accent], [A.pl([[-42, -288], [-30, -350], [-45, -302]]), C.accentSh],
        [A.rect(-50, -372, 110, 16), C.suit, 4, 0.6]] });
      for (const h of hem) A.stroke(ctx, A.pl([[h[0] * 0.55, -360], h], false), C.line, 1.6, 0.8);
      plate(ctx, C, A, A.pl([[-31, -374], [33, -374], [35, -362], [-33, -362]]), [0, -374, 0, -362]);
      A.shape(ctx, A.pl([[14, -377], [26, -377], [28, -359], [12, -359]]), C.gold, { lw: 1.6 });
    }, { wave: { axis: [0, -360, 0, -285], amp: 1.6, freq: 5, speed: 3 } });
    P('skirtFr', 'skirtFr', 20, (ctx, C, A) => {
      plate(ctx, C, A, A.pl([[12, -360], [36, -356], [46, -302], [32, -278], [16, -302]]), [14, -360, 44, -280],
        [[A.pl([[36, -356], [46, -302], [32, -278], [34, -310]]), C.accent]]);
    }, { dim: 0.1 });
    P('skirtF', 'skirtF', 22, (ctx, C, A) => {
      const g = V ? [[-42, -362], [-2, -364], [8, -296], [-14, -246], [-46, -286]] : [[-40, -362], [-4, -364], [5, -300], [-14, -256], [-42, -290]];
      plate(ctx, C, A, A.pl(g), [-4, -362, -40, -260], [
        [A.pl([[-42, -330], [-28, -340], [-22, -280], [-14, -250], [-46, -288]]), C.accent],
        [A.pl([[-40, -362], [-4, -364], [-3, -352], [-41, -350]]), C.gold],
        [A.el(0, -320, 4, 30), '#fff', 3, 0.6]]);
      A.shape(ctx, A.el(-20, -352, 5, 5), C.glow, { lw: 1.3 });
    });
    P('chest', 'chest', 30, (ctx, C, A) => {
      const body = A.sm([[-30, -466], [-22, -477], [-6, -481], [18, -481], [35, -472], [47, -440], [42, -420], [32, -408], [25, -394], [-22, -394], [-31, -430]]);
      dark(ctx, C, A, body, [30, -480, -20, -395], [[A.el(-24, -430, 10, 40), C.suit, 6, 0.8]]);
      // breastplate
      const bp = A.sm([[-8, -474, 1], [30, -470, 1], [50, -440], [44, -418], [28, -410, 1], [6, -420], [-6, -440]]);
      plate(ctx, C, A, bp, [40, -470, 0, -410], [
        [A.pl([[-8, -474], [6, -474], [14, -420], [6, -420], [-6, -440]]), C.accent],
        [A.el(40, -428, 14, 10), C.armorSh, 5, 0.9],
        [A.el(34, -452, 10, 6), '#fff', 3, 0.7]]);
      A.shape(ctx, A.pl([[22, -452], [31, -440], [22, -428], [13, -440]]), ['r', 22, -442, 12, '#fff', C.glow, C.accent], { line: C.gold, lw: 2 });
      // collar
      plate(ctx, C, A, A.pl([[-12, -486], [20, -486], [24, -470], [4, -462], [-14, -472]]), [20, -486, -10, -464], [[A.pl([[-12, -486], [20, -486], [21, -481], [-13, -481]]), C.gold]]);
    });
    sockets.chest = ['chest', 22, -440];
    P('neck', 'chest', 28, (ctx, C, A) => {
      A.shape(ctx, A.cap(4, -476, 7, -506, 9.5, 9), ['l', -4, 0, 16, 0, C.skinSh, C.skin], { in: [[A.el(8, -500, 14, 8), C.skinSh, 3, 0.9]] });
    });

    // scarf / waist cape: cloth with wave deformation + physics chain
    const cc = V ? [[-6, -478], [-60, -474], [-124, -462], [-190, -470], [-236, -456]] : [[-26, -364], [-52, -300], [-70, -228], [-72, -160], [-64, -112]];
    const cb = V ? 'chest' : 'hips';
    B('cape1', cb, cc[0][0], cc[0][1], ph(cc[1], V ? 0.12 : 0.1, 0.9, V ? 0.15 : 0.5, 50));
    B('cape2', 'cape1', cc[1][0], cc[1][1], ph(cc[2], V ? 0.1 : 0.07, 0.91, V ? 0.2 : 0.6, 55));
    B('cape3', 'cape2', cc[2][0], cc[2][1], ph(cc[3], V ? 0.09 : 0.06, 0.92, V ? 0.25 : 0.7, 60));
    P('cape', 'cape1', V ? 26 : -14, (ctx, C, A) => {
      const w = V ? [9, 15, 19, 17, 0] : [20, 34, 42, 40, 0];
      const n = V ? [0, -1] : [1, 0];
      A.shape(ctx, A.ribbon(cc, w), ['l', cc[0][0], cc[0][1], cc[4][0], cc[4][1], C.accent, C.accent, C.accentSh], { in: [
        [A.ribbon(cc.map((q) => [q[0] - n[0] * 16 - n[1] * 2, q[1] - n[1] * 8]), w.map((x) => x * 0.45)), C.accentSh, 5, 0.9],
        [A.ribbon(cc.map((q) => [q[0] + n[0] * 14, q[1] + n[1] * 6]), w.map((x) => x * 0.18)), '#fff', 4, 0.35]] });
      A.stroke(ctx, A.ribbon(cc, w.map((x) => Math.max(0, x - 5))), C.gold, 1.6, 0.9);
    }, { skin: { bones: ['cape1', 'cape2', 'cape3'], r: 30, tip: cc[4] }, cell: 22,
      wave: { axis: [cc[0][0], cc[0][1], cc[4][0], cc[4][1]], amp: V ? 9 : 7, freq: 9, speed: V ? 7 : 4.5 } });

    // ---------------- head ----------------
    // Face: wide round SD face turned mostly toward the viewer; sharp almond eyes, default stern brows.
    P('face', 'head', 40, (ctx, C, A) => {
      const p = A.sm([[58, -592], [62, -562], [60, -540], [52, -520], [38, -505], [26, -502], [8, -508], [-16, -522], [-34, -544], [-42, -574], [-30, -610], [8, -622], [42, -614]]);
      A.shape(ctx, p, C.skin, { line: C.skinLine, lw: 2.8, in: [
        [A.sm([[-50, -630], [70, -630], [70, -584], [50, -572], [30, -580], [10, -572], [-12, -580], [-30, -566], [-50, -560]]), C.skinSh, 0, 0.75],
        [A.el(-38, -540, 10, 40), C.skinSh, 3, 0.7],
        [A.el(-2, -524, 13, 6), C.blush, 4, 0.5], [A.el(47, -525, 10, 6), C.blush, 4, 0.5]] });
      for (let i = 0; i < 3; i++) {
        A.stroke(ctx, A.pl([[-8 + i * 5, -523], [-11 + i * 5, -518]], false), C.blush, 1.2, 0.8);
        A.stroke(ctx, A.pl([[43 + i * 4.5, -524], [40.5 + i * 4.5, -519]], false), C.blush, 1.2, 0.8);
      }
    }, { res: 2 });
    // dir = +1: inner corner on the right (near eye); -1: mirrored (far eye)
    const eye = (ctx, C, A, cx, cy, w, h, dir) => {
      const f = (u, v, sharp) => [cx + dir * u * w, cy + v * h, sharp];
      const p = A.sm([f(-0.5, -0.14), f(-0.22, -0.5), f(0.2, -0.44), f(0.5, -0.12), f(0.42, 0.3), f(0, 0.5), f(-0.36, 0.34)]);
      const ic = f(0.03, 0.02), irx = w * 0.34, iry = h * 0.56;
      A.shape(ctx, p, '#fffdfb', { line: null, in: [
        [A.rect(cx - w, cy - h * 0.6, w * 2, h * 0.34), '#b9adcf', 0, 0.9],
        [A.el(ic[0], ic[1], irx + 1.4, iry + 1.4), C.line],
        [A.el(ic[0], ic[1], irx, iry), ['l', 0, cy - iry, 0, cy + iry, C.eyeDk, C.eyeDk, C.eye, C.eyeLt]],
        [A.rect(cx - w, cy - h * 0.62, w * 2, h * 0.5), C.eyeDk, 0, 0.55],
        [A.el(ic[0], ic[1] - h * 0.04, irx * 0.42, iry * 0.42), C.line, 0, 0.85],
        [A.el(ic[0], ic[1] + iry * 0.7, irx * 0.7, iry * 0.22), C.eyeLt, 1.5, 0.9],
        [A.el(f(-0.14, 0)[0], cy - h * 0.2, irx * 0.36, iry * 0.24, -0.4 * dir), '#fff'],
        [A.el(f(0.16, 0)[0], cy + h * 0.26, irx * 0.16, iry * 0.11), '#fff']] });
      // heavy upper lash with an outer wing
      A.shape(ctx, A.sm([f(-0.74, -0.34, 1), f(-0.24, -0.6), f(0.2, -0.53), f(0.57, -0.14, 1), f(0.2, -0.4), f(-0.22, -0.44), f(-0.5, -0.1, 1), f(-0.56, -0.2)]), C.line, { line: C.line, lw: 1 });
      A.stroke(ctx, A.sm([f(-0.44, 0.24), f(-0.3, 0.42), f(-0.1, 0.5)], false), C.line, 1.5, 0.75);
      A.stroke(ctx, A.sm([f(0.3, 0.42), f(0.44, 0.28)], false), C.line, 1.1, 0.5);
    };
    const eyeL = (py) => (Pm, L) => { const s = M.clamp(Pm.eye, 0.08, 1.2); L[0] = 1; L[1] = 0; L[2] = 0; L[3] = s; L[4] = 0; L[5] = py * (1 - s); };
    P('eyeN', 'head', 44, (ctx, C, A) => eye(ctx, C, A, 3, -543, 32, 29, 1), { res: 2, par: 0.55, local: eyeL(-533) });
    P('eyeFar', 'head', 44, (ctx, C, A) => eye(ctx, C, A, 42, -544, 25, 28, -1), { res: 2, par: 0.7, local: eyeL(-534) });
    const browL = (cx, cy, sgn) => (Pm, L) => {
      const m = M.mpivot(cx, cy, -Pm.brow * 10 * sgn, 1, 1, cx, cy - Pm.brow * 1.5 + (1 - M.clamp(Pm.eye, 0, 1)) * 3);
      for (let i = 0; i < 6; i++) L[i] = m[i];
    };
    P('browN', 'head', 66, (ctx, C, A) => A.stroke(ctx, A.sm([[-13, -570], [1, -567.5], [16, -562]], false), C.line, 2.5), { res: 2, par: 0.6, local: browL(2, -566, -1) });
    P('browFar', 'head', 66, (ctx, C, A) => A.stroke(ctx, A.sm([[55, -570], [44, -567.5], [31, -563]], false), C.line, 2.4), { res: 2, par: 0.75, local: browL(43, -566, 1) });
    P('nose', 'head', 45, (ctx, C, A) => {
      A.stroke(ctx, A.pl([[28.5, -528.5], [30, -526.5]], false), C.skinLine, 1.6, 0.9);
    }, { res: 2, par: 0.9 });
    P('mouthLine', 'head', 45, (ctx, C, A) => A.stroke(ctx, A.sm([[20, -513.5], [26, -515], [32, -513.5]], false), C.skinLine, 2),
      { res: 2, par: 0.7, alpha: (Pm) => (Pm.mouth > 0.12 ? 0 : 1) });
    P('mouthOpen', 'head', 45, (ctx, C, A) => {
      A.shape(ctx, A.sm([[19, -518, 1], [33, -518, 1], [31, -510], [26, -507.5], [21, -510]]), '#8a2a3a', { line: C.skinLine, lw: 1.8, in: [[A.el(26, -507.5, 5, 3), '#ff9aa5'], [A.rect(18, -520, 16, 3.5), '#fff']] });
    }, { res: 2, par: 0.7, alpha: (Pm) => (Pm.mouth > 0.12 ? 1 : 0),
      local: (Pm, L) => { const s = M.clamp(Pm.mouth, 0.1, 1.2); L[0] = 1; L[1] = 0; L[2] = 0; L[3] = s; L[4] = 0; L[5] = -518 * (1 - s); } });

    // side lock (near) — two-bone physics
    const lc = V ? [[-32, -580], [-32, -532], [-29, -486], [-33, -446]] : [[-34, -582], [-32, -530], [-30, -480], [-36, -438]];
    B('lockF1', 'head', lc[0][0], lc[0][1], ph(lc[1], 0.14, 0.88, 0.4, 40));
    B('lockF2', 'lockF1', lc[1][0], lc[1][1], ph(lc[2], 0.1, 0.9, 0.5, 50));
    P('lockF', 'lockF1', 58, (ctx, C, A) => {
      A.shape(ctx, A.ribbon(lc, [11, 10, 8, 0]), ['l', lc[0][0], lc[0][1], lc[3][0], lc[3][1], C.hair, C.hair, C.hairTip],
        { in: [[A.ribbon(lc.map((q) => [q[0] - 6, q[1]]), [4, 4, 3, 0]), C.hairSh, 3, 0.9]] });
    }, { skin: { bones: ['lockF1', 'lockF2'], r: 22, tip: lc[3] }, cell: 18, par: 0.1 });

    // Bangs: layered locks with one long strand crossing between the eyes, cel-shaded with a zigzag highlight band
    P('bangs', 'head', 56, (ctx, C, A) => {
      const p = A.sm([[-56, -578], [-50, -618], [-10, -644], [34, -638], [64, -612], [70, -582], [66, -536, 1], [59, -576], [51, -554, 1], [43, -582], [35, -560, 1], [29, -586], [22, V ? -532 : -536, 1], [13, -584], [2, -558, 1], [-10, -586], [-23, -554, 1], [-33, -584], [-48, V ? -522 : -528, 1]]);
      A.shape(ctx, p, ['l', 20, -644, -10, -540, C.hair, C.hair, C.hairSh], { in: [
        [A.sm([[-60, -600], [-40, -590], [-30, -560], [-48, -520], [-62, -540]]), C.hairSh, 0, 0.9],
        [A.sm([[70, -600], [56, -590], [58, -560], [68, -530], [76, -560]]), C.hairSh, 0, 0.8],
        [A.sm([[26, -590], [22, -530], [14, -584]]), C.hairSh, 0, 0.7],
        [A.pl([[-46, -604], [-34, -614], [-22, -606], [-8, -620], [6, -610], [22, -622], [36, -610], [50, -616], [62, -600], [50, -606], [36, -600], [22, -611], [6, -600], [-8, -610], [-22, -597], [-34, -604], [-46, -594]]), V ? '#8f7fb5' : '#ffffff', 0, V ? 0.75 : 1],
        [A.el(44, -556, 30, 16), C.hairTip, 7, V ? 0.95 : 0.6],
        [A.el(-34, -544, 22, 18), C.hairTip, 7, V ? 0.8 : 0.45]] });
      for (const [x0, x1, x2] of [[46, 46, 49], [30, 29, 24], [10, 9, 4], [-12, -15, -21], [-36, -40, -46]])
        A.stroke(ctx, A.sm([[x0, -634], [x1, -606], [x2, -574]], false), C.hairDk, 1.4, 0.7);
    }, { res: 2, par: 0.35 });
    if (!V) P('ahoge', 'head', 57, (ctx, C, A) => {
      A.shape(ctx, A.sm([[0, -634], [6, -660], [26, -670, 1], [14, -654], [10, -634]]), C.hair, { lw: 1.8 });
    }, { par: 0.3 });

    // headgear
    P('gearFar', 'head', 30, (ctx, C, A) => {
      if (V) A.shape(ctx, A.sm([[30, -626], [34, -664], [62, -690, 1], [50, -654], [46, -624]]), ['l', 34, -630, 60, -690, C.armorSh, C.accent], { lw: 2 });
      else plate(ctx, C, A, A.pl([[26, -628], [30, -690], [48, -640], [42, -624]]), [30, -690, 44, -626], [[A.pl([[30, -690], [36, -660], [30, -630], [26, -628]]), C.accent]]);
    }, { dim: 0.3, par: -0.4 });
    P('gear', 'head', 64, (ctx, C, A) => {
      if (V) {
        // forward-swept horn + visor band
        A.shape(ctx, A.sm([[-34, -604], [-30, -650], [0, -684], [34, -694, 1], [10, -668], [-8, -640], [-12, -606]]), ['l', -30, -610, 30, -694, C.armorSh, C.armor, C.accent], { lw: 2.2,
          in: [[A.sm([[-28, -610], [-24, -650], [4, -680], [-10, -650], [-18, -610]]), '#fff', 3, 0.25]] });
        dark(ctx, C, A, A.pl([[-40, -600], [-10, -612], [-6, -598], [-36, -584]]), [-10, -612, -40, -586], [[A.pl([[-30, -598], [-14, -604], [-13, -600], [-29, -594]]), C.glow]]);
      } else {
        // antenna fin + headset
        plate(ctx, C, A, A.pl([[-34, -606], [-58, -650], [-92, -690], [-52, -624], [-26, -596]]), [-40, -640, -70, -640], [[A.pl([[-58, -650], [-92, -690], [-60, -640]]), C.accent]]);
        A.shape(ctx, A.el(-30, -590, 12, 13), ['l', -24, -600, -38, -580, C.armor, C.armorSh], { lw: 2, in: [[A.el(-30, -590, 6, 6.5), C.accent]] });
        A.shape(ctx, A.el(-30, -590, 3, 3), C.glow, { line: null });
        A.stroke(ctx, A.sm([[-24, -602], [8, -628], [44, -622]], false), C.line, 6.5);
        A.stroke(ctx, A.sm([[-24, -602], [8, -628], [44, -622]], false), C.armor, 4);
        A.stroke(ctx, A.sm([[0, -626], [20, -629]], false), C.gold, 4);
      }
    }, { par: 0.15 });
    sockets.head = ['head', 14, -556];

    // ---------------- near arm + weapon ----------------
    arm('F');
    P('pauldF', 'pauldF', 66, (ctx, C, A) => {
      const g = V ? [[-56, -470], [-48, -500], [-16, -510], [10, -494], [8, -462], [-10, -440], [-44, -444]] : [[-50, -470], [-42, -494], [-14, -502], [7, -489], [5, -462], [-10, -446], [-39, -449]];
      plate(ctx, C, A, A.sm(g.map((q, i) => [q[0], q[1], i === 0 || i === 3 || i === 5])), [0, -500, -40, -448], [
        [A.pl([[-56, -470], [-30, -476], [-22, -444], [-46, -444]]), C.accent],
        [A.el(-14, -492, 16, 6), '#fff', 3, 0.8],
        [A.pl([[-12, -448], [8, -464], [10, -456], [-8, -440]]), C.gold]]);
      A.shape(ctx, A.el(-20, -470, 6, 6), C.gold, { lw: 1.5, in: [[A.el(-20, -470, 3, 3), C.glow]] });
    });
    P('weapon', 'weapon', 70, (ctx, C, A) => {
      if (V) { // rail cannon
        dark(ctx, C, A, A.pl([[-130, -334], [-110, -344], [100, -344], [124, -330], [124, -288], [100, -278], [-120, -278], [-134, -296]]), [0, -344, 0, -278], [
          [A.pl([[-110, -344], [-60, -344], [-90, -278], [-120, -278], [-134, -296], [-130, -334]]), C.accent],
          [A.rect(-140, -340, 280, 8), '#fff', 3, 0.16]]);
        plate(ctx, C, A, A.pl([[110, -340], [384, -332], [392, -322], [384, -316], [110, -318]]), [0, -340, 0, -316]);
        plate(ctx, C, A, A.pl([[110, -302], [384, -300], [392, -294], [384, -286], [110, -282]]), [0, -302, 0, -282]);
        A.glow(ctx, A.pl([[124, -310], [380, -308]], false), C.glow, 3.4, 4);
        for (let i = 0; i < 4; i++) A.shape(ctx, A.rect(150 + i * 58, -322, 14, 26), C.armorDk, { lw: 1.4 });
        A.shape(ctx, A.el(-64, -270, 26, 22), ['l', -64, -292, -64, -248, C.armor, C.armorDk], { lw: 2, in: [[A.el(-64, -270, 12, 10), C.accent]] });
        for (let i = 0; i < 4; i++) A.glow(ctx, A.pl([[10 + i * 20, -336], [2 + i * 20, -320]], false), C.glow, 1.6, 2);
        dark(ctx, C, A, A.rect(-34, -312, 22, 22), [0, -312, 0, -290]);
      } else { // thruster lance
        dark(ctx, C, A, A.rect(-160, -306, 230, 8), [0, -306, 0, -298]);
        A.shape(ctx, A.pl([[-176, -302], [-164, -314], [-144, -314], [-138, -302], [-144, -290], [-164, -290]]), ['l', 0, -314, 0, -290, C.gold, C.goldSh], { lw: 1.8 });
        plate(ctx, C, A, A.pl([[40, -304], [64, -340], [84, -340], [84, -264], [64, -264], [40, -300]]), [60, -340, 60, -264], [[A.pl([[64, -340], [84, -340], [84, -326], [56, -326]]), C.gold], [A.pl([[64, -264], [84, -264], [84, -278], [56, -278]]), C.gold]]);
        const cone = A.pl([[84, -334], [140, -340], [398, -306], [410, -302], [398, -298], [140, -264], [84, -270]]);
        plate(ctx, C, A, cone, [200, -340, 200, -264], [
          [A.pl([[84, -334], [140, -340], [170, -336], [150, -302], [170, -268], [140, -264], [84, -270]]), C.accent],
          [A.pl([[84, -292], [398, -298], [410, -302], [398, -298], [140, -264], [84, -270]]), C.armorSh, 0, 0.7],
          [A.pl([[190, -333], [330, -315], [330, -311], [190, -325]]), '#fff', 2, 0.9]]);
        A.glow(ctx, A.pl([[150, -302], [400, -302]], false), C.glow, 3, 4);
        A.stroke(ctx, A.pl([[230, -328], [222, -276]], false), C.armorDk, 1.6, 0.8);
        A.stroke(ctx, A.pl([[300, -319], [294, -285]], false), C.armorDk, 1.6, 0.8);
      }
    }, { cell: 44 });
    sockets.weaponTip = ['weapon', V ? 396 : 410, V ? -309 : -302];
    sockets.weaponBase = ['weapon', V ? 120 : 90, V ? -309 : -302];
    sockets.weaponButt = ['weapon', V ? -134 : -176, -302];

    return { bones, parts, sockets, tails };
  };
})();
