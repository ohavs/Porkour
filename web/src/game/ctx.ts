import type * as THREE from 'three';
import type { Fx } from '../render/fx';
import type { Audio } from '../core/audio';
import type { Terrain } from '../world/terrain';
import { CoverMap } from '../world/cover';
import type RAPIER from '@dimforge/rapier3d-compat';

/** Anything a pig can pick up / drag / throw. */
export interface Holdable {
  kind: 'pig' | 'prop' | 'critter';
  body: RAPIER.RigidBody;
  mass: number;
  radius: number;
  heldBy: any;
  label?: string;
  onGrabbed?(by: any): void;
  onReleased?(by: any, thrown: boolean): void;
  /** Hit hard by something (ram, blast, fast object). */
  knock?(impulse: THREE.Vector3, ragdoll: boolean): void;
}

/** Something that can carry a pig (another pig, the farmer, a wolf). */
export interface Carrier {
  kind: string;
  release(thrown: boolean): void;
  escapeNeed?(p: any): number;
  fartedOn?(p: any): void;
}

export interface Noise { x: number; y: number; z: number; radius: number; t: number;
  /** Bob's own clatter (furniture he bumped walking past): he doesn't go and look. */
  byBob?: boolean }
/** Fart / stink cloud (Bob coughs, animals run) or a cherry bomb's bang (`kind` 'bang': animals run, no cough). */
export interface Cloud { x: number; y: number; z: number; r: number; until: number; kind?: 'bang' | 'stink';
  /** A fart (s25): who let it go and when — a fresh one next to a flame goes up in a fireball (`world/fireball.ts`). */
  by?: any; born?: number; lit?: boolean }
/** Something burning (s25): where it is now (null = not burning), how far it reaches (m). Fart + flame = fireball. */
export interface Flame { at(out: THREE.Vector3): THREE.Vector3 | null; r: number; /** A BBQ grill: the fireball missions' arrow points at the nearest one. */ grill?: boolean }
/** Things the HUD / round logic react to. */
export interface GameEvent { type: string; why?: string; who?: any; text?: string }

/** Test / admin switches (admin panel, `?admin=1`). */
export const ADMIN = {
  open: false,
  bob: true,            // Bob active
  bobSees: true,        // false = Bob ignores the local pig
  mines: true,          // land mines each round (world/mines.ts)
  god: false,           // nothing can catch the local pig
  easyEscape: false,    // 1 mash frees you
  noCooldowns: false,
  freezeTime: false,
  bbqTime: 90,          // seconds until a caged pig is grilled
  daySpeed: 1,          // × clock speed
  gameSpeed: 1,         // × simulation speed
  netLag: 0,            // online test: extra delay (ms) on everything this browser sends
  netLoss: 0,           // online test: share (0..1) of the delta snapshots this browser drops on arrival (packet loss)
  predict: true,        // online player: move my own pig on my machine at once (client-side prediction)
  predictHold: true,    // online player: what I hold follows my aim at once (the host's physics catches up)
  roundMins: 10,        // round length (minutes)
  showSight: false,     // HUD line: does Bob see me right now
  mod: 'random',        // next round's modifier: random or a fixed one (admin)
  fly: false,           // admin power: my pig flies (Space up, C down, Shift fast), through walls
  fp: false,            // admin test: first-person camera (my pig hidden, only its arms / hooves on screen)
  chill: false,         // "chill Bob" (chain modes, farms 6 / 7): sees / hears less, slower, suspicion builds slower
};

/**
 * Admin "ghost" (user: Bob, the dog, the animals ignore the admin): nobody notices or catches this pig — Bob, the guard
 * dog, alarm birds, the bull, bees, wolves, traps. The admin's own pig (ADMIN.god) or any pig given the power (`pw.ghost`).
 */
export const ignored = (p: any) => !!p?.pw?.ghost || !!p?.gulag || !!G.heist?.aboard(p) || (p === G.localPig && (ADMIN.god || !ADMIN.bobSees));

/** Shared game context (set up once in Game). */
export const G = {
  time: 0,
  /** Clock: hour of day 0..24 and day number. 1 game hour = G.secsPerHour real seconds (SECS_PER_HOUR by default). */
  hour: 7, day: 1,
  /** 0 = full day, 1 = full night (smooth over dusk / dawn). */
  night: 0,
  fx: null as unknown as Fx,
  audio: null as unknown as Audio,
  terrain: null as unknown as Terrain,
  /** Bushes / crops / hay pigs can hide in (Bob can't see through). */
  cover: new CoverMap(),
  holdables: [] as Holdable[],
  /** Every loose prop (also the hidden ones: banked loot, pooled gadgets). */
  props: [] as any[],
  noises: [] as Noise[],
  clouds: [] as Cloud[],
  /** Flames a fart can catch (the BBQ grill, lit fireplaces, ovens baking, jack-o'-lanterns, cigarettes…). */
  flames: [] as Flame[],
  /** (s54) Soft spots: a fragile thing landing here doesn't burst (the mortar's barrel, the catapult's basket). */
  cushions: [] as ((x: number, y: number, z: number) => boolean)[],
  localPig: null as any,
  pigs: [] as any[],
  farmer: null as any,
  /** Bob's walk grid (farmer/nav.ts): the guard dog paths round buildings on it too. */
  nav: null as null | { los(ax: number, az: number, bx: number, bz: number): boolean; path(a: THREE.Vector3, b: THREE.Vector3, maxIter?: number): THREE.Vector3[] | null },
  /** In the lobby (menus around a little stage): idle pigs turn to face the mouse aim. */
  lobby: false,
  wolves: [] as any[],
  cage: null as any,
  /** Bob's bear traps (world/traps.ts). */
  traps: null as any,
  /** Farm 5's rideable sleds (world/sleds.ts), or null. */
  sleds: null as import('../world/sleds').Sleds | null,
  /** Pen gates (world/gates.ts). */
  gates: null as any,
  /** Bob's outhouses (world/outhouse.ts). */
  loos: [] as any[],
  /** Bob's phone + the payphone (world/phone.ts), when the farm has them. */
  phones: null as any,
  /** The render camera (things that face it). */
  cam: null as null | THREE.Camera,
  /** Chain modes (farms 6 / 7): stations, items, visions, the beam (world/chain.ts). */
  chain: null as null | import('../world/chain').Chain,
  /** Admin jail: the barred cell in the sky (world/jail.ts). */
  jail: null as null | import('../world/jail').Jail,
  /** Bob's hammock (world/hammock.ts: his siesta), when the farm has one. */
  hammock: null as any,
  /** Bob's walk-in farmhouse (world/farmhouse.ts), when the farm has one. */
  house: null as any,
  /** Colliders the camera passes through (the farmhouse roof while my pig is inside). */
  camSkip: new Set<number>(),
  /** The boundary hedge's inner edge (no collider): the third-person camera stays inside it, under its top. */
  camRect: null as null | { x0: number; x1: number; z0: number; z1: number; h: number },
  /** Bob's coffee break (world/porch.ts: side table, mug, hot sauce), when the farm has one. */
  porch: null as any,
  /** Bob's lunch in his farmhouse kitchen (world/lunch.ts), when the farm has the house. */
  lunch: null as any,
  /** Bob's jeep + the ring course (world/heist.ts), or null. */
  heist: null as import('../world/heist').Heist | null,
  /** Bob's shower (world/shower.ts), when the farm has the house. */
  shower: null as any,
  /** Land mines (world/mines.ts) and the pigs' gulag (world/gulag.ts: dead pigs work their way out). */
  mines: null as any, gulag: null as any,
  /** Cannabis mode's smoking lounge (world/lounge.ts: the couch). */
  lounge: null as any,
  /** Spots where RMB does something instead of a grab (the phone jack, the payphone): `icon` = the HUD prompt's icon. */
  /** The thing in a pig's hooves has its own F action (a radio: on / off) → its icon, else ''. */
  heldUse: null as ((p: any) => string) | null,
  uses: [] as { near(p: any): boolean; icon(p: any): string; at?(p: any, out: THREE.Vector3): THREE.Vector3; fx?(p: any): void }[],
  /** An open (not yet done) mission of this round? (round.ts) — once-a-round routines come back while one needs them. */
  missionOpen: (_id: string) => false,
  /** Static farm things a punch / headbutt / whack can hit (orchard trees, beehives): true = something was hit. */
  hittables: [] as { hit(x: number, y: number, z: number, reach: number, dir: THREE.Vector3, k: number, by: unknown): boolean }[],
  /** Farm things Bob fixes when he notices them (farm 4's jack-o'-lanterns): `spot(bob)` → a BobJob or null. */
  jobs: [] as { spot(bob: any): unknown }[],
  /** Farm 4: is this spot lit at night (a jack-o'-lantern's glow)? Bob sees a pig there like by day. */
  litAt: null as null | ((x: number, z: number) => boolean),
  /** Farm 5 (winter): the ground is snow (a wallow = a snow-white coat, footprints, snowballs). */
  snowy: false,
  /** Farm 5: is this spot ice (pigs and Bob slide, Bob slips when he hurries)? */
  iceAt: null as null | ((x: number, z: number) => boolean),
  /** Things that lead Bob somewhere (farm 5's footprints in the snow): `spot(bob)` → where to look, or null. */
  clues: [] as { spot(bob: any): THREE.Vector3 | null }[],
  /** Real seconds per game hour (farm 4's night runs slower so a round stays between dusk and dawn). */
  secsPerHour: 25,
  /** Named spots of the current farm (world/farmKit.ts Places). */
  places: null as null | import('../world/farmKit').Places,
  events: [] as GameEvent[],
  /** (s58) A test round (the missions card): ONE pig is enough for everything that needs two — heavy things are carried by
   * one, the jeep starts with just its driver, "everyone…" goals count for anyone. Set by the round on the host, synced. */
  onePig: false,
  /** Times a pig got grilled this round. */
  grills: 0,
  /** This round's modifier (game/modifiers.ts): set by the round on the host, from snapshots on players. */
  mod: 'none' as 'none' | 'rain' | 'fog' | 'grumpy' | 'market',
  /** Online role of this browser: solo, host (runs the world) or client (shows the host's world). */
  net: 'solo' as 'solo' | 'host' | 'client',
  /** Host: sounds / particles / shakes of the current fixed step, recorded for the players. */
  rec: null as null | { sounds: unknown[]; fx: unknown[]; ev: unknown[]; shakes: unknown[] },
  /** Client: drop local side effects while a snapshot is applied. */
  mute: false,
  /**
   * The pig whose own key press makes the sound / particles / shake being played (`Pig.mine`). Host: they're tagged with
   * it, so that pig's player (who already played them on their machine, predicted) skips the replay. Player: my
   * predicted pig's own ones play even while muted.
   */
  by: null as unknown,
  /** `by` for a hit's effects (`Pig.mineHit`): the player skips the replay only if their side saw the hit too. */
  bySoft: false,
  /** Screen shake for the player of this pig (sent over the network when it's someone else's pig). */
  shakeFor(pig: unknown, amount: number) {
    if (pig === this.localPig) this.fx.shake(amount);
    else if (this.rec) { const i = this.pigs.indexOf(pig); if (i >= 0) this.rec.shakes.push([i, amount, this.by === pig ? (this.bySoft ? 2 : 1) : 0]); }
  },
  noise(p: THREE.Vector3, radius: number, byBob = false) {
    for (const g of this.pigs) if (ignored(g) && Math.abs(g.pos.x - p.x) < 1 && Math.abs(g.pos.z - p.z) < 1) return;   // a ghost makes no sound
    this.noises.push({ x: p.x, y: p.y, z: p.z, radius, t: this.time, byBob });
    if (this.noises.length > 40) this.noises.shift();
  },
};

/**
 * Another farm in the same page (s40): everything the old farm put into the shared context goes. The engine-level
 * parts stay (fx, audio, camera, the online role, the time).
 */
export function resetG() {
  const g = G as Record<string, unknown>;
  for (const k of ['holdables', 'props', 'noises', 'clouds', 'flames', 'cushions', 'pigs', 'wolves', 'loos', 'uses', 'hittables', 'jobs', 'clues', 'events']) g[k] = [];
  for (const k of ['localPig', 'farmer', 'nav', 'camRect', 'cage', 'traps', 'sleds', 'gates', 'phones', 'chain', 'jail', 'hammock', 'house', 'porch', 'lunch', 'heist', 'shower', 'mines', 'gulag', 'lounge', 'heldUse', 'litAt', 'iceAt', 'places', 'rec', 'by']) g[k] = null;
  G.cover = new CoverMap(); G.camSkip = new Set();
  G.missionOpen = () => false;
  G.snowy = false; G.secsPerHour = SECS_PER_HOUR; G.grills = 0; G.mod = 'none'; G.onePig = false; G.mute = false; G.lobby = false;
  G.hour = 7; G.day = 1; G.night = 0;
}

export const SECS_PER_HOUR = 25;   // 24 h = 10 min
/** Night between these hours (dusk / dawn ramps around them). */
export const DUSK = 20, DAWN = 5.5;

/**
 * A weapon on Bob's head (user s50): the normal metal clang, and now and then the long meme clang (`metalpipe`, the
 * user's file) — 60 % when it hasn't played in the last 14 s, so mashing a pan doesn't loop it.
 */
let memeAt = -99;
export function clang(at: THREE.Vector3) {
  const now = performance.now() / 1000;
  if (G.audio.has('metalpipe') && now - memeAt > 14 && Math.random() < 0.6) { memeAt = now; G.audio.play('metalpipe', { pos: at, vol: 1 }); return; }
  G.audio.play('metal', { pos: at, vol: now - memeAt < 2.2 ? 0.5 : 1, pitch: 0.75, minGap: 0.12 });
}
