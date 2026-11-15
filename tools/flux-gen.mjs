// Drive the local Flux Studio (3D Model Generation/flux-studio, port 7880) for character art.
//
//   node tools/flux-gen.mjs t2i  <outdir> "<prompt>" [--batch 4] [--aspect 1:1] [--mp 1|2] [--seed N] [--steps N] [--guidance N]
//   node tools/flux-gen.mjs edit <outdir> "<prompt>" --image <png> [--image <png2>] [--batch 4] [...]
//   node tools/flux-gen.mjs free            # let the studio unload the model
//
// Images land in <outdir>/<tag>-<n>.png (tag = --tag, default the job id). FLUX.2 klein, about 6 s an
// image once the model is loaded; the first job of a session takes longer while it loads.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';

const BASE = process.env.FLUX_URL || 'http://localhost:7880';
const [cmd, outdir, prompt, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : d; };
const opts = (k) => rest.flatMap((v, i) => (v === `--${k}` ? [rest[i + 1]] : []));

async function api(path, init) {
  const r = await fetch(BASE + path, init);
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r;
}
const json = (path, body) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());

if (cmd === 'free') { await json('/api/settings', { freeAfter: true }); console.log('freeAfter on'); process.exit(0); }
if (!['t2i', 'edit'].includes(cmd) || !outdir || !prompt) { console.error('usage: see header'); process.exit(2); }

const body = {
  model: 'klein', mode: cmd, prompt, aspect: opt('aspect', '1:1'), megapixels: +opt('mp', 1),
  batch: +opt('batch', 4), steps: +opt('steps', 4), guidance: opt('guidance') ? +opt('guidance') : undefined, seed: opt('seed') ? +opt('seed') : undefined,
};
if (cmd === 'edit') {
  const imgs = opts('image');
  if (!imgs.length) { console.error('edit needs --image'); process.exit(2); }
  body.images = imgs.map((f) => {
    const ext = extname(f).toLowerCase().replace('.', '').replace('jpg', 'jpeg');
    return `data:image/${ext};base64,${readFileSync(f).toString('base64')}`;
  });
}
await json('/api/settings', { freeAfter: false }); // keep the model loaded across a batch of jobs
const job = await json('/api/jobs', body);
const tag = opt('tag', job.id);
process.stdout.write(`job ${job.id} `);
let j = job, last = '';
for (;;) {
  await new Promise((r) => setTimeout(r, 1500));
  j = await api(`/api/jobs/${job.id}`).then((r) => r.json());
  const ph = `${j.phase} ${Math.round((j.progress || 0) * 100)}%`;
  if (ph !== last) { process.stdout.write(`\n  ${ph}`); last = ph; }
  if (j.status === 'done' || j.status === 'error' || j.status === 'cancelled') break;
}
console.log();
if (j.status !== 'done') { console.error(`job ${j.status}: ${j.error}\n${(j.log || []).join('\n')}`); process.exit(1); }
mkdirSync(outdir, { recursive: true });
const out = [];
for (const [i, name] of j.images.entries()) {
  const buf = Buffer.from(await api(`/files/${job.id}/${name}`).then((r) => r.arrayBuffer()));
  const f = join(outdir, `${tag}-${i + 1}.png`); writeFileSync(f, buf); out.push(f);
}
writeFileSync(join(outdir, `${tag}.json`), JSON.stringify({ job: job.id, params: j.params, prompt, images: out }, null, 1));
console.log(out.join('\n'));
