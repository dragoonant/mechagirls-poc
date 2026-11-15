// Make the prologue cinematic's assets from art/prologue/script.json.
//
//   node tools/prologue-gen.mjs images [--batch 2] [--seed N] [id ...]   # Flux stills -> art/prologue/flux/<id>-<n>.png
//   node tools/prologue-gen.mjs pick <id>=<n> [<id>=<n> ...]             # chosen candidates -> art/prologue/<id>.jpg (1600x900)
//   node tools/prologue-gen.mjs voice [--force] [id ...]                 # ElevenLabs narration -> art/prologue/<id>.mp3, plus the music bed
//
// `images` needs the local Flux Studio (see tools/flux-gen.mjs). `voice` needs ELEVENLABS_API_KEY in the
// environment (never in the repo); ELEVENLABS_VOICE overrides the voice id in the script. The music bed
// goes to art/sfx/ambPrologue.mp3 so the engine's ambience loop picks it up like any other sample.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const S = JSON.parse(readFileSync('art/prologue/script.json', 'utf8'));
const [cmd, ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? rest[i + 1] : d; };
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const words = rest.filter((a, i) => !a.startsWith('--') && !(i > 0 && rest[i - 1].startsWith('--') && ['batch', 'seed'].includes(rest[i - 1].slice(2))));

if (cmd === 'images') {
  mkdirSync('art/prologue/flux', { recursive: true });
  const seed = +opt('seed', 7), batch = opt('batch', '2');
  for (const [i, sh] of S.shots.entries()) {
    if (words.length && !words.includes(sh.id)) continue;
    const prompt = `${S.style} ${sh.image}`;
    console.log(`\n== ${sh.id}`);
    execFileSync('node', ['tools/flux-gen.mjs', 't2i', 'art/prologue/flux', prompt, '--aspect', '16:9', '--mp', '2', '--batch', batch, '--seed', String(seed + i * 100), '--tag', sh.id], { stdio: 'inherit' });
  }
  execFileSync('node', ['tools/flux-gen.mjs', 'free'], { stdio: 'inherit' });
} else if (cmd === 'pick') {
  const py = `
import sys; from PIL import Image
for a in sys.argv[1:]:
    i, n = a.split('='); im = Image.open(f'art/prologue/flux/{i}-{n}.png').convert('RGB')
    im = im.resize((1600, 900), Image.LANCZOS); im.save(f'art/prologue/{i}.jpg', quality=84, optimize=True, progressive=True)
    print(i, n, im.size)`;
  execFileSync('python', ['-I', '-c', py, ...words], { stdio: 'inherit' });
} else if (cmd === 'voice') {
  const KEY = process.env.ELEVENLABS_API_KEY;
  if (!KEY) { console.error('ELEVENLABS_API_KEY is not set.'); process.exit(2); }
  const force = flags.has('--force');
  const voice = process.env.ELEVENLABS_VOICE || S.voice.voiceId;
  const rec = existsSync('art/prologue/voice.json') ? JSON.parse(readFileSync('art/prologue/voice.json', 'utf8')) : {};
  for (const sh of S.shots) {
    if (words.length && !words.includes(sh.id)) continue;
    const file = `art/prologue/${sh.id}.mp3`;
    if (existsSync(file) && !force) { console.log(`skip ${sh.id} (exists)`); continue; }
    process.stdout.write(`${sh.id.padEnd(12)} ... `);
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_96`, {
      method: 'POST', headers: { 'xi-api-key': KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ text: sh.text, model_id: S.voice.model, voice_settings: S.voice.settings }),
    });
    if (!r.ok) { console.log(`FAILED ${r.status} ${(await r.text()).slice(0, 300)}`); continue; }
    const buf = Buffer.from(await r.arrayBuffer()); writeFileSync(file, buf);
    rec[sh.id] = { text: sh.text, voice, model: S.voice.model, bytes: buf.length }; console.log(`${(buf.length / 1024).toFixed(0)} KB`);
  }
  if (!words.length || words.includes('bed')) {
    const file = 'art/sfx/ambPrologue.mp3';
    if (existsSync(file) && !force) console.log('skip bed (exists)');
    else {
      process.stdout.write(`bed          ${S.bed.seconds}s ... `);
      const r = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_96', {
        method: 'POST', headers: { 'xi-api-key': KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ text: S.bed.text, duration_seconds: S.bed.seconds, prompt_influence: 0.45, loop: true }),
      });
      if (!r.ok) console.log(`FAILED ${r.status} ${(await r.text()).slice(0, 300)}`);
      else { const buf = Buffer.from(await r.arrayBuffer()); writeFileSync(file, buf); rec.bed = { ...S.bed, bytes: buf.length }; console.log(`${(buf.length / 1024).toFixed(0)} KB`); }
    }
  }
  writeFileSync('art/prologue/voice.json', JSON.stringify(rec, null, 1));
} else { console.error('usage: see header'); process.exit(2); }
