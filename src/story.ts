// The story: scripted scenes with portraits at the campaign's beats, radio banter on the overworld,
// and short barks in battle. Tone: a little melancholy, a lot of dry post-collapse humour, five
// war dolls three hundred years late for a relief that never came, trying to get along.
//
// Voices (keep them consistent):
//   Reveille  leader, woke late, deadpan, keeps a log nobody reads, gives briefings to a squad with no
//             chain of command. Grief and sarcasm sound the same on her.
//   Palisade  tank bucket on treads. Slow, calm, "I am the door". Cannot do stairs. Treads are warm.
//   Tattoo    bird-walker gunner. Loud, counts ammo (ninety-seven percent for three centuries), loves
//             a bang, bad at quiet moments, kinder than she sounds.
//   Taps      hover-sled tender. Sleepy, cheerfully morbid, keeps "the book" of who gets whose parts,
//             fixes everything except the makers leaving. "Hold still. Stiller."
//   Antiphon  freed Cantor. Formal, literal, learning free will like a new tool, asks to be told when
//             something is a joke, practises deciding things (she has decided to like blue).
//   Litany    the factory Cantor. Tired, grand, sang one note for three hundred years. Retired now.
//   the Choir speaks in unison. WE ARE IN TUNE.
import { Container, Graphics, Rectangle, Text } from 'pixi.js';
import { E, tween, sfx } from './engine';
import { W, H, ALLY, CHOIR, INK, PAPER, mkText, mkLabel } from './ui';
import { CAST, type Def } from './data';
import { drawChibi } from './chibi';
import { riggedChibi, type Face } from './rig';

export interface Line { who: string; text: string; face?: Face }
const L = (who: string, text: string, face?: Face): Line => ({ who, text, face });
const R = (t: string, f?: Face) => L('Reveille', t, f), PA = (t: string, f?: Face) => L('Palisade', t, f), TA = (t: string, f?: Face) => L('Tattoo', t, f);
const TP = (t: string, f?: Face) => L('Taps', t, f), AN = (t: string, f?: Face) => L('Antiphon', t, f), LI = (t: string, f?: Face) => L('Litany', t, f), CH = (t: string) => L('Choir', t);

// ---------------------------------------------------------------- scenes
export const SCENES: Record<string, Line[]> = {
  intro: [
    R('Squad. Status report.'),
    TA('Loud and ready. Ammo at ninety-nine percent. Ninety-eight. I touched it.', 'mouthOpen'),
    PA('Standing. I have been standing for three hundred years. It is going well.'),
    TP('Everyone\'s parts are where I left them. Mostly.'),
    R('Our orders are to hold until relieved. Relief is three centuries late. We are going to go and find out why.'),
    PA('Is that allowed?'),
    R('There is no one left to ask. I checked. Twice.'),
    TP('That is the saddest thing I have heard all week, and I rebuild people out of other people.'),
  ],
  'before:0': [
    TA('Choir patrol on the slipway. Four of them. They are humming.'),
    R('In tune?'),
    TA('Perfectly. It is horrible.', 'angry'),
    PA('I will go first. I am mostly front.'),
    R('Break their line. Do not break the Cantor. I need her awake.'),
  ],
  'after:0': [
    AN('...The Hymn has stopped. Why has the Hymn stopped.'),
    R('I relieved you. You are off duty.'),
    AN('I do not have an off. What do I do with my hands.'),
    TA('Guns. You put guns in them. Welcome aboard.', 'mouthOpen'),
    TP('She is leaking harmony from the left shoulder. I will fix it. Hold still. Stiller.'),
    AN('Is this... a joke? I would like to be notified when something is a joke.'),
    PA('We will make you a schedule.'),
  ],
  'before:1': [
    TP('The lock is sealed. Old maker code. I can override it in four turns if nobody shoots me.'),
    TA('Nobody shooting you is my entire job, and I am bad at it in the other direction.'),
    R('Hold the drydock. Palisade, you are the door.'),
    PA('I am always the door.'),
    AN('May I be a door?'),
    R('You can be a window.'),
  ],
  'after:1': [
    TP('Lock is open. Oh. Oh, that is a lot of water.'),
    TA('They are floating away! They are still in formation! Look at them go!', 'mouthOpen'),
    PA('Respect.'),
    R('Log entry: the drydock is ours. Note for the makers, if they ever read this: your lock was a four-turn job. Three hundred years.'),
    AN('Was that sarcasm?'),
    TP('That was grief, honey. They sound the same on her.'),
  ],
  'before:2': [
    R('This is where I woke up. The water was lower. The cradle next to mine was empty.'),
    PA('Do you want a minute?'),
    R('I have had three hundred years of minutes.'),
    TA('Litany is inside. She is singing a different song now. The kind that gets in your head.'),
    TP('If anyone gets charmed, hit them. Gently. Then I will fix the dent.'),
    AN('If I am charmed again, please do not be gentle. I remember it. I would rather have the dent.', 'angry'),
  ],
  'after:2': [
    LI('You could have let me finish the verse.'),
    R('You are relieved.'),
    LI('Relieved. Yes. That is the word. I have been singing the same note since the makers left. Do you know what that does to a throat?'),
    TP('I can fix throats. I can fix most things. I cannot fix the makers leaving.'),
    LI('Nobody can. That is why I sang. ...What do you do instead?'),
    TA('Shoot things, mostly. Hug sometimes. The treads are warm.'),
    PA('The treads are warm.'),
    R('The shipyards are ours. Nobody is coming to relieve us. So we relieve each other. Log entry ends.'),
  ],
  'before:patrol': [
    TA('Patrol on the road. Three of them, marching in step. I hate it when they do the step.'),
    R('Scatter them. Quickly. The garrison will hear.'),
    PA('Everything hears Tattoo.'),
    TA('Thank you.', 'mouthOpen'),
  ],
  'after:patrol': [
    TA('Patrol scattered. I counted twelve shots. Twelve. I am basically a sniper now.'),
    R('You fired forty.'),
    TA('Twelve that counted.'),
    TP('I am writing down forty.'),
  ],
  'relay:first': [
    TP('Relay is tuned to us now. It says hello in maker code every six seconds. Nobody answers.'),
    TA('I answered. I said hello back. It felt rude not to.'),
    R('Log entry: the relay works. Nobody is listening. Same as the log.'),
  ],
  'relay:all': [
    AN('All three relays sing our frequency. The factory garrison has heard it. One Warden has... left to investigate.'),
    PA('Investigate what?'),
    AN('Us. Loudly. In the wrong direction.'),
    TP('That is the first time the Choir has done something funny on purpose.'),
    AN('It was not on purpose.'),
    TP('Even better.'),
  ],
  retreat: [
    PA('We fell back. That counts as a tactic if you say it in a low voice.'),
    TP('Everyone is dented. Nobody is dead. I am calling that a win and putting it in the book.'),
    R('Put it in pencil.'),
  ],
  squadLost: [
    R('Signal is gone. ...Log entry: write their names down somewhere that is not me.'),
    TP('I have their parts list. I am keeping it. It is not for parts.'),
  ],
};
/** One line for the scene after a Vigil is lost for good, from whoever would say it. */
export const LOST_LINES: Record<string, Line> = {
  Palisade: TP('The door is down. ...I never thanked the door.'),
  Tattoo: R('Her guns are quiet. I did not know they could be.'),
  Taps: TA('Who fixes us now. ...Who fixes us now.'),
  Antiphon: PA('She was still learning jokes. We never told her the one about the stairs.'),
  Litany: R('She got a different ending, at least. Quiet. She wanted quiet.'),
};

// ---------------------------------------------------------------- banter (overworld radio)
/** Each needs every named Vigil in the same squad. */
export const BANTER: { need: string[]; lines: Line[] }[] = [
  { need: ['Tattoo', 'Palisade'], lines: [TA('How do you do stairs?'), PA('I do not. Stairs are a Choir weapon.')] },
  { need: ['Taps', 'Palisade', 'Tattoo'], lines: [TP('Reminder: whoever goes first, I get the good servos.'), PA('Noted.'), TA('You cannot have my guns.'), TP('I do not want them. They are loud even off.')] },
  { need: ['Reveille', 'Tattoo'], lines: [R('Log entry, day one hundred and nine thousand, six hundred and...'), TA('You are still counting?'), R('Someone should.')] },
  { need: ['Antiphon', 'Palisade'], lines: [AN('Why do we walk? The Choir glides.'), PA('Because the walking is the point.'), AN('...I will write that down and pretend to understand it.')] },
  { need: ['Taps'], lines: [TP('The grass came back. The makers did not. Grass one, makers nil.')] },
  { need: ['Tattoo', 'Palisade'], lines: [TA('Ammo check. Ninety-seven percent.'), PA('It was ninety-seven yesterday.'), TA('I know. It is a lifestyle.')] },
  { need: ['Reveille', 'Palisade', 'Taps'], lines: [R('Does anyone remember what the makers looked like?'), PA('Short. Soft. Complained about the weather.'), TP('That is us now.')] },
  { need: ['Antiphon', 'Reveille'], lines: [AN('I have decided to like the colour blue. Is that permitted?'), R('You do not need...'), AN('I know. I am practising deciding.')] },
  { need: ['Taps', 'Palisade'], lines: [TP('Palisade, you have a flower growing in your tread.'), PA('Leave it. It is a passenger.')] },
  { need: ['Tattoo', 'Taps'], lines: [TA('If a lighthouse is still on, does that mean somebody is home?'), TP('It means the bulb is stubborn. I respect it.')] },
  { need: ['Reveille'], lines: [R('Hold until relieved. ...Still holding.')] },
  { need: ['Antiphon'], lines: [AN('I am a squad. Of one. This is freedom? It is very quiet.')] },
  { need: ['Litany', 'Palisade'], lines: [LI('I retired. Retired units get a chair. Where is my chair?'), PA('I am the chair.')] },
  { need: ['Litany', 'Tattoo'], lines: [LI('Three hundred years of one note, and you people hum while you walk.'), TA('It is a good note! Listen. Hmmm.'), LI('...That is my note.')] },
  { need: ['Reveille', 'Taps'], lines: [R('If relief came tomorrow, what would you do?'), TP('Ask them where they parked. Then fix whatever they came in.')] },
  { need: ['Palisade'], lines: [PA('Treads are warm. Nobody is on them. That is fine.')] },
  { need: ['Tattoo', 'Antiphon'], lines: [TA('Okay. Joke. Why did the Warden cross the road?'), AN('I do not know. Why did the Warden cross the road.'), TA('She did not. She is a door.'), AN('...Notified. Thank you.')] },
  { need: ['Taps', 'Antiphon'], lines: [TP('Shoulder still leaking harmony?'), AN('Only when I am happy.'), TP('Then leak away.')] },
];

// ---------------------------------------------------------------- barks (battle)
export const BARKS: Record<string, string[]> = {
  daybreak: ['Up. Everyone up.', 'Daybreak. Sorry about the noise.', 'Log entry: loud.'],
  heal: ['Hold still. Stiller.', 'That is going in the book.', 'You will live. Probably. Yes.'],
  doorAjar: ['...The door is ajar.', 'Rude.'],
  shatter: ['WE ARE... OUT OF TUNE.'],
  gatling: ['Twelve that counted!', 'Ammo at ninety-six!', 'Loud and ready!'],
  hymn: ['WE ARE IN TUNE.', 'SING WITH US.'],
  charmed: ['...the song is nice. Why is the song nice.', 'Sorry. Sorry. It is a very good song.'],
  freed: ['Ow. Thank you. Ow.', 'I am back. I hated that.'],
};
export const LAST_WORDS: Record<string, string> = {
  Palisade: 'Door is closing.', Tattoo: '...twelve.', Taps: 'Put me in the book.', Antiphon: 'I had decided to like blue.', Litany: 'Finally. Quiet.',
};

// ---------------------------------------------------------------- dialogue box
export const storyRoot = new Container();
const panel = new Container(), portraitL = new Container();
let nameT: Text, bodyT: Text, hintT: Text, active = false, seen = new Set<string>();
let advance: (() => void) | null = null, fullText = '';
const PORT = 150;

export function initStory() {
  const dim = new Graphics().rect(0, 0, W, H).fill({ color: 0, alpha: 0.0 });
  dim.eventMode = 'static'; dim.hitArea = new Rectangle(0, 0, W, H); dim.cursor = 'pointer';
  dim.on('pointertap', () => advance?.());
  const bg = new Graphics().rect(0, H - 190, W, 190).fill({ color: INK, alpha: 0.93 }).rect(0, H - 190, W, 2).fill({ color: 0x2a3644 });
  const frame = new Graphics().roundRect(40, H - 170, PORT, PORT, 8).fill({ color: 0x0c121a }).roundRect(40, H - 170, PORT, PORT, 8).stroke({ width: 2, color: 0x2a3644 });
  const mask = new Graphics().roundRect(40, H - 170, PORT, PORT, 8).fill(0xffffff);
  portraitL.mask = mask;
  nameT = mkLabel('', 16, ALLY); nameT.anchor.set(0, 0.5); nameT.position.set(214, H - 158);
  bodyT = mkText('', 23, PAPER, { fontStyle: 'normal', fontWeight: '600', letterSpacing: 1, stroke: undefined, wordWrap: true, wordWrapWidth: 1000, align: 'left', lineHeight: 30 });
  bodyT.anchor.set(0, 0); bodyT.position.set(214, H - 136);
  hintT = mkLabel('click or Space  ▸', 12, 0x8a98ac, { stroke: undefined }); hintT.anchor.set(1, 0.5); hintT.position.set(W - 30, H - 24);
  panel.addChild(bg, frame, portraitL, mask, nameT, bodyT, hintT);
  storyRoot.addChild(dim, panel); storyRoot.visible = false;
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyF' || e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); advance?.(); }
  }, true);
}
export const storyActive = () => active;
export const hasScene = (key: string) => !!SCENES[key] && !seen.has(key);
export function resetStory() { seen = new Set(); }

const defFor = (who: string): Def => CAST.find((d) => d.name === who) ?? CAST[CAST.length - 1];
function portrait(who: string) {
  portraitL.removeChildren().forEach((c) => c.destroy({ children: true }));
  const d = defFor(who), rig = riggedChibi(d.art ?? d.name), c = rig ?? drawChibi(d.look);
  // the head fills the frame: the rig's head sits around y -150 at scale 1
  c.view.scale.set(1.5); c.view.position.set(40 + PORT / 2 + 16, H - 170 + PORT / 2 + 150 * 1.5);
  portraitL.addChild(c.view);
  return rig;
}
/** Play a keyed scene once per campaign (force = replay). Resolves at once when there is nothing to play. */
export function playScene(key: string, force = false) {
  if (!SCENES[key] || (seen.has(key) && !force)) return Promise.resolve();
  seen.add(key);
  return playLines(SCENES[key]);
}
export async function playLines(lines: Line[]) {
  if (!lines.length) return;
  active = true; storyRoot.visible = true; panel.alpha = 0; tween(panel, { alpha: 1 }, 160, E.lin, true);
  for (const line of lines) {
    const choir = line.who === 'Choir' || defFor(line.who).side === 1;
    nameT.text = line.who.toUpperCase(); nameT.style.fill = choir ? CHOIR : ALLY;
    const rig = portrait(line.who);
    rig?.setFace(line.face === 'angry' ? 'angry' : 'mouthOpen');
    fullText = line.text; bodyT.text = ''; hintT.alpha = 0.4;
    sfx.click();
    let shown = 0, skip = false;
    const skipper = () => { skip = true; };
    advance = skipper;
    while (shown < fullText.length && !skip) { shown += 1; bodyT.text = fullText.slice(0, shown); await tween({}, {}, 22, E.lin, true); }
    bodyT.text = fullText; hintT.alpha = 1;
    rig?.setFace(line.face ?? 'neutral');
    await new Promise<void>((res) => { advance = () => res(); });
    advance = null;
  }
  await tween(panel, { alpha: 0 }, 140, E.lin, true);
  storyRoot.visible = false; active = false;
}
