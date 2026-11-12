// Inline every script into one self-contained HTML file: node tools/build.js [out.html]
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..'), out = process.argv[2] || path.join(root, 'dist', 'duskfall.html');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${fs.readFileSync(path.join(root, f), 'utf8')}\n</script>`);
if (process.argv[3] === '--artifact') { // page fragment for hosts that supply their own document skeleton
  const pick = (re) => (html.match(re) || [, ''])[1];
  html = '<title>' + pick(/<title>([\s\S]*?)<\/title>/) + '</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n<style>' + pick(/<style>([\s\S]*?)<\/style>/) + '</style>\n' + pick(/<body[^>]*>([\s\S]*)<\/body>/);
}
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
console.log('wrote', out, (html.length / 1024).toFixed(0) + ' KB');
