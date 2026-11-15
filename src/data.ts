// Unit definitions, the three scenarios of region 1, the roaming patrols and the campaign state that
// persists between fights. Numbers here are the tuning knobs: a mission should last one to three
// minutes at speed 1.
import type { Look } from './chibi';

export type Cls = 'Vanguard' | 'Bulwark' | 'Gunner' | 'Tender' | 'Blade' | 'Lance' | 'Cantor';
export interface Def {
  name: string; cls: Cls; title: string; side: 0 | 1; row: 0 | 1; lane: 0 | 1;
  hp: number; atk: number; def: number; spd: number; look: Look;
  flying?: boolean; leader?: boolean; guard?: number;
  /** Art folder under art/ when it differs from the name (lets a boss reuse another girl's layers). */
  art?: string;
  /** A Cantor whose Hymn charms a squadmate instead of only striking. */
  charmer?: boolean;
}

/** The squad leader. Her death ends the campaign. */
export const HERO = 'Reveille';

const choirLook = (weapon: Look['weapon'], extra: Partial<Look> = {}): Look =>
  ({ hair: 0xf2f0ea, hairTip: 0xd8cfae, armor: 0xe6e2d6, trim: 0xb89a4e, accent: 0xffe9a8, weapon, choir: true, ...extra });

// ---------------------------------------------------------------- Vigils (the starting roster)
export const VIGILS: Def[] = [
  { name: 'Reveille', title: 'Vanguard', cls: 'Vanguard', side: 0, row: 0, lane: 0, hp: 130, atk: 40, def: 14, spd: 30,
    look: { hair: 0xdcc0dc, hairTip: 0xb0305a, armor: 0x2b2f38, trim: 0x565d6b, accent: 0xff3b6b, weapon: 'sword', wings: true } },
  { name: 'Palisade', title: 'Bulwark', cls: 'Bulwark', side: 0, row: 0, lane: 1, hp: 170, atk: 24, def: 24, spd: 12, guard: 4,
    look: { hair: 0x6f8fd6, hairTip: 0x3c57a0, armor: 0x2e3440, trim: 0x687385, accent: 0x6fe3ff, weapon: 'shield' } },
  { name: 'Tattoo', title: 'Gunner', cls: 'Gunner', side: 0, row: 1, lane: 0, hp: 90, atk: 38, def: 8, spd: 22,
    look: { hair: 0xf0a23c, hairTip: 0xc45a1e, armor: 0x33302c, trim: 0x6a6258, accent: 0xffc44d, weapon: 'gatling' } },
  { name: 'Taps', title: 'Tender', cls: 'Tender', side: 0, row: 1, lane: 1, hp: 85, atk: 18, def: 8, spd: 18,
    look: { hair: 0x9fe0c0, hairTip: 0x4aa888, armor: 0x2a3432, trim: 0x5d7570, accent: 0x7dffb8, weapon: 'drone' } },
];

// ---------------------------------------------------------------- the Choir
type Slot = [0 | 1, 0 | 1];
const chorister = ([row, lane]: Slot): Def => ({ name: 'Chorister', title: 'Choir Blade', cls: 'Blade', side: 1, row, lane, hp: 125, atk: 32, def: 10, spd: 26, look: choirLook('sword') });
const warden = ([row, lane]: Slot, hp = 185, guard = 4): Def => ({ name: 'Warden', title: 'Choir Aegis', cls: 'Bulwark', side: 1, row, lane, hp, atk: 20, def: 22, spd: 10, guard, look: choirLook('shield') });
const descant = ([row, lane]: Slot): Def => ({ name: 'Descant', title: 'Choir Lance', cls: 'Lance', side: 1, row, lane, hp: 110, atk: 34, def: 8, spd: 28, flying: true, look: choirLook('lance') });
const antiphon = ([row, lane]: Slot): Def => ({ name: 'Antiphon', title: 'Cantor', cls: 'Cantor', side: 1, row, lane, hp: 160, atk: 30, def: 10, spd: 16, leader: true, look: choirLook('staff') });
/** The Cantor who holds the flooded factory. Not the conductor. Reuses Antiphon's art folder until she has her own. */
const litany = ([row, lane]: Slot): Def => ({ name: 'Litany', title: 'Choir Cantor', cls: 'Cantor', side: 1, row, lane, hp: 340, atk: 32, def: 16, spd: 24, guard: 8, leader: true, charmer: true, art: 'antiphon',
  look: choirLook('staff', { armor: 0xd8d2c2, trim: 0xc9a24a, accent: 0xffcf6a, hairTip: 0xc9b98a }) });

/** Everyone who speaks, for portraits: the Vigils, the two aces, and a generic Choir voice last. */
export const CAST: Def[] = [...VIGILS, antiphon([0, 0]), litany([0, 0]), { ...chorister([0, 0]), name: 'Choir' }];

/** A relieved ace as a playable Vigil: same stats and art, our side, no longer a leader or a charmer. */
export const relieve = (d: Def): Def => ({ ...d, side: 0, row: 0, lane: 0, leader: false, charmer: false, title: `${d.title} · watch ended` });

// ---------------------------------------------------------------- scenarios
export type Backdrop = 'slipway' | 'drydock' | 'factory' | 'quay';
export interface Wave { atLock?: number; atRound?: number; enemies: Def[]; big: string; sub: string }
export interface Scenario {
  id: number; name: string; site: string;
  /** Painted backdrop (art/bg/<name>.jpg). */
  bg: Backdrop;
  /** Bottom line during the opening pan, and the ENGAGE sub-caption. */
  loc: string; engage: string;
  /** Overworld objective text while this site is the next one. */
  objective: string;
  enemies: Def[]; waves?: Wave[];
  /** Mission 2: the sealed lock opens after this many repairer actions. */
  lock?: { need: number };
  maxRounds: number;
  winText: string;
  /** A roaming patrol's fight: no site changes hands, the patrol is just gone. Index into GameState.patrols. */
  patrol?: number;
}
export const SCENARIOS: Scenario[] = [
  { id: 0, name: 'Hold the Slipway', site: 'Slipway', bg: 'slipway',
    loc: 'DROWNED SHIPYARDS  ·  a Choir patrol holds the slipway', engage: 'Reveille squad  vs  Choir patrol',
    objective: 'Hold the Slipway. A Choir patrol led by the Cantor Antiphon holds the slipway. Move a squad onto it and engage.',
    enemies: [chorister([0, 0]), warden([0, 1]), descant([1, 0]), antiphon([1, 1])],
    maxRounds: 20, winText: 'The patrol is destroyed.' },
  { id: 1, name: 'Drydock Ambush', site: 'Drydock', bg: 'drydock',
    loc: 'DROWNED SHIPYARDS  ·  the drydock lock is sealed behind you', engage: 'Hold the drydock while the lock is overridden',
    objective: 'Drydock Ambush. The lock at the drydock is sealed. Taps must override it (four turns at the lock) while the squad holds off the ambush. A second wave will come.',
    enemies: [chorister([0, 0]), warden([0, 1])],
    waves: [{ atLock: 2, enemies: [descant([1, 0]), descant([1, 1])], big: 'SECOND WAVE', sub: 'Descant pair inbound.' }],
    lock: { need: 4 }, maxRounds: 24, winText: 'The lock opens and the flood sweeps the ambush away.' },
  { id: 2, name: 'The Flooded Factory', site: 'Flooded Factory', bg: 'factory',
    loc: 'DROWNED SHIPYARDS  ·  the factory where Reveille woke', engage: 'Litany, Cantor of the Choir, holds the floor',
    objective: 'The Flooded Factory. The Cantor Litany holds the factory where Reveille woke. Her Hymn turns squadmates; a hit from an ally snaps them out. Break her guard and finish her.',
    enemies: [warden([0, 0], 170, 4), warden([0, 1], 170, 4), litany([1, 1])],
    maxRounds: 24, winText: 'The factory falls silent.' },
];
/** Choir patrols that walk the roads between the sites. Clearing one is worth a fight in itself: it
 *  stops hunting your squads, and the second squad can do it while Reveille takes a site. */
export const PATROLS: Scenario[] = [
  { id: 10, patrol: 0, name: 'Road Patrol', site: 'the quay road', bg: 'quay',
    loc: 'DROWNED SHIPYARDS  ·  a Choir patrol on the quay road', engage: 'Clear the patrol',
    objective: '', enemies: [chorister([0, 0]), descant([1, 0])], maxRounds: 16, winText: 'The patrol is scattered.' },
  { id: 11, patrol: 1, name: 'Warehouse Patrol', site: 'the warehouse row', bg: 'quay',
    loc: 'DROWNED SHIPYARDS  ·  a Choir patrol among the warehouses', engage: 'Clear the patrol',
    objective: '', enemies: [chorister([0, 0]), warden([0, 1], 150, 3), descant([1, 0])], maxRounds: 18, winText: 'The patrol is scattered.' },
];
/** Signal relays: hold a squad on one to retune it. Each repairs squads that pass, and with all three
 *  retuned the factory's second Warden is called away before the last fight. */
export const RELAY_NAMES = ['Rail Relay', 'West Light', 'East Light'];
export const REGION_DONE = 'Region 1 secured. The drowned shipyards are free. The overgrown farm terraces lie beyond (next build).';

// ---------------------------------------------------------------- campaign state
export interface Vigil { def: Def; hp: number }
export interface SquadMember { def: Def; hp: number }
/** Formation slots in order: front lane 0, front lane 1, back lane 0, back lane 1. */
export const SLOTS: Slot[] = [[0, 0], [0, 1], [1, 0], [1, 1]];
/** A squad on the map: up to four Vigils by name per slot, and where it stands. */
export interface Squad { name: string; formation: (string | null)[]; pos: { x: number; y: number } }
export const MAX_SQUADS = 3;
export interface GameState {
  roster: Vigil[];
  /** squads[0] is Reveille's; she must stay in it. Empty squads are not on the map. */
  squads: Squad[];
  liberated: boolean[];
  relays: boolean[];
  patrols: boolean[];
}
export const newGame = (): GameState => ({
  roster: VIGILS.map((d) => ({ def: d, hp: d.hp })),
  squads: [
    { name: 'Reveille Squad', formation: VIGILS.map((d) => d.name), pos: { x: 0, y: 0 } },
    { name: 'Second Squad', formation: [null, null, null, null], pos: { x: 0, y: 0 } },
    { name: 'Third Squad', formation: [null, null, null, null], pos: { x: 0, y: 0 } },
  ],
  liberated: SCENARIOS.map(() => false),
  relays: RELAY_NAMES.map(() => false),
  patrols: PATROLS.map(() => false),
});
export const squadSize = (s: Squad) => s.formation.filter(Boolean).length;
/** Which squad a Vigil is in, or -1 for the reserve. */
export const squadOf = (g: GameState, name: string) => g.squads.findIndex((s) => s.formation.includes(name));
/** The deployed members of squad k, each Def rewritten with its slot's row and lane. */
export function squadFor(g: GameState, k: number): SquadMember[] {
  const out: SquadMember[] = [];
  g.squads[k].formation.forEach((name, i) => {
    const v = name && g.roster.find((r) => r.def.name === name);
    if (v) out.push({ def: { ...v.def, row: SLOTS[i][0], lane: SLOTS[i][1] }, hp: v.hp });
  });
  return out;
}
export const nextScenario = (g: GameState) => SCENARIOS.find((s) => !g.liberated[s.id]);
