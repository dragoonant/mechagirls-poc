import 'pixi.js/unsafe-eval';
import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { clock, tick, initAudio, resumeAudio, loadSamples, setMuted, muted, sfx } from './engine';
import { preloadArt } from './rig';
import { preloadScenery, sceneryTexture } from './scenery';
import { W, H, ALLY, INK, PAPER, LOST, mkText, mkLabel, mkButton } from './ui';
import { HERO, SCENARIOS, RELAY_NAMES, newGame, squadFor, relieve, SLOTS, type GameState, type Scenario } from './data';
import { battleRoot, initBattle, updateBattle, runBattle, restartBattle } from './battle';
import { worldRoot, initWorld, enterWorld, leaveWorld, updateWorld, togglePause, setModal, refreshHud, announce } from './world';
import { squadRoot, initSquad, openSquad, closeSquad } from './squad';
import { storyRoot, initStory, playScene, playLines, hasScene, resetStory, storyActive, LOST_LINES } from './story';
import { prologueRoot, initPrologue, preloadPrologue, playPrologue, prologueActive } from './prologue';

// ---------------------------------------------------------------- flow
// title → overworld → battle → result → overworld; SIGNAL LOST when Reveille falls.
type Mode = 'title' | 'prologue' | 'world' | 'squad' | 'battle' | 'over';
let mode: Mode = 'title';
let game: GameState = newGame();
const app = new Application();
const root = new Container(), ui = new Container(), titleL = new Container(), overL = new Container();
let restartBtn: ReturnType<typeof mkButton>;

function setMode(m: Mode) {
  mode = m;
  titleL.visible = m === 'title'; overL.visible = m === 'over';
  restartBtn.c.visible = m === 'battle';
}
function toWorld(ev: Parameters<typeof enterWorld>[1] = {}) { setMode('world'); enterWorld(game, ev); }
/** A keyed story scene (once per campaign) with the overworld held still underneath. */
async function story(key: string, force = false) {
  if (!force && !hasScene(key)) return;
  const inWorld = mode === 'world'; if (inWorld) setModal(true);
  await playScene(key, force);
  if (inWorld && mode === 'world') setModal(false);
}
async function storyLines(lines: Parameters<typeof playLines>[0]) {
  if (!lines.length) return;
  const inWorld = mode === 'world'; if (inWorld) setModal(true);
  await playLines(lines);
  if (inWorld && mode === 'world') setModal(false);
}

async function startMission(sc0: Scenario, k: number) {
  await story(sc0.patrol != null ? 'before:patrol' : `before:${sc0.id}`);
  leaveWorld(); setMode('battle'); sfx.mission();
  let sc = sc0;
  // all three relays retuned: the factory is one Warden short
  if (sc.id === 2 && game.relays.every(Boolean)) sc = { ...sc, enemies: sc.enemies.filter((_, i) => i !== 1), loc: `${sc.loc}  ·  the relays called a Warden away` };
  const r = await runBattle(sc, squadFor(game, k));
  // carry HP, apply permadeath across every squad
  for (const v of game.roster) if (r.hp[v.def.name] != null) v.hp = r.hp[v.def.name];
  game.roster = game.roster.filter((v) => !r.lost.includes(v.def.name));
  for (const s of game.squads) s.formation = s.formation.map((n) => (n && r.lost.includes(n) ? null : n));
  if (r.heroDown) { gameOver(); return; }
  const lostLines = r.lost.map((n) => LOST_LINES[n]).filter(Boolean);
  if (!r.won) {
    const wiped = squadFor(game, k).length === 0;
    toWorld({ retreat: k, quiet: true }); await storyLines(lostLines); await story(wiped ? 'squadLost' : 'retreat'); announce({ retreat: k }); return;
  }
  if (sc.patrol != null) { game.patrols[sc.patrol] = true; toWorld({ cleared: sc, quiet: true }); await storyLines(lostLines); await story('after:patrol'); announce({ cleared: sc }); return; }
  game.liberated[sc.id] = true;
  for (const v of game.roster) v.hp = v.def.hp;
  let recruited: string | undefined;
  if (r.recruited) {
    const d = relieve(r.recruited);
    game.roster.push({ def: d, hp: d.hp }); recruited = d.name;
    // first empty slot in any squad, Reveille's first
    for (const s of game.squads) { const free = s.formation.indexOf(null); if (free >= 0 && free < SLOTS.length) { s.formation[free] = d.name; break; } }
  }
  toWorld({ liberated: sc, recruited, quiet: true });
  await storyLines(lostLines); await story(`after:${sc.id}`);
  announce({ liberated: sc, recruited });
}
function gameOver() { setMode('over'); leaveWorld(); sfx.lost(); }
function newCampaign() { game = newGame(); resetStory(); setMode('title'); }
/** ?mission=2 or 3 starts next to that site with the earlier ones liberated and their aces recruited (playtest shortcut);
 *  ?prologue=0 skips the opening cinematic. */
async function sortie() {
  resumeAudio(); sfx.click();
  const n = Number(new URLSearchParams(location.search).get('mission'));
  if (n >= 2 && n <= SCENARIOS.length) {
    for (let i = 0; i < n - 1; i++) {
      game.liberated[i] = true;
      const ace = SCENARIOS[i].enemies.find((d) => d.leader);
      if (ace) { const d = relieve(ace); game.roster.push({ def: d, hp: d.hp }); game.squads[1].formation[i] = d.name; }
    }
    toWorld({ near: n - 1 }); return;
  }
  if (new URLSearchParams(location.search).get('prologue') !== '0') { setMode('prologue'); await playPrologue(); }
  toWorld(); void story('intro');
}

function openSquadScreen() { if (mode !== 'world' || storyActive()) return; setMode('squad'); setModal(true); openSquad(game); }
function closeSquadScreen() { if (mode !== 'squad' || !game.squads[0].formation.includes(HERO)) return; closeSquad(); setModal(false); refreshHud(); setMode('world'); }

// ---------------------------------------------------------------- boot
async function boot() {
  const host = document.getElementById('game')!;
  await app.init({ resizeTo: host, background: INK, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true, preference: 'webgl' });
  host.appendChild(app.canvas);
  initAudio();
  // a layer that fails to decode (for instance while the art pipeline is still writing it) must not stop the game
  try { await Promise.all([preloadArt(), preloadScenery(), preloadPrologue()]); } catch (err) { console.warn('art preload incomplete', err); }
  loadSamples().catch((err) => console.warn('sfx incomplete', err));
  initBattle(); initStory(); initPrologue();
  initWorld({ onBattle: startMission, onSquad: openSquadScreen, onStory: (k) => { void story(k); } });
  initSquad(closeSquadScreen);
  const clip = new Graphics().rect(0, 0, W, H).fill(0xffffff);
  root.addChild(battleRoot, worldRoot, squadRoot, prologueRoot, ui, storyRoot, clip); root.mask = clip; app.stage.addChild(root);

  const spd = mkButton('SPEED 1×', W - 190, 30, 110, 34, () => { clock.speed = clock.speed === 1 ? 2 : clock.speed === 2 ? 0.5 : 1; spd.set(`SPEED ${clock.speed}×`); sfx.click(); });
  const snd = mkButton('SOUND ON', W - 70, 30, 110, 34, () => { setMuted(!muted); snd.set(muted ? 'SOUND OFF' : 'SOUND ON'); });
  restartBtn = mkButton('RESTART', W - 310, 30, 110, 34, () => { if (mode === 'battle') restartBattle(); });
  ui.addChild(spd.c, snd.c, restartBtn.c, titleL, overL);

  // title: the region painting, dimmed, under the name
  const tex = sceneryTexture('world');
  if (tex) { const s = new Sprite(tex); const k = Math.max(W / tex.width, H / tex.height); s.scale.set(k); s.position.set((W - tex.width * k) / 2, (H - tex.height * k) / 2); titleL.addChild(s); }
  titleL.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.62 }));
  const t1 = mkText('LAST POST', 92, 0xffffff, { letterSpacing: 10 }); t1.position.set(W / 2, 250);
  const t2 = mkLabel('Region 1: the drowned shipyards  ·  three missions  ·  Reveille must survive', 22, ALLY, { letterSpacing: 3 }); t2.position.set(W / 2, 330);
  const t3 = mkLabel(`click a squad, then the map  ·  Space pauses  ·  F forms up to three squads  ·  ${RELAY_NAMES.length} relays and two patrols on the side`, 16, PAPER, { stroke: undefined }); t3.position.set(W / 2, 372);
  titleL.addChild(t1, t2, t3, mkButton('SORTIE', W / 2, 460, 260, 68, () => { void sortie(); }, true).c);

  overL.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.86 }));
  const o1 = mkText('SIGNAL LOST', 110, LOST, { letterSpacing: 12 }); o1.position.set(W / 2, 250);
  const o2 = mkLabel('Reveille\'s signal has gone dark. Nobody is left to sound the Last Post.', 24, PAPER); o2.position.set(W / 2, 350);
  overL.addChild(o1, o2, mkButton('RESTART', W / 2, 480, 280, 64, newCampaign, true).c);
  setMode('title');

  window.addEventListener('keydown', (e) => {
    if (storyActive() || prologueActive()) return;
    if (e.code === 'Space') { if (mode === 'world') { togglePause(); e.preventDefault(); } }
    else if (e.code === 'KeyF') { if (mode === 'world') openSquadScreen(); else if (mode === 'squad') closeSquadScreen(); }
    else if (e.code === 'Escape') { if (mode === 'squad') closeSquadScreen(); }
  });

  // console handle for playtesting (hur.clock.speed = 4, hur.game.roster, ...)
  (window as any).hur = { clock, ticker: app.ticker, get game() { return game; } };
  app.ticker.add((tk) => {
    const real = Math.min(50, tk.deltaMS), dt = tick(real);
    if (mode === 'battle') updateBattle(dt, real);
    else updateWorld(real);
    const s = Math.min(app.screen.width / W, app.screen.height / H);
    root.scale.set(s); root.position.set((app.screen.width - W * s) / 2, (app.screen.height - H * s) / 2);
  });
}
boot();
