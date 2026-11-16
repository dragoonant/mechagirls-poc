// Make the prologue cinematic's assets from art/prologue/script.json.
//
//   node tools/prologue-gen.mjs images [--batch 2] [--seed N] [id ...]   # Flux stills -> art/prologue/flux/<id>-<n>.png
//   node tools/prologue-gen.mjs pick <id>=<n> [<id>=<n> ...]             # chosen candidates -> art/prologue/<id>.jpg (1600x900)
//   node tools/prologue-gen.mjs voice [--force] [id ...]                 # ElevenLabs narration -> art/prologue/<id>.mp3, plus the music bed
//
// `images` needs the local Flux Studio (see tools/flux-gen.mjs). `voice` uses the ElevenLabs SDK, which
// reads ELEVENLABS_API_KEY; the key lives in the gitignored .env.local written by
// `npx -y @elevenlabs/cli@latest onboard init`, so run it as
//   node --env-file=.env.local tools/prologue-gen.mjs voice
// ELEVENLABS_VOICE overrides the voice id in the script. The music bed goes to art/sfx/ambPrologue.mp3
// so the engine's ambience loop picks it up like any other sample.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

/** The SDK returns a web ReadableStream (or a Node stream); collect either into a Buffer. */
async function toBuffer(audio) {
  const chunks = [];
  for await (const c of audio) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks);
}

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
  // ElevenLabs through the official SDK; it reads ELEVENLABS_API_KEY itself. Run with
  //   node --env-file=.env.local tools/prologue-gen.mjs voice
  if (!process.env.ELEVENLABS_API_KEY) { console.error('ELEVENLABS_API_KEY is not set: run `npx -y @elevenlabs/cli@latest onboard init` once, then use node --env-file=.env.local'); process.exit(2); }
  const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js');
  const client = new ElevenLabsClient();
  const force = flags.has('--force');
  const voice = process.env.ELEVENLABS_VOICE || S.voice.voiceId;
  const rec = existsSync('art/prologue/voice.json') ? JSON.parse(readFileSync('art/prologue/voice.json', 'utf8')) : {};
  const { stability, similarity_boost: similarityBoost } = S.voice.settings;
  for (const [i, sh] of S.shots.entries()) {
    if (words.length && !words.includes(sh.id)) continue;
    const file = `art/prologue/${sh.id}.mp3`;
    if (existsSync(file) && !force) { console.log(`skip ${sh.id} (exists)`); continue; }
    process.stdout.write(`${sh.id.padEnd(12)} ... `);
    try {
      // request stitching: each line knows its neighbours so the eight clips read as one entry
      const audio = await client.textToSpeech.convert(voice, {
        text: sh.text, modelId: S.voice.model, outputFormat: 'mp3_44100_96',
        voiceSettings: { stability, similarityBoost },
        previousText: S.shots[i - 1]?.text, nextText: S.shots[i + 1]?.text,
      });
      const buf = await toBuffer(audio); writeFileSync(file, buf);
      rec[sh.id] = { text: sh.text, voice, model: S.voice.model, bytes: buf.length }; console.log(`${(buf.length / 1024).toFixed(0)} KB`);
    } catch (e) { console.log(`FAILED ${e.statusCode ?? ''} ${String(e.message).slice(0, 300)}`); }
  }
  if (!words.length || words.includes('bed')) {
    const file = 'art/sfx/ambPrologue.mp3';
    if (existsSync(file) && !force) console.log('skip bed (exists)');
    else {
      process.stdout.write(`bed          ${S.bed.seconds}s ... `);
      try {
        // the Music API first (a real instrumental); the sound-effects model as the fallback
        let buf, how = 'music_v2_5';
        try {
          buf = await toBuffer(await client.music.compose({ prompt: S.bed.text, musicLengthMs: S.bed.seconds * 1000, modelId: 'music_v2_5', forceInstrumental: true }));
        } catch (e) {
          how = `eleven_text_to_sound_v3 (music failed: ${e.statusCode ?? e.message})`;
          buf = await toBuffer(await client.textToSoundEffects.convert({ text: S.bed.text, modelId: 'eleven_text_to_sound_v3', durationSeconds: S.bed.seconds, promptInfluence: 0.45, loop: true, outputFormat: 'mp3_44100_96' }));
        }
        writeFileSync(file, buf); rec.bed = { ...S.bed, how, bytes: buf.length }; console.log(`${(buf.length / 1024).toFixed(0)} KB via ${how}`);
      } catch (e) { console.log(`FAILED ${e.statusCode ?? ''} ${String(e.message).slice(0, 300)}`); }
    }
  }
  writeFileSync('art/prologue/voice.json', JSON.stringify(rec, null, 1));
} else { console.error('usage: see header'); process.exit(2); }
