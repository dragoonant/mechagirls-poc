// usage: node tools/shot.js <url-path?query> <out.png> [w] [h] [waitTitle]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [, , url, out, w = 1800, h = 900] = process.argv;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
  p.on('console', (m) => console.log('[console]', m.text()));
  p.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await p.goto('file://' + path.resolve(url.split('?')[0]) + (url.includes('?') ? '?' + url.split('?')[1] : ''));
  await p.waitForFunction(() => document.title === 'ready', null, { timeout: 60000 }).catch((e) => console.log('timeout'));
  await p.screenshot({ path: out });
  await b.close();
})();
