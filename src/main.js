// App shell: canvas sizing, main loop, playback controls, rig viewer.
(() => {
  const M = MG, $ = (id) => document.getElementById(id);
  const cv = $('stage'), ctx = cv.getContext('2d');
  const q = new URLSearchParams(location.search);
  let glr, scene, k = 1, paused = false, speed = 1, last = 0, mode = 'battle';
  const viewer = { ch: null, drag: null };

  function resize() {
    const box = $('wrap').getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = box.width, h = (w * 9) / 16; if (h > box.height) { h = box.height; w = (h * 16) / 9; }
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    cv.width = Math.max(320, Math.round(w * dpr)); cv.height = Math.round((cv.width * 9) / 16);
    k = cv.width / 1920; glr.resize(cv.width, cv.height);
  }

  function renderViewer(dt) {
    const c = viewer.ch, z = 1.3 * k;
    c.update(dt);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, 1080); g.addColorStop(0, '#1b1647'); g.addColorStop(1, '#5a3a8a');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1920, 1080);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'; ctx.lineWidth = 1;
    for (let i = 0; i < 1920; i += 60) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 1080); ctx.stroke(); }
    for (let i = 0; i < 1080; i += 60) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(1920, i); ctx.stroke(); }
    const cam = [z, 0, 0, z, 760 * k, 960 * k];
    ctx.setTransform(1, 0, 0, 1, 0, 0); c.draw(ctx, cam);
    if ($('vmesh').checked) { ctx.setTransform(...cam); c.rig.debug(ctx, 0.55); }
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = '600 20px system-ui, sans-serif';
    ctx.fillText(`${c.name} — ${c.rig.parts.length} art meshes · ${c.rig.bones.length} deformers · ${c.rig.bones.filter((b) => b.phys).length} physics pendulums · drag the model to shake it`, 40, 1046);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000) * speed; last = now;
    if (mode === 'viewer') renderViewer(paused ? 0 : dt);
    else {
      if (!paused) {
        scene.update(dt);
        if (scene.tl.t >= scene.duration) scene.reset();
      }
      scene.render(ctx, k);
      $('seek').value = (scene.tl.t / scene.duration) * 1000;
    }
    requestAnimationFrame(frame);
  }

  function seek(t) { scene.reset(); for (let i = 0, n = Math.round(t * 60); i < n; i++) scene.update(1 / 60); }
  M.seek = seek;

  const SL = [['headX', -1, 1], ['headY', -1, 1], ['head', -30, 30], ['eye', 0, 1.2], ['brow', -1, 1], ['mouth', 0, 1], ['lean', -40, 40], ['chest', -25, 25],
    ['armF1', -170, 120], ['armF2', -130, 0], ['weapon', -60, 170], ['armB1', -120, 100], ['legF1', -90, 60], ['legF2', 0, 120], ['wing', -25, 55], ['flutter', 0, 3]];
  function setViewer(which, poseName) {
    const c = (viewer.ch = which === 'siege' ? scene.rival : scene.hero);
    c.flip = 1; c.x = 0; c.y = 0; c.alpha = 1; c.flash = 0; c.trail = 0; c.hover = 1; scene.tw.clear();
    c.setPose(poseName || 'idle'); c.warp();
    const box = $('sliders'); box.innerHTML = '';
    for (const [n, a, b] of SL) {
      const row = document.createElement('label'); row.innerHTML = `<span>${n}</span><input type="range" min="${a}" max="${b}" step="${(b - a) / 200}" value="${c.P[n]}">`;
      row.querySelector('input').oninput = (e) => { c.P[n] = +e.target.value; };
      box.appendChild(row);
    }
  }
  function setMode(m) {
    mode = m; document.body.dataset.mode = m;
    if (m === 'viewer') { paused = false; setViewer($('vmodel').value, $('vpose').value); }
    else { scene.rival.flip = -1; scene.reset(); paused = false; }
    $('play').textContent = paused ? 'Play' : 'Pause';
  }

  function init() {
    try { glr = M.glr = new M.GLR(); } catch (e) { $('err').textContent = 'WebGL is required to draw the rigs: ' + e.message; return; }
    resize(); scene = M.scene = new M.Scene(glr);
    window.addEventListener('resize', resize);
    $('play').onclick = () => { paused = !paused; $('play').textContent = paused ? 'Play' : 'Pause'; };
    $('restart').onclick = () => { if (mode === 'battle') scene.reset(); paused = false; $('play').textContent = 'Pause'; };
    $('speed').onchange = (e) => { speed = +e.target.value; };
    $('mesh').onchange = (e) => { scene.showMesh = e.target.checked; };
    $('seek').oninput = (e) => { seek((e.target.value / 1000) * scene.duration); };
    $('toViewer').onclick = () => setMode(mode === 'viewer' ? 'battle' : 'viewer');
    $('vmodel').onchange = $('vpose').onchange = () => setViewer($('vmodel').value, $('vpose').value);
    for (const p of M.POSES) $('vpose').add(new Option(p, p, p === 'idle', p === 'idle'));
    // drag the model in the viewer to exercise the physics
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 1920, ((e.clientY - r.top) / r.height) * 1080]; };
    cv.addEventListener('pointerdown', (e) => { if (mode === 'viewer') { viewer.drag = pos(e); cv.setPointerCapture(e.pointerId); } });
    cv.addEventListener('pointermove', (e) => { if (!viewer.drag) return; const p = pos(e); viewer.ch.x += (p[0] - viewer.drag[0]) / 1.3; viewer.ch.y += (p[1] - viewer.drag[1]) / 1.3; viewer.drag = p; });
    cv.addEventListener('pointerup', () => { viewer.drag = null; scene.tw.to(viewer.ch, { x: 0, y: 0 }, 0.6, M.ease.outBack); });
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); $('play').click(); }
      if (e.key === 'm') { $('mesh').checked = !$('mesh').checked; scene.showMesh = $('mesh').checked; }
      if (e.key === 'r') $('restart').click();
      if (e.key === 'v') $('toViewer').click();
    });
    if (q.get('mesh')) { scene.showMesh = true; $('mesh').checked = true; $('vmesh').checked = true; }
    if (q.get('viewer')) { $('vmodel').value = q.get('viewer') === 'siege' ? 'siege' : 'lancer'; if (q.get('pose')) $('vpose').value = q.get('pose'); setMode('viewer'); for (let i = 0; i < 60; i++) viewer.ch.update(1 / 60); }
    if (q.get('t')) { seek(+q.get('t')); paused = true; $('play').textContent = 'Play'; }
    last = performance.now(); requestAnimationFrame((n) => { frame(n); document.title = 'ready'; });
  }
  init();
})();
