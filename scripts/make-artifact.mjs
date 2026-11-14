// Turns the single-file Vite build into the fragment the Artifact publisher expects
// (no doctype/html/head/body of its own).
import { readFileSync, writeFileSync } from 'node:fs';
const html = readFileSync('dist/index.html', 'utf8');
const grab = (re) => [...html.matchAll(re)].map((m) => m[0]).join('\n');
const out = [
  grab(/<title>[\s\S]*?<\/title>/g),
  grab(/<style[\s\S]*?<\/style>/g),
  '<div id="game"></div>',
  grab(/<script[\s\S]*?<\/script>/g),
].join('\n');
writeFileSync('dist/artifact.html', out);
console.log(`dist/artifact.html ${(out.length / 1024).toFixed(0)} KB`);
