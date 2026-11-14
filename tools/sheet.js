// usage: node tools/sheet.js out.png t1 t2 ... [--mesh]  -> contact sheet of scene frames
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const args = process.argv.slice(2), out = args[0], mesh = args.includes('--mesh');
  const ts = args.slice(1).filter((a) => !a.startsWith('--')).map(Number);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  p.on('console', (m) => console.log('[console]', m.text())); p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto('file://' + path.resolve('index.html') + '?t=0.01' + (mesh ? '&mesh=1' : ''));
  await p.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 });
  const shots = [];
  for (const t of ts) {
    await p.evaluate((t) => { MG.seek(t); }, t); await p.waitForTimeout(120);
    shots.push((await p.locator('#stage').screenshot()).toString('base64'));
  }
  const cols = Math.min(3, ts.length), rows = Math.ceil(ts.length / cols);
  const pg = await b.newPage({ viewport: { width: cols * 640, height: rows * 360 } });
  await pg.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},640px);background:#000">` +
    shots.map((s, i) => `<div style="position:relative"><img src="data:image/png;base64,${s}" width=640 height=360><span style="position:absolute;left:4px;top:2px;color:#ff0;font:bold 14px monospace;background:#000">${ts[i]}</span></div>`).join('') + '</body>');
  await pg.screenshot({ path: out }); await b.close();
})();
