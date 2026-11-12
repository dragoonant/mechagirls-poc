// Rig runtime: a small Live2D-style puppet engine.
//   - every part is painted once into its own texture ("art mesh"), then triangulated into a grid
//   - vertices are deformed each frame: local affine (eyes/mouth), parallax (head turn),
//     cloth wave, then rigid or smooth-skinned bone transforms
//   - pendulum physics drives hair, cloth and armour plates from the motion of their parents
//   - WebGL draws the deformed meshes with premultiplied alpha
(() => {
  const M = MG;
  const EXT = { x0: -700, y0: -900, x1: 700, y1: 200 }; // model-space area scanned for part bounds

  // ---------- WebGL renderer ----------
  class GLR {
    constructor() {
      this.canvas = document.createElement('canvas');
      const opt = { premultipliedAlpha: true, antialias: true, alpha: true };
      let gl = this.canvas.getContext('webgl2', opt);
      this.gl2 = !!gl;
      if (!gl) gl = this.canvas.getContext('webgl', opt);
      if (!gl) throw new Error('WebGL unavailable');
      this.gl = gl;
      const vs = `attribute vec2 p; attribute vec2 uv; uniform vec4 cam0; uniform vec2 cam1; uniform vec2 res; varying vec2 v;
        void main(){ vec2 s = vec2(cam0.x*p.x + cam0.z*p.y + cam1.x, cam0.y*p.x + cam0.w*p.y + cam1.y);
          gl_Position = vec4(s.x/res.x*2.0-1.0, 1.0-s.y/res.y*2.0, 0.0, 1.0); v = uv; }`;
      const fs = `precision mediump float; varying vec2 v; uniform sampler2D t; uniform vec4 mul; uniform vec4 flash;
        void main(){ vec4 c = texture2D(t, v); c.rgb = mix(c.rgb*mul.rgb, flash.rgb*c.a, flash.a); gl_FragColor = c*mul.a; }`;
      const sh = (type, src) => {
        const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
      };
      const pr = (this.prog = gl.createProgram());
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(pr, 0, 'p'); gl.bindAttribLocation(pr, 1, 'uv');
      gl.linkProgram(pr); gl.useProgram(pr);
      this.u = {};
      for (const n of ['cam0', 'cam1', 'res', 'mul', 'flash', 't']) this.u[n] = gl.getUniformLocation(pr, n);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }
    resize(w, h) {
      if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    }
    texture(cv) {
      const gl = this.gl, t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (this.gl2) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
      else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      return t;
    }
    // cam: 2x3 matrix world -> pixel
    begin(cam) {
      const gl = this.gl;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(this.u.cam0, cam[0], cam[1], cam[2], cam[3]);
      gl.uniform2f(this.u.cam1, cam[4], cam[5]);
      gl.uniform2f(this.u.res, this.canvas.width, this.canvas.height);
    }
    style(mul, flash) {
      this.gl.uniform4fv(this.u.mul, mul); this.gl.uniform4fv(this.u.flash, flash);
    }
    draw(part) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, part.tex);
      gl.bindBuffer(gl.ARRAY_BUFFER, part.pbuf); gl.bufferData(gl.ARRAY_BUFFER, part.out, gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, part.ubuf); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.ibuf);
      gl.drawElements(gl.TRIANGLES, part.idx.length, gl.UNSIGNED_SHORT, 0);
    }
  }
  M.GLR = GLR;

  // ---------- Rig ----------
  class Rig {
    // def: { bones:[{name,parent,x,y,phys?}], parts:[{name,bone,z,draw,skin?,par?,local?,wave?,alpha?,res?,dim?}], sockets:{name:[bone,x,y]} }
    constructor(glr, def, palette) {
      this.glr = glr; this.C = palette; this.time = 0;
      this.bones = []; this.bone = {};
      for (const d of def.bones) {
        const b = { name: d.name, parent: d.parent ? this.bone[d.parent] : null, px: d.x, py: d.y,
          a: 0, sx: 1, sy: 1, tx: 0, ty: 0, pa: 0, phys: d.phys || null, m: [1, 0, 0, 1, 0, 0] };
        if (d.parent && !b.parent) throw new Error('bone order: ' + d.name);
        this.bones.push(b); this.bone[d.name] = b;
      }
      this.sockets = def.sockets || {};
      this.root = [1, 0, 0, 1, 0, 0];
      this.parX = 0; this.parY = 0; // head parallax (model units per unit depth)
      this.parts = def.parts.map((d) => this._buildPart(d)).filter(Boolean).sort((a, b) => a.z - b.z);
      this.part = {}; for (const p of this.parts) this.part[p.name] = p;
    }

    _buildPart(d) {
      const A = M.art, gl = this.glr.gl;
      // 1) find bounds with a low-res raster pass
      const ls = 0.25, lw = Math.ceil((EXT.x1 - EXT.x0) * ls), lh = Math.ceil((EXT.y1 - EXT.y0) * ls);
      const lc = document.createElement('canvas'); lc.width = lw; lc.height = lh;
      const lx = lc.getContext('2d', { willReadFrequently: true });
      lx.setTransform(ls, 0, 0, ls, -EXT.x0 * ls, -EXT.y0 * ls);
      A.begin(lx, ls, this.C, d.lw); d.draw(lx, this.C, A);
      const px = lx.getImageData(0, 0, lw, lh).data;
      let x0 = lw, y0 = lh, x1 = -1, y1 = -1;
      for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) if (px[(y * lw + x) * 4 + 3] > 2) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 < 0) { console.warn('empty part', d.name); return null; }
      const pad = 8;
      const bx0 = x0 / ls + EXT.x0 - pad, by0 = y0 / ls + EXT.y0 - pad;
      const bx1 = (x1 + 1) / ls + EXT.x0 + pad, by1 = (y1 + 1) / ls + EXT.y0 + pad;
      const bw = bx1 - bx0, bh = by1 - by0;
      // 2) paint the texture
      const s = (d.res || 1) * M.TEXSCALE;
      const cv = document.createElement('canvas');
      cv.width = Math.ceil(bw * s); cv.height = Math.ceil(bh * s);
      const cx = cv.getContext('2d');
      cx.setTransform(s, 0, 0, s, -bx0 * s, -by0 * s);
      A.begin(cx, s, this.C, d.lw); d.draw(cx, this.C, A);
      A.finish(cx, d.dim, bx0, by0, bw, bh);
      // 3) grid mesh
      const cell = d.cell || 30;
      const nx = Math.max(1, Math.round(bw / cell)), ny = Math.max(1, Math.round(bh / cell));
      const nv = (nx + 1) * (ny + 1);
      const rest = new Float32Array(nv * 2), uv = new Float32Array(nv * 2), idx = new Uint16Array(nx * ny * 6);
      for (let j = 0, k = 0; j <= ny; j++) for (let i = 0; i <= nx; i++, k++) {
        rest[k * 2] = bx0 + (bw * i) / nx; rest[k * 2 + 1] = by0 + (bh * j) / ny;
        uv[k * 2] = i / nx; uv[k * 2 + 1] = j / ny;
      }
      for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, e = c + 1;
        idx[k++] = a; idx[k++] = b; idx[k++] = c; idx[k++] = b; idx[k++] = e; idx[k++] = c;
      }
      const p = { name: d.name, z: d.z, bone: this.bone[d.bone], par: d.par || 0, local: d.local || null,
        wave: d.wave || null, alpha: d.alpha || null, rest, uv, idx, nx, ny, out: new Float32Array(nv * 2),
        tex: this.glr.texture(cv), a: 1 };
      if (!p.bone) throw new Error('part bone: ' + d.name + ' -> ' + d.bone);
      // smooth skinning along a bone chain: weights from projection on the chain axis
      if (d.skin) {
        const bs = d.skin.bones.map((n) => this.bone[n]);
        const r = d.skin.r || 22;
        const b0 = bs[0], bn = bs[bs.length - 1];
        const tip = d.skin.tip || [bn.px + (bn.px - b0.px) * 0.5, bn.py + (bn.py - b0.py) * 0.5];
        let ax = tip[0] - b0.px, ay = tip[1] - b0.py; const al = Math.hypot(ax, ay); ax /= al; ay /= al;
        const w = new Float32Array(nv * (bs.length - 1));
        for (let k = 0; k < nv; k++) {
          const sp = (rest[k * 2] - b0.px) * ax + (rest[k * 2 + 1] - b0.py) * ay;
          for (let j = 1; j < bs.length; j++) {
            const sj = (bs[j].px - b0.px) * ax + (bs[j].py - b0.py) * ay;
            w[k * (bs.length - 1) + j - 1] = M.smooth(sj - r, sj + r, sp);
          }
        }
        p.skin = { bones: bs, w };
      }
      if (p.wave) {
        const [wx0, wy0, wx1, wy1] = p.wave.axis; let ax = wx1 - wx0, ay = wy1 - wy0; const al = Math.hypot(ax, ay);
        p.waveS = new Float32Array(nv);
        for (let k = 0; k < nv; k++) p.waveS[k] = ((rest[k * 2] - wx0) * ax + (rest[k * 2 + 1] - wy0) * ay) / (al * al);
        p.waveN = [-ay / al, ax / al];
      }
      p.pbuf = gl.createBuffer(); p.ubuf = gl.createBuffer(); p.ibuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, p.ubuf); gl.bufferData(gl.ARRAY_BUFFER, uv, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, p.ibuf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      return p;
    }

    resetPhysics() { for (const b of this.bones) { b.pp = null; b.pa = 0; } }

    // Solve bone world matrices (with physics), then deform every mesh.
    update(dt, P) {
      this.time += dt;
      const step = Math.min(dt, 1 / 30) * 60;
      for (const b of this.bones) {
        const pm = b.parent ? b.parent.m : this.root;
        if (b.phys && dt > 0) {
          const ph = b.phys;
          const m0 = M.mmul(pm, M.mpivot(b.px, b.py, b.a, b.sx, b.sy, b.px + b.tx, b.py + b.ty));
          const A = M.mapply(pm, b.px + b.tx, b.py + b.ty), R = M.mapply(m0, ph.tip[0], ph.tip[1]);
          if (!b.pp) { b.pp = R.slice(); b.pv = R.slice(); }
          const damp = Math.pow(ph.damp, step);
          const vx = (b.pp[0] - b.pv[0]) * damp, vy = (b.pp[1] - b.pv[1]) * damp;
          b.pv[0] = b.pp[0]; b.pv[1] = b.pp[1];
          const k = 1 - Math.pow(1 - ph.stiff, step);
          b.pp[0] += vx + (ph.wind || 0) * step; b.pp[1] += vy + (ph.grav || 0) * step * step;
          b.pp[0] += (R[0] - b.pp[0]) * k; b.pp[1] += (R[1] - b.pp[1]) * k;
          const len = Math.hypot(R[0] - A[0], R[1] - A[1]) || 1;
          let dx = b.pp[0] - A[0], dy = b.pp[1] - A[1]; const dl = Math.hypot(dx, dy) || 1;
          dx *= len / dl; dy *= len / dl; b.pp[0] = A[0] + dx; b.pp[1] = A[1] + dy;
          let da = Math.atan2(dy, dx) - Math.atan2(R[1] - A[1], R[0] - A[0]);
          while (da > Math.PI) da -= M.TAU; while (da < -Math.PI) da += M.TAU;
          if (pm[0] * pm[3] - pm[1] * pm[2] < 0) da = -da;
          const lim = ph.limit || 75;
          b.pa = M.clamp((da * 180) / Math.PI, -lim, lim);
        }
        b.m = M.mmul(pm, M.mpivot(b.px, b.py, b.a + b.pa, b.sx, b.sy, b.px + b.tx, b.py + b.ty));
      }
      const L = [1, 0, 0, 1, 0, 0];
      for (const p of this.parts) {
        p.a = p.alpha ? p.alpha(P) : 1;
        if (p.a <= 0.003) continue;
        const rest = p.rest, out = p.out, n = rest.length / 2;
        let hasL = false;
        if (p.local) { p.local(P, L); hasL = true; }
        const ox = p.par * this.parX, oy = p.par * this.parY;
        const m = p.bone.m, sk = p.skin, nb = sk ? sk.bones.length - 1 : 0;
        const wv = p.wave, wt = this.time;
        for (let k = 0; k < n; k++) {
          let x = rest[k * 2], y = rest[k * 2 + 1];
          if (hasL) { const lx = L[0] * x + L[2] * y + L[4]; y = L[1] * x + L[3] * y + L[5]; x = lx; }
          x += ox; y += oy;
          if (wv) {
            const s = p.waveS[k], amp = wv.amp * M.clamp(s) * (1 + (P.flutter || 0));
            const w = Math.sin(s * wv.freq - wt * wv.speed) * amp;
            x += p.waveN[0] * w; y += p.waveN[1] * w;
          }
          let X, Y;
          if (sk) {
            let b = sk.bones[0].m;
            X = b[0] * x + b[2] * y + b[4]; Y = b[1] * x + b[3] * y + b[5];
            for (let j = 0; j < nb; j++) {
              const w = sk.w[k * nb + j];
              if (w <= 0) break;
              b = sk.bones[j + 1].m;
              X += (b[0] * x + b[2] * y + b[4] - X) * w; Y += (b[1] * x + b[3] * y + b[5] - Y) * w;
            }
          } else { X = m[0] * x + m[2] * y + m[4]; Y = m[1] * x + m[3] * y + m[5]; }
          out[k * 2] = X; out[k * 2 + 1] = Y;
        }
      }
    }

    // opts: {mul:[r,g,b,a], flash:[r,g,b,amount]}
    render(cam, opts = {}) {
      const g = this.glr; g.begin(cam);
      const mul = opts.mul || [1, 1, 1, 1], flash = opts.flash || [1, 1, 1, 0];
      for (const p of this.parts) {
        if (p.a <= 0.003) continue;
        const a = mul[3] * p.a;
        g.style([mul[0] * a, mul[1] * a, mul[2] * a, a], flash);
        g.draw(p);
      }
    }

    // world position + direction of a named socket
    socket(name) {
      const s = this.sockets[name], b = this.bone[s[0]];
      const p = M.mapply(b.m, s[1], s[2]);
      return { x: p[0], y: p[1], ang: Math.atan2(b.m[1], b.m[0]), bone: b };
    }

    // debug overlay: mesh wireframes + bones (ctx already has the camera transform)
    debug(ctx, lw) {
      ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(120,255,220,0.5)';
      ctx.beginPath();
      for (const p of this.parts) {
        if (p.a <= 0.003) continue;
        const o = p.out, nx = p.nx, ny = p.ny, W = nx + 1;
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const k = (j * W + i) * 2;
          if (i < nx) { ctx.moveTo(o[k], o[k + 1]); ctx.lineTo(o[k + 2], o[k + 3]); }
          if (j < ny) { ctx.moveTo(o[k], o[k + 1]); ctx.lineTo(o[k + W * 2], o[k + W * 2 + 1]); }
          if (i < nx && j < ny) { ctx.moveTo(o[k + 2], o[k + 3]); ctx.lineTo(o[k + W * 2], o[k + W * 2 + 1]); }
        }
      }
      ctx.stroke();
      for (const b of this.bones) {
        const p = M.mapply(b.m, b.px, b.py);
        if (b.parent) {
          const q = M.mapply(b.parent.m, b.parent.px, b.parent.py);
          ctx.strokeStyle = b.phys ? 'rgba(255,120,220,0.9)' : 'rgba(255,220,90,0.9)';
          ctx.lineWidth = lw * 2.2; ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(p[0], p[1]); ctx.stroke();
        }
        ctx.fillStyle = b.phys ? '#ff7ad9' : '#ffe066';
        ctx.beginPath(); ctx.arc(p[0], p[1], lw * 3.2, 0, M.TAU); ctx.fill();
      }
    }
  }
  M.Rig = Rig;
  M.TEXSCALE = 2;
})();
