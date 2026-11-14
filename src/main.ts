import 'pixi.js/unsafe-eval';
import { Application, Container, Graphics } from 'pixi.js';
import { clock, tick, initAudio, setMuted, muted } from './engine';
import { preloadArt } from './rig';
import { W, H, ALLY, INK, PAPER, LOST, mkText, mkLabel, mkButton } from './ui';
import { HERO, SCENARIOS, newGame, squadFor, relieve, SLOTS, type GameState, type Scenario } from './data';
import { battleRoot, initBattle, updateBattle, runBattle, restartBattle } from './battle';
import { worldRoot, initWorld, enterWorld, leaveWorld, updateWorld, togglePause, setModal, refreshHud } from './world';
import { squadRoot, initSquad, openSquad, closeSquad } from './squad';

// ---------------------------------------------------------------- flow
// title → overworld → battle → result → overworld; SIGNAL LOST when Reveille falls.
type Mode = 'title' | 'world' | 'squad' | 'battle' | 'over';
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

async function startMission(sc: Scenario) {
  leaveWorld(); setMode('battle');
  const r = await runBattle(sc, squadFor(game));
  // carry HP, apply permadeath
  for (const v of game.roster) if (r.hp[v.def.name] != null) v.hp = r.hp[v.def.name];
  game.roster = game.roster.filter((v) => !r.lost.includes(v.def.name));
  game.formation = game.formation.map((n) => (n && r.lost.includes(n) ? null : n));
  if (r.heroDown) { gameOver(); return; }
  if (!r.won) { toWorld({ retreat: true }); return; }
  game.liberated[sc.id] = true;
  for (const v of game.roster) v.hp = v.def.hp;
  let recruited: string | undefined;
  if (r.recruited) {
    const d = relieve(r.recruited);
    game.roster.push({ def: d, hp: d.hp }); recruited = d.name;
    const free = game.formation.indexOf(null); if (free >= 0 && free < SLOTS.length) game.formation[free] = d.name;
  }
  toWorld({ liberated: sc, recruited });
}
function gameOver() { setMode('over'); }
function newCampaign() { game = newGame(); setMode('title'); }
/** ?mission=2 or 3 starts next to that site with the earlier ones liberated and their aces recruited (playtest shortcut). */
function sortie() {
  initAudio();
  const n = Number(new URLSearchParams(location.search).get('mission'));
  if (n >= 2 && n <= SCENARIOS.length) {
    for (let i = 0; i < n - 1; i++) {
      game.liberated[i] = true;
      const ace = SCENARIOS[i].enemies.find((d) => d.leader);
      if (ace) { const d = relieve(ace); game.roster.push({ def: d, hp: d.hp }); }
    }
    toWorld({ near: n - 1 }); return;
  }
  toWorld();
}

function openSquadScreen() { if (mode !== 'world') return; setMode('squad'); setModal(true); openSquad(game); }
function closeSquadScreen() { if (mode !== 'squad' || !game.formation.includes(HERO)) return; closeSquad(); setModal(false); refreshHud(); setMode('world'); }

// ---------------------------------------------------------------- boot
async function boot() {
  const host = document.getElementById('game')!;
  await app.init({ resizeTo: host, background: INK, antialias: true, resolution: Math.min(2, window.devicePixelRatio || 1), autoDensity: true, preference: 'webgl' });
  host.appendChild(app.canvas);
  // a layer that fails to decode (for instance while the art pipeline is still writing it) must not stop the game
  try { await preloadArt(); } catch (err) { console.warn('art preload incomplete', err); }
  initBattle();
  initWorld({ onBattle: startMission, onSquad: openSquadScreen });
  initSquad(closeSquadScreen);
  const clip = new Graphics().rect(0, 0, W, H).fill(0xffffff);
  root.addChild(battleRoot, worldRoot, squadRoot, ui, clip); root.mask = clip; app.stage.addChild(root);

  const spd = mkButton('SPEED 1×', W - 190, 30, 110, 34, () => { clock.speed = clock.speed === 1 ? 2 : clock.speed === 2 ? 0.5 : 1; spd.set(`SPEED ${clock.speed}×`); });
  const snd = mkButton('SOUND ON', W - 70, 30, 110, 34, () => { setMuted(!muted); snd.set(muted ? 'SOUND OFF' : 'SOUND ON'); });
  restartBtn = mkButton('RESTART', W - 310, 30, 110, 34, () => { if (mode === 'battle') restartBattle(); });
  ui.addChild(spd.c, snd.c, restartBtn.c, titleL, overL);

  titleL.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.62 }));
  const t1 = mkText('HOLD UNTIL RELIEVED', 92, 0xffffff, { letterSpacing: 10 }); t1.position.set(W / 2, 250);
  const t2 = mkLabel('Region 1: the drowned shipyards  ·  three missions  ·  Reveille must survive', 22, ALLY, { letterSpacing: 3 }); t2.position.set(W / 2, 330);
  const t3 = mkLabel('click to move  ·  Space pauses  ·  F opens the squad  ·  touch a Choir garrison to fight', 16, PAPER, { stroke: undefined }); t3.position.set(W / 2, 372);
  titleL.addChild(t1, t2, t3, mkButton('SORTIE', W / 2, 460, 260, 68, sortie, true).c);

  overL.addChild(new Graphics().rect(0, 0, W, H).fill({ color: INK, alpha: 0.86 }));
  const o1 = mkText('SIGNAL LOST', 110, LOST, { letterSpacing: 12 }); o1.position.set(W / 2, 250);
  const o2 = mkLabel('Reveille\'s signal has gone dark. Nobody is coming to relieve her.', 24, PAPER); o2.position.set(W / 2, 350);
  overL.addChild(o1, o2, mkButton('RESTART', W / 2, 480, 280, 64, newCampaign, true).c);
  setMode('title');

  window.addEventListener('keydown', (e) => {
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
