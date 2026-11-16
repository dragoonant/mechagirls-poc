// Generate the game's sound effects with the ElevenLabs sound-effects API.
//
//   node tools/sfx-gen.mjs [name ...]      # all sounds in LIST, or only the named ones
//   node tools/sfx-gen.mjs --list
//
// Uses the ElevenLabs SDK, which reads ELEVENLABS_API_KEY; the key lives in the gitignored .env.local
// written by `npx -y @elevenlabs/cli@latest onboard init`, so run it as
//   node --env-file=.env.local tools/sfx-gen.mjs [name ...]
// Writes art/sfx/<name>.mp3 next to a prompts.json record; existing files are skipped unless
// --force is given. Each call costs credits (roughly 100 per second of audio), so the list is short
// and the durations tight.
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const KEY = process.env.ELEVENLABS_API_KEY;
const OUT = 'art/sfx';
const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));

// name: [prompt, seconds, promptInfluence]. Loops are flagged so the API renders them seamless.
const LIST = {
  hit:       ['Single sharp metal-on-metal impact, a sword striking armour plate, short, dry, no reverb tail', 0.7, 0.6],
  heavy:     ['Huge heavy mech impact, a two-ton greatsword slamming into steel armour with a deep sub thud and metal ring', 1.2, 0.6],
  slash:     ['Fast heavy sword swing whoosh cutting the air, with a thin metallic ring at the end', 0.7, 0.5],
  shot:      ['Single shot from a heavy rotary cannon, sharp mechanical crack, short', 0.5, 0.6],
  heal:      ['Soft rising two-note electronic chime, warm and gentle, a repair drone finishing its work', 0.9, 0.5],
  cut:       ['Dramatic anime cut-in sting: a fast rising whoosh into a bright metallic slam with a short shimmering tail', 1.4, 0.5],
  beam:      ['Resonant energy beam charging and firing, choir-like harmonic hum rising then releasing, sacred and cold', 1.6, 0.5],
  shatter:   ['Energy shield breaking: crystalline glass shatter with a deep metallic crack underneath', 1.2, 0.6],
  dash:      ['Mech thruster burst, a short jet whoosh with a crackling ignition, passing quickly', 0.8, 0.5],
  guard:     ['Solid shield block, a heavy metal clang against a tower shield, short and dull', 0.6, 0.6],
  lost:      ['Low electronic signal failing: a descending sine tone with static dropping to silence, mournful', 1.6, 0.6],
  relieved:  ['Solo bugle playing a slow, mournful, three-note military call, warm brass, distant, with a soft reverb tail', 3.5, 0.5],
  daybreak:  ['Solo bugle playing a bright, quick, rising military wake-up call, confident brass fanfare, three fast notes', 2.2, 0.5],
  capture:   ['Radio relay tuning in: soft static sweep resolving into a clear bright confirmation tone', 1.4, 0.5],
  click:     ['Soft interface click, a small mechanical switch, very short', 0.5, 0.7],
  mission:   ['Deep single taiko drum hit with a low metallic swell underneath, cinematic, short tail', 1.6, 0.5],
  alarm:     ['Short two-tone electronic alert from a mech cockpit, urgent but quiet', 0.9, 0.6],
  ambWorld:  ['Ambient loop: light wind through ruined concrete, distant gulls, small waves lapping on a quay, very quiet, no music', 10, 0.4, true],
  ambFactory:['Ambient loop: dripping water echoing in a vast flooded industrial hall, slow drips, faint wind in broken skylights, no music', 10, 0.4, true],
  ambDock:   ['Ambient loop: hollow wind inside a huge concrete basin, distant creaking steel, water trickling, no music', 10, 0.4, true],
};

if (args.includes('--list')) { console.log(Object.keys(LIST).join('\n')); process.exit(0); }
if (!KEY) { console.error('ELEVENLABS_API_KEY is not set: run `npx -y @elevenlabs/cli@latest onboard init` once, then use node --env-file=.env.local'); process.exit(2); }
const { ElevenLabsClient } = await import('@elevenlabs/elevenlabs-js');
const client = new ElevenLabsClient();
mkdirSync(OUT, { recursive: true });
const record = existsSync(join(OUT, 'prompts.json')) ? JSON.parse(readFileSync(join(OUT, 'prompts.json'), 'utf8')) : {};

for (const [name, [text, seconds, influence, loop]] of Object.entries(LIST)) {
  if (only.length && !only.includes(name)) continue;
  const file = join(OUT, `${name}.mp3`);
  if (existsSync(file) && !force) { console.log(`skip ${name} (exists)`); continue; }
  process.stdout.write(`${name.padEnd(11)} ${seconds}s ... `);
  let buf;
  try {
    const audio = await client.textToSoundEffects.convert({ text, modelId: 'eleven_text_to_sound_v3', durationSeconds: seconds, promptInfluence: influence, loop: !!loop, outputFormat: 'mp3_44100_96' });
    const chunks = []; for await (const c of audio) chunks.push(Buffer.from(c)); buf = Buffer.concat(chunks);
  } catch (e) { console.log(`FAILED ${e.statusCode ?? ''} ${String(e.message).slice(0, 200)}`); continue; }
  writeFileSync(file, buf); record[name] = { text, seconds, influence, loop: !!loop, bytes: buf.length };
  console.log(`${(buf.length / 1024).toFixed(0)} KB`);
}
writeFileSync(join(OUT, 'prompts.json'), JSON.stringify(record, null, 1));
