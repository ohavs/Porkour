import { ORCHARD } from '../world/orchard';
import { picksFor, testRound } from './missionLab';
import { canAdmin } from '../net/auth';
import * as THREE from 'three';
import { G, ADMIN } from './ctx';
import { t, type Key } from '../i18n';
import { fitted } from '../core/assets';
import { toonMat } from '../render/toon';
import { LAUNDRY_IDS } from '../world/yard';
import { PROPS, type Prop } from '../world/props';
import type { Critter } from '../world/animals';
import type { Gate } from '../world/gates';
import type { Outhouse } from '../world/outhouse';
import { SETTINGS, saveSettings } from './settings';
import { gadget, consumeGadget, loadout, level, levelProgress, HORSESHOE_BONUS, type GadgetId } from './shop';
import { POOL_IDS, type PoolId } from '../world/gadgets';
import { inPocket } from './pockets';
import type { Game } from './game';
import { farmId, stageOf, STAGE, STORY, gotoFarm } from '../world/farms';
import { recordStage, saveLabel } from './saves';
import { online } from '../net/online';
import { profile } from '../net/auth';
import { MOD, MOD_IDS, MOD_SVG, rollMod, type ModId } from './modifiers';
import type { Spot } from '../world/pumpkins';
import { IC, kc, type IconId } from './icons';
import { ICONS } from './hud';
import { HANDS } from '../world/hands';
import { ui } from './uiIcons';
import { PIG, type Pig } from '../pig/pig';
import { wrapAngle } from '../core/util';

/**
 * M5 round loop (Burglin' Gnomes / Untitled Goose Game to-do list): steal loot into the stash in the sty (each item
 * has a coin value), do the pranks on the list, then everyone back to the stash — or hold out until the clock runs
 * out. 3 grilled pigs = busted. Stars + coins at the end (saved for the shop). Host-authoritative: the host runs
 * `step` / `onEvent`; players get the state through `netState` like any synced entity.
 */
export const ROUND = { quotaBase: 400, quotaPer: 200, startHour: 7, prankCoins: 40, stashR: 2.3, madeBase: 300, madePer: 150 };

export type MissionId = 'quota' | 'knockBob' | 'staggerBob' | 'fartBob' | 'mugPond' | 'catBath' | 'lambStash' | 'hensOut' | 'wolfScare' | 'pumpkinWell'
  | 'sheepOut' | 'hayPond' | 'loseBob' | 'whackBob' | 'henPond'
  | 'smashPots' | 'melonSmash' | 'eggBob' | 'gnomePond' | 'undiesWell' | 'pieSteal' | 'mudPorch' | 'mazeTrophy' | 'cowsOut' | 'gateBreak'
  // farm 2 (orchard & beehives)
  | 'shakeTrees' | 'appleBob' | 'ciderPress' | 'beeBob' | 'honeySteal' | 'goldApple'
  // farm 3 (dairy & cheese)
  | 'bullBob' | 'bullOut' | 'cowTip' | 'cheeseBob' | 'prizeCheese' | 'spillMilk' | 'milkSlip'
  // farm 4 (pumpkin farm at night)
  | 'lanternsOut' | 'catapultBob' | 'pigLaunch' | 'giantPumpkin' | 'pumpkinSmash'
  // farm 5 (winter)
  | 'snowballBob' | 'bigSnowball' | 'snowmanDown' | 'bobIce' | 'iceHole' | 'bigPresent' | 'sledBob'
  // every farm: Bob's outhouse, his safe (heavy: two pigs)
  | 'looLock' | 'looTip' | 'safeSteal'
  // every farm: Bob's phone (cut him off mid-call, prank-call him from the payphone), more heavy loot
  | 'hangUp' | 'prankCall' | 'tvSteal' | 'clockSteal'
  // farms with a hammock: Bob's siesta
  | 'hammockFlip' | 'mudFace'
  // farms with a porch coffee break: spike Bob's coffee (hot sauce / mud)
  | 'coffeeSpike'
  // every farm: land mines
  | 'mineBob'
  // cannabis mode: the smoking lounge
  | 'couchSesh'
  // chain modes: farm 6 (cannabis), farm 7 (beer), and the challenges you do high / drunk
  | 'rollJoint' | 'bongRip' | 'bakeCookies' | 'everyoneHigh' | 'brewBeer' | 'drinkUp'
  | 'beamWalk' | 'visions' | 'munchies' | 'hugBob' | 'cloudGaze' | 'tableDance' | 'serenade'
  // s22 (user: "add more missions"): the new ground (terrace walls, the river, the mountain), the furnished buildings, Bob
  | 'wallJump' | 'cheeseRiver' | 'peakClimb' | 'bobSoak' | 'danceBob' | 'highUp'
  | 'bedNap' | 'fridgeRaid' | 'yardSale' | 'sofaSwim' | 'toiletFlush'
  // s23: the TV / radio lure, oven pies, the bubble bath
  | 'radioLure' | 'pieBob' | 'bubbleBath'
  // s24: the record player (Bob can't help dancing to it)
  | 'discoBob'
  // s25: a sink left running floods the floor (Bob slips), fart + fire = fireball
  | 'floodSlip' | 'fireball' | 'fireballBob'
  // s26: Bob's walk-in farmhouse (his piggy bank on the nightstand, tip him out of his bed at night)
  | 'piggyBank' | 'bedTumble'
  // s27: Bob's lunch in his kitchen (pull his chair, steal his plate, spike his food)
  | 'chairPull' | 'lunchSteal' | 'lunchSpike'
  // s32: his shower (the water heater out back, his towel)
  | 'coldShower' | 'towelSteal'
  // s41: the yard (door bell, mailbox, laundry line, scarecrow, the well's bucket)
  | 'dingDong' | 'mailLure' | 'sheetBob' | 'bucketBob' | 'scarecrowDown' | 'laundryPond' | 'carHeist';
/** Chain-mode challenges (done buzzed): the cannabis farm's pool and the beer farm's pool. */
const HIGH_POOL: MissionId[] = ['beamWalk', 'visions', 'munchies', 'hugBob', 'cloudGaze', 'couchSesh'];
const DRUNK_POOL: MissionId[] = ['beamWalk', 'visions', 'hugBob', 'tableDance', 'serenade', 'cloudGaze'];
const REQ_POOL: MissionId[] = ['carHeist', 'knockBob', 'fartBob', 'mugPond', 'hensOut', 'pumpkinWell', 'lambStash', 'sheepOut', 'hayPond', 'loseBob', 'whackBob',
  'smashPots', 'eggBob', 'gnomePond', 'undiesWell', 'pieSteal', 'mudPorch', 'cowsOut', 'gateBreak',
  'shakeTrees', 'appleBob', 'ciderPress', 'beeBob', 'honeySteal', 'goldApple',
  'bullBob', 'bullOut', 'cowTip', 'cheeseBob', 'prizeCheese', 'spillMilk', 'milkSlip',
  'lanternsOut', 'catapultBob', 'pigLaunch', 'giantPumpkin', 'pumpkinSmash',
  'snowballBob', 'bigSnowball', 'snowmanDown', 'bobIce', 'iceHole', 'bigPresent', 'sledBob', 'looLock', 'looTip', 'prankCall', 'hammockFlip', 'coffeeSpike',
  'wallJump', 'cheeseRiver', 'peakClimb', 'danceBob', 'fridgeRaid', 'yardSale', 'radioLure', 'pieBob', 'discoBob', 'floodSlip', 'fireballBob', 'piggyBank', 'coldShower',
  'dingDong', 'mailLure', 'sheetBob', 'bucketBob'];
const BONUS_POOL: MissionId[] = ['mineBob', 'catBath', 'wolfScare', 'staggerBob', 'henPond', 'melonSmash', 'mazeTrophy', 'safeSteal', 'hangUp', 'tvSteal', 'clockSteal', 'mudFace',
  'bobSoak', 'highUp', 'bedNap', 'sofaSwim', 'toiletFlush', 'bubbleBath', 'fireball', 'bedTumble', 'chairPull', 'lunchSteal', 'lunchSpike', 'towelSteal', 'scarecrowDown', 'laundryPond', ...REQ_POOL];
/** Bonus pranks per round (user: "add more missions"; was 2). */
const BONUS_N = 3;
interface Mission { id: MissionId; req: boolean; done: boolean; n: number }
/** Places things get taken to (waypoint when you hold the thing). */
export type Where = 'pond' | 'well' | 'stash' | 'porch' | 'bob' | 'press' | 'hole' | 'river';
/** Counted pranks (progress shown as n / need). */
/** Things that come back by themselves while fewer than this many are about (the hens lay new eggs). */
const KEEP_MIN: Record<string, number> = { egg: 5 };
/** Spare launcher ammo (farm 4): the field pumpkins. */
const AMMO = ['patchPumpkin', 'patchPumpkinY'];
const NEED: Partial<Record<MissionId, number>> = { fridgeRaid: 3, yardSale: 3, toiletFlush: 2, visions: 6, munchies: 5, smashPots: 4, melonSmash: 3, eggBob: 2, shakeTrees: 5, appleBob: 3, ciderPress: 6, cowTip: 3, spillMilk: 3, lanternsOut: 6, pumpkinSmash: 5, snowballBob: 4, iceHole: 3 };
/** Which props / critters a prank is about, and where they go. */
/** Big pasture animals (they walk out on their own when the pasture gate is open). */
const BIG = ['cow', 'horse', 'horse2', 'donkey', 'reindeer', 'doe'];
const MDEF: Partial<Record<MissionId, { props?: string[]; critters?: string[]; to?: Where; inCoop?: boolean; inPen?: boolean; inPasture?: boolean; inBullPen?: boolean; noArrow?: boolean }>> = {
  mugPond: { props: ['mug', 'coffeeMug'], to: 'pond' }, hayPond: { props: ['hay'], to: 'pond' }, gnomePond: { props: ['gnome'], to: 'pond' },
  catBath: { critters: ['cat'], to: 'pond' }, henPond: { critters: ['hen'], to: 'pond' },
  lambStash: { critters: ['sheep'], to: 'stash' }, pieSteal: { props: ['pie'], to: 'stash' }, pieBob: { props: ['ovenPie'], to: 'bob' }, mazeTrophy: { props: ['trophy'], to: 'stash' },
  pumpkinWell: { props: ['pumpkin', 'bigPumpkin'], to: 'well' }, undiesWell: { props: ['undies'], to: 'well' },
  hensOut: { critters: ['hen'], inCoop: true }, sheepOut: { critters: ['sheep'], inPen: true },
  cowsOut: { critters: BIG, inPasture: true },
  smashPots: { props: ['flowerPot'] }, melonSmash: { props: ['melon'] }, eggBob: { props: ['egg'], to: 'bob' },
  appleBob: { props: ['apple'], to: 'bob' }, ciderPress: { props: ['apple'], to: 'press' },
  honeySteal: { props: ['honeyPot'], to: 'stash' }, goldApple: { props: ['goldApple'], to: 'stash' },
  bullBob: { critters: ['bull'], props: ['redRag'], to: 'bob' }, bullOut: { critters: ['bull'], inBullPen: true }, cowTip: { critters: ['cow'] },
  cheeseBob: { props: ['cheeseWheel'], to: 'bob' }, prizeCheese: { props: ['prizeCheese'], to: 'stash' },
  spillMilk: { props: ['milkChurn'] }, milkSlip: { props: ['milkChurn'] },
  giantPumpkin: { props: ['giantPumpkin'], to: 'stash' }, pumpkinSmash: { props: ['patchPumpkin', 'patchPumpkinY'] },
  safeSteal: { props: ['safe'], to: 'stash' }, tvSteal: { props: ['tv'], to: 'stash' }, clockSteal: { props: ['clock'], to: 'stash' },
  snowballBob: { props: ['snowball'], to: 'bob', noArrow: true }, bigSnowball: { props: ['snowboulder'], to: 'bob' }, bigPresent: { props: ['bigPresent'], to: 'stash' }, sledBob: { props: ['sled'] },
  cheeseRiver: { props: ['cheeseWheel', 'prizeCheese'], to: 'river' },
  piggyBank: { props: ['piggyBank'], to: 'stash' },
  // his plate (user s30: "I took it, didn't know where to — banked it, the mission stayed"): to the stash like loot
  lunchSteal: { props: ['bobLunch'], to: 'stash' },
  // s41: the yard
  sheetBob: { props: ['sheet'], to: 'bob' }, bucketBob: { props: ['waterBucket'], to: 'bob' }, laundryPond: { props: LAUNDRY_IDS, to: 'pond' },
};
type Phase = 'play' | 'escape' | 'end';
/** Seconds all pigs stand in the sty before the round ends (walk out = cancel, keep playing for the bonus). */
const FINISH = 5;
const PHASES: Phase[] = ['play', 'escape', 'end'];

/**
 * One colour per line of the mission list (user: each mission has its own coloured arrow; the arrows in the world
 * have the colour of their mission). Line 0 = the loot quota (gold, like the loot arrows).
 */
export const MISSION_COLORS = ['#ffd166', '#ff6fd0', '#4fd8ff', '#8cf04a', '#ff8a3a', '#b58cff', '#ff4d5e'];
// (user s59: "too many missions = arrows in the same colours") more of them first, then — a long list — a number too
const MORE_COLORS = ['#2f7bff', '#00c9a7', '#ffffff', '#a8683a', '#1f9d46', '#c218a8', '#ffb9cf', '#7a3cff', '#98a2ae', '#d9ec55', '#94123a'];
const ALL_COLORS = [...MISSION_COLORS, ...MORE_COLORS];
export const missionColor = (i: number) => (i <= 0 ? ALL_COLORS[0] : ALL_COLORS[1 + ((i - 1) % (ALL_COLORS.length - 1))]);
/** A list longer than this: every mission has a number, on its line, its arrow, its map pin. */
const NUMBERED = 7;
/** Little down arrow in a mission's colour (mission list, waypoints). */
/** Dark ink or cream on that colour. */
export const inkOn = (c: string) => { const v = parseInt(c.slice(1), 16); return ((v >> 16) * 0.3 + ((v >> 8) & 255) * 0.59 + (v & 255) * 0.11) > 125 ? '#2b180b' : '#fff6e6'; };
export const arrowSvg = (c: string, w = 14, n = 0) => n ? `<svg class="marr" viewBox="0 0 20 18" width="${Math.round(w * 1.25)}" height="${Math.round(w * 1.13)}"><path d="M1.5 1.5h17v8L10 17 1.5 9.5z" fill="${c}" stroke="#3b2412" stroke-width="1.6" stroke-linejoin="round"/><text x="10" y="10.6" text-anchor="middle" font-family="system-ui,sans-serif" font-style="normal" font-weight="800" font-size="11.5" fill="${inkOn(c)}">${n}</text></svg>` : `<svg class="marr" viewBox="0 0 14 14" width="${w}" height="${w}"><path d="M2 2.5h10L7 12z" fill="${c}" stroke="#3b2412" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
/** Pranks done to Bob himself: the arrow sits over him. */
const ON_BOB = new Set<MissionId>(['mineBob', 'knockBob', 'staggerBob', 'fartBob', 'loseBob', 'beeBob', 'hugBob', 'serenade', 'bobSoak', 'danceBob']);
/** Missions where Bob has to be there (the bubble says how to call him over). */
const NEEDS_BOB = (id: MissionId) => ON_BOB.has(id) && id !== 'loseBob' && id !== 'serenade' || MDEF[id]?.to === 'bob' || ['catapultBob', 'bobIce', 'milkSlip', 'floodSlip', 'fireballBob', 'sledBob', 'whackBob'].includes(id);
/** s25: fart next to something burning (the grill is on every farm). */
const FIRE_MISSIONS: MissionId[] = ['fireball', 'fireballBob'];
export interface MissionMark { at: THREE.Vector3; top: number; color: string; i: number; num?: number }

/** Waypoint icons (the place a held thing goes). */
export const WHERE_IC: Record<Where, IconId> = { pond: 'water', well: 'well', stash: 'stash', porch: 'house', bob: 'bob', press: 'apple', hole: 'water', river: 'water' };

const inRect = (r: { x0: number; x1: number; z0: number; z1: number } | null, p: { x: number; z: number }) => !!r && p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;
const v1 = new THREE.Vector3();

const CSS = `
#guide { position:absolute; left:50%; bottom:156px; transform:translateX(-50%); display:flex; align-items:center; gap:6px; padding:4px 12px 4px 8px; border-radius:16px;
  background: rgba(30,16,6,.62); box-shadow: 0 0 0 2px var(--gc, #ffd166), 0 0 14px rgba(0,0,0,.25); opacity:0; transition: opacity .3s; pointer-events:none; }
#guide.on { opacity:1; } #guide.pop { animation: guidePop .45s cubic-bezier(.3,1.6,.6,1); }
#guide .ic { width:32px; height:32px; } #guide .nx { display:flex; align-items:center; }
#guide .call { display:inline-flex; align-items:center; margin-inline-start:8px; padding-inline-start:8px; border-inline-start:2px solid rgba(255,246,230,.25); } #guide svg.arr { width:22px; height:22px; }
#bobNews { position:absolute; left:50%; top:64px; transform:translateX(-50%); display:flex; align-items:center; gap:8px; padding:5px 14px 5px 10px; border-radius:16px;
  background: rgba(30,16,6,.7); box-shadow: 0 0 0 2px var(--gc, #ffd166), 0 0 14px rgba(0,0,0,.25); font-size:18px; color:#fff6e6; white-space:nowrap;
  opacity:0; transition: opacity .35s; pointer-events:none; z-index:4; }
#bobNews.on { opacity:1; animation: guidePop .45s cubic-bezier(.3,1.6,.6,1); }
#bobNews .ic { width:30px; height:30px; } #bobNews svg.arr { width:20px; height:20px; }
@keyframes guidePop { from { transform: translateX(-50%) scale(.6); } to { transform: translateX(-50%) scale(1); } }
#missions { position:absolute; right:16px; top:76px; width: 250px; padding: 0; font-size: 15px; }   /* (user s35: on the right, no big box: the round minimap + the mission texts) */
#missions .mh { display:flex; justify-content:right; align-items:center; font-family: Title; font-size: 18px; color: var(--gold); }
#missions .mh .tm.low { color:#ff6a4a; }
#missions .mh .one { font-family: inherit; font-size: 13px; margin-inline-start: 8px; opacity: .85; }
#missions .bar { height: 8px; border-radius: 5px; background: rgba(255,246,230,.15); margin: 5px 0 7px; overflow:hidden; }
#missions .bar > div { height:100%; width:0%; background: linear-gradient(90deg, var(--gold), #fff3b0); transition: width .4s; }
#missions .how { display:flex; flex-wrap:wrap; align-items:center; gap: 2px; margin-top: 3px; padding: 2px 6px; border-radius: 9px; background: rgba(255,246,230,.12); width: fit-content; }
#missions .how .ic { width: 20px; height: 20px; } #missions .how kbd.kc { font-size: 12px; padding: 0 5px; }
#missions .m { display:flex; gap: 7px; align-items: baseline; margin: 2px 0; opacity: .95; }
#missions .m i { font-style: normal; min-width: 16px; flex: none; color: var(--gold); align-self: flex-start; margin-top: 2px; display:flex; }
#missions .m > span { flex: 1; min-width: 0; }
#missions .m .bar { margin: 4px 0 2px; } #missions .m .qn { font-size: 12px; color: var(--gold); }
#missions .take { display:flex; align-items:center; gap: 6px; margin: 0 0 6px; padding: 3px 8px; border-radius: 10px; background: rgba(255,246,230,.12); box-shadow: inset 0 0 0 2px var(--gc, var(--gold)); font-size: 14px; }
#missions .take .ic { width: 22px; height: 22px; flex: none; }
#missions .m s { text-decoration: none; margin-inline-start: auto; color: var(--gold); font-size: 13px; opacity: .8; }
#missions .m.trk { opacity:1; color: var(--gold); } #missions .m.done { opacity: .55; text-decoration: line-through; }
#missions .m em { font-style: normal; font-size: 11px; color: #b6e36a; margin-inline-start: auto; }
#missions .m.hid { display:none; } #missions.many { font-size: 12px; } #missions.many .m { margin: 0; gap: 4px; } #missions.many .m .bar { display:none; } #missions .more { opacity:.75; font-size: 12px; text-align: start; }
#missions .goal { color:#b6e36a; font-size: 14px; margin-top: 4px; }
#missions .mod { display:flex; align-items:center; gap: 6px; font-size: 13px; color: #cfe3ff; margin: -1px 0 5px; }
#missions .mod svg, #results .mod svg { width: 17px; height: 17px; flex: none; }
#missions .mod.grumpy, #results .mod.grumpy { color: #ffab8a; } #missions .mod.market, #results .mod.market { color: #ffe08a; }
#results .mod { display:inline-flex; align-items:center; gap: 6px; font-size: 15px; color:#cfe3ff; margin-bottom: 4px; }
.coin { display:inline-block; width: .8em; height: .8em; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #fff3b0, #ffd166 45%, #c98a1b); box-shadow: 0 0 0 1.5px #7a4b12; vertical-align: -1px; margin-inline-end: 3px; }
.val { color: var(--gold); white-space: nowrap; }
.wpt { position:absolute; left:0; top:0; font-family: Title; font-size: 17px; color: var(--gold); opacity:0; transition: opacity .25s; transform: translate(-50%,-100%); text-align:center; pointer-events:none;
  -webkit-text-stroke: 3px #3b2412; paint-order: stroke; white-space: nowrap; }
.wpt b { display:block; font-size: 26px; line-height: .9; }
.wpt.mission { color: #ff8ad8; }
#results { position:absolute; inset:0; display:none; align-items:center; justify-content:center; background: rgba(20,10,4,.55); z-index: 30; }
#results .panel { text-align:center; min-width: 380px; }
#results h1 { font-family: Title; font-weight: normal; font-size: 52px; margin: 0; color: var(--gold); }
#results h1.lose { color: #ff6a4a; }
#results .why { font-size: 18px; opacity: .85; margin-bottom: 6px; }
#results .stars { font-size: 54px; letter-spacing: 6px; color: rgba(255,246,230,.2); margin: 4px 0 8px; }
#results .stars b { color: var(--gold); text-shadow: 0 0 14px rgba(255,209,102,.7); font-weight: normal; }
#results ul { list-style: none; padding: 0; margin: 8px auto; text-align: start; display: inline-block; font-size: 17px; }
#results ul.many { max-height: 38vh; overflow: auto; font-size: 14px; padding-inline-end: 12px; }
#results li { margin: 3px 0; } #results li i { font-style: normal; display:inline-block; width: 22px; }
#results li.ok i { color: #b6e36a; } #results li.no i { color: #ff6a4a; } #results li em { font-style: normal; font-size: 12px; color:#b6e36a; }
#results .sum { font-size: 20px; margin: 10px 0 2px; } #results .sum b { color: var(--gold); }
#results .tot { font-size: 15px; opacity: .8; margin-bottom: 14px; }
#results .btns { display:flex; gap: 12px; justify-content:center; }
#results .tot.shoe { color: #b6e36a; opacity: 1; margin: -6px 0 6px; }
#results .lvl { margin: -6px auto 14px; width: 240px; font-size: 15px; }
#results .lvl .xp { height: 8px; border-radius: 6px; background: rgba(0,0,0,.35); overflow: hidden; margin-top: 4px; }
#results .lvl .xp div { height: 100%; background: linear-gradient(90deg, var(--pink), var(--gold)); }
#results .lvl.up b { color: var(--gold); font-size: 22px; font-family: Title; font-weight: normal; animation: pulse 1s ease-in-out 3; display: inline-block; }
`;

export class Round {
  phase: Phase = 'play';
  elapsed = 0;
  secs = 600;
  banked = 0;
  quota = ROUND.quotaBase;
  missions: Mission[] = [];
  won = false;
  reason = '';
  /** Round number (host counts; players see it change on a restart). */
  no = 0;
  /** This round's modifier (rain / fog / grumpy Bob / market day), mirrored in G.mod. */
  mod: ModId = 'none';
  stash: THREE.Vector3;
  /** The shop gadget each pig slot got at the start of this round ('' = none). */
  given: string[] = [];
  private paid = -1; private usedNo = -1;
  private lastMin = false;
  /** Escape: seconds everyone has stood in the sty (host) / the countdown shown (every browser; 0 = none). */
  private finishT = 0; private finishN = 0; private shownN = 0;
  private panel: HTMLElement; private pHead: HTMLElement; private pBody: HTMLElement; miniSlot: HTMLElement; private mark: HTMLElement; private mark2: HTMLElement; private res: HTMLElement;
  private ring: THREE.Mesh; private coin: THREE.Object3D;
  private panelKey = ''; private resNo = -1;
  /** The next step, right above the prompts (user s29: "I watered it — now what?"): the how-to icons of the mission I
   *  just moved on (its next step changed / it counted up) or the one the thing in my hooves is for. */
  private guide: HTMLElement; private guideKey = ''; private focus: { id: MissionId; until: number } | null = null;
  private howWas = new Map<MissionId, string>(); private nWas = new Map<MissionId, number>();
  private nearT = 0; private lastMarks: MissionMark[] = [];
  private events = new Set<string>();

  constructor(scene: THREE.Scene, private game: Game, at: THREE.Vector3) {
    this.stash = at.clone();
    // ---- stash: mud pit, glowing ring, a sign and a big spinning coin
    const g = new THREE.Group(); g.position.copy(at); scene.add(g);
    const mud = new THREE.Mesh(new THREE.CircleGeometry(ROUND.stashR, 40), toonMat(0x5a3518));
    mud.rotation.x = -Math.PI / 2; mud.position.y = 0.04; mud.receiveShadow = true;
    (mud.material as THREE.Material).polygonOffset = true; (mud.material as THREE.Material).polygonOffsetFactor = -2;
    g.add(mud);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(ROUND.stashR, 0.07, 8, 56),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85 }));
    this.ring.rotation.x = Math.PI / 2; this.ring.position.y = 0.1; g.add(this.ring);
    const sign = fitted('kenney/sign', { height: 1.1 }); sign.position.set(ROUND.stashR + 0.3, 0, -0.6); sign.rotation.y = -0.5; g.add(sign);
    this.coin = fitted('loot/Coin', { height: 0.7 }); this.coin.position.set(0, 2.2, 0); g.add(this.coin);
    // ---- HUD
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); this.css = st;
    const hud = document.getElementById('hud')!;
    this.panel = el('div', 'missions', 'txt'); hud.appendChild(this.panel);
    // the timer, the minimap under it (game/farmMap.ts puts its canvas in the slot), then the list (s35)
    this.pHead = el('div', '', 'mh'); this.miniSlot = el('div', '', 'mslot'); this.pBody = el('div', '', 'mb');
    this.panel.append(this.pHead, this.miniSlot, this.pBody);
    this.guide = el('div', 'guide', 'txt'); hud.appendChild(this.guide);
    this.news = el('div', 'bobNews', 'txt'); hud.appendChild(this.news);
    this.mark = el('div', 'stashmark', 'txt wpt'); hud.appendChild(this.mark);
    this.mark2 = el('div', 'stashmark2', 'txt wpt'); hud.appendChild(this.mark2);
    this.res = el('div', 'results'); document.body.appendChild(this.res);
  }

  private css: HTMLStyleElement;
  /** Another farm in this page (s40): this round's HUD goes (the new farm's round makes its own). */
  dispose() { for (const e of [this.css, this.panel, this.guide, this.news, this.mark, this.mark2, this.res]) e.remove(); }

  get timeLeft() { return Math.max(0, this.secs - this.elapsed); }
  inStash(p: { x: number; z: number }, margin = 0) { return Math.hypot(p.x - this.stash.x, p.z - this.stash.z) < ROUND.stashR + margin; }

  // ================================================================== host
  /** New round: fresh mission list (2 required pranks + 2 bonus), clock + loot back to zero. */
  private couchT = 0; private napT = 0; private danceT = 0; private highT = 0;
  /** Per pig: the terrace level it last stood on (wallJump: up a wall without a ramp). */
  private lvl = new Map<unknown, number>();
  /** No round (the lobby, like a fresh page): no missions, nothing banked. */
  idle() {
    this.phase = 'play'; this.elapsed = 0; this.banked = 0; this.won = false; this.reason = ''; this.lastMin = false; this.finishT = 0; this.finishN = 0;
    this.missions = []; this.given = []; this.setOne(false);
    if (G.mod !== 'none') this.setMod('none');   // (back on the stage: last round's rain / fog / grumpy Bob go)
  }
  /** The missions this farm can roll now. */
  private farmCan(): MissionId[] {
    // + what every farm has: Bob's outhouse (bolt him in / tip it over), his safe (heavy loot)
    return [...this.game.farm.missions, ...(this.game.loos.length ? ['looLock', 'looTip'] as MissionId[] : []),
      ...(this.game.farm.props.some((p) => p.def === PROPS.safe) ? ['safeSteal'] as MissionId[] : []),
      ...(this.game.farm.props.some((p) => p.def === PROPS.tv) ? ['tvSteal'] as MissionId[] : []),
      ...(this.game.farm.props.some((p) => p.def === PROPS.clock) ? ['clockSteal'] as MissionId[] : []),
      ...(this.game.phones?.wall ? ['hangUp'] as MissionId[] : []), ...(this.game.phones?.pay ? ['prankCall'] as MissionId[] : []),
      ...(this.game.hammock ? ['hammockFlip', 'mudFace'] as MissionId[] : []),
      ...(this.game.porch?.sauce && this.game.farm.chores.some((c) => c.id === 'paper') ? ['coffeeSpike'] as MissionId[] : []),
      ...(ADMIN.mines ? ['mineBob'] as MissionId[] : []),
      // s22: everywhere (dance at Bob, get up high), the water (not the winter farm's ice), the furnished buildings
      'danceBob', 'highUp', ...(!G.snowy ? ['bobSoak'] as MissionId[] : []),
      ...(this.game.interiors?.bedSeats.size ? ['bedNap'] as MissionId[] : []),
      ...(this.game.interiors?.fridges.length ? ['fridgeRaid'] as MissionId[] : []),
      ...((this.game.interiors?.pieces.length ?? 0) >= 6 ? ['yardSale'] as MissionId[] : []),
      ...(this.game.interiors?.pieces.length && !G.snowy ? ['sofaSwim'] as MissionId[] : []),
      ...(this.game.interiors?.hasToilet ? ['toiletFlush'] as MissionId[] : []),
      ...(this.game.interiors?.radios.length || this.game.interiors?.tvs.length ? ['radioLure'] as MissionId[] : []),
      ...(this.game.interiors?.ovens.length ? ['pieBob'] as MissionId[] : []),
      ...(this.game.interiors?.gramos.length ? ['discoBob'] as MissionId[] : []),
      ...(this.game.interiors?.baths.length ? ['bubbleBath'] as MissionId[] : []),
      ...(this.game.interiors?.sinks.length ? ['floodSlip'] as MissionId[] : []), ...FIRE_MISSIONS,
      // s26: the farmhouse — his piggy bank, his bed (tip him out; mud on his face works in bed too)
      ...(this.game.farm.props.some((p) => p.def === PROPS.piggyBank) ? ['piggyBank'] as MissionId[] : []),
      ...(this.game.farm.house?.bed && this.game.farm.chores.some((c) => c.id === 'bed') ? ['bedTumble', 'mudFace'] as MissionId[] : []),
      // s27: his lunch in the kitchen (once a round: bonus only)
      ...(this.game.lunch ? ['chairPull', 'lunchSteal', 'lunchSpike'] as MissionId[] : []),
      // s32: his shower — while he's in it (morning + evening): the heater out back, his towel on the washer
      ...(this.game.shower ? ['coldShower'] as MissionId[] : []), ...(this.game.shower?.towel ? ['towelSteal'] as MissionId[] : []),
      // s41: the yard
      ...(this.game.yard?.bell ? ['dingDong'] as MissionId[] : []), ...(this.game.yard?.mail ? ['mailLure'] as MissionId[] : []),
      ...(this.game.yard?.line ? ['sheetBob', ...(!G.snowy ? ['laundryPond'] as MissionId[] : [])] as MissionId[] : []),
      ...(this.game.heist ? ['carHeist'] as MissionId[] : []),
      ...(this.game.yard?.bucket ? ['bucketBob'] as MissionId[] : []), ...(this.game.yard?.crows.length ? ['scarecrowDown'] as MissionId[] : [])];
  }
  /** Every mission that can be done on this farm (the admin's picker): its production mode's own ones first. */
  possible(): MissionId[] {
    const ch = this.game.farm.chain;
    const own: MissionId[] = !ch ? [] : ch.kind === 1 ? ['rollJoint', 'bongRip', 'bakeCookies', 'everyoneHigh', ...HIGH_POOL.filter((m) => m !== 'couchSesh' || this.game.lounge)] : ['brewBeer', 'drinkUp', ...DRUNK_POOL];
    return [...new Set([...own, ...this.farmCan()])];
  }
  private withQuota(req: MissionId[], bonus: MissionId[]): Mission[] {
    const mk = (id: MissionId, r: boolean): Mission => ({ id, req: r, done: false, n: 0 });
    return [mk('quota', true), ...req.map((id) => mk(id, true)), ...bonus.map((id) => mk(id, false))];
  }
  /** Admin: the picks changed in the middle of a round — the list follows at once (what's done stays done). */
  applyPicks() {
    if (G.net === 'client' || this.phase === 'end' || !this.missions.length) return;
    const lab = picksFor(farmId()); if (!lab) return;
    const ok = this.possible(), was = new Map(this.missions.map((m) => [m.id, m]));
    this.missions = this.withQuota(lab.filter((id) => ok.includes(id as MissionId)) as MissionId[], []).map((m) => { const w = was.get(m.id); return w ? { ...w, req: true } : m; });
    if (this.phase === 'escape' && this.missions.some((m) => !m.done)) this.phase = 'play';
  }
  /** Admin: another round length while a round runs (never ends it on the spot). */
  applyMins() { if (G.net !== 'client' && this.missions.length && this.phase !== 'end') this.secs = Math.max(ADMIN.roundMins * 60, Math.ceil(this.elapsed) + 60); }
  /** (s58, user: "a mission for two pigs can't be checked alone") test round = one pig is enough (`G.onePig`). Host. */
  private setOne(v: boolean) {
    if (v === G.onePig) return;
    // whoever holds something heavy lets go under the old rules (one carries it now / it takes two again)
    if (G.net !== 'client') for (const p of this.game.pigs) if (p.held && p.held.mass > PIG.liftMax) p.release(false);
    G.onePig = v;
  }
  need(id: string) { return NEED[id as MissionId] ?? 0; }
  start() {
    this.couchT = 0; this.napT = 0; this.danceT = 0; this.highT = 0; this.lvl.clear();
    this.no++;
    this.phase = 'play'; this.elapsed = 0; this.banked = 0; this.won = false; this.reason = ''; this.lastMin = false; this.finishT = 0; this.finishN = 0;
    this.secs = ADMIN.roundMins * 60;
    this.events.clear();
    this.setMod(ADMIN.mod !== 'random' && MOD_IDS.includes(ADMIN.mod as ModId) ? ADMIN.mod as ModId : rollMod(this.game.farm.noMods));
    const lab = G.net === 'client' ? null : picksFor(farmId());
    if (lab) {   // (s56) an admin picked this farm's missions himself: exactly those, however many (all of them count for the finish)
      const ok = this.possible();
      this.missions = this.withQuota(lab.filter((id) => ok.includes(id as MissionId)) as MissionId[], []);
      this.handOut();
      return;
    }
    const can = this.farmCan();
    const ch = this.game.farm.chain;
    if (ch) {   // chain modes: the chain's own goals + challenges done buzzed (no random pranks)
      const c3 = pick((ch.kind === 1 ? HIGH_POOL : DRUNK_POOL).filter((m) => m !== 'couchSesh' || this.game.lounge), 3);
      const way = pick(['bongRip', 'bakeCookies'] as MissionId[], 2);
      const req: MissionId[] = ch.kind === 1 ? ['rollJoint', way[0], c3[0]] : ['brewBeer', 'drinkUp', c3[0]];
      const bonus: MissionId[] = ch.kind === 1 ? [way[1], c3[1]] : [c3[1], c3[2]];
      if (G.net !== 'solo' && ch.kind === 1) bonus.push('everyoneHigh');
      this.missions = this.withQuota(req, bonus);
      this.handOut();
      return;
    }
    const own = this.game.farm.featured ?? [];
    // a farm with its own pranks: one of the two required ones is always one of them
    const first = own.length ? pick(own.filter((m) => REQ_POOL.includes(m)), 1) : [];
    // (user s50: at most ONE mission a round that waits for Bob to be somewhere at a set time — loo, nap, shower,
    //  lunch, phone call, coffee break, bed)
    const req = [...first, ...pickCapped(REQ_POOL.filter((m) => can.includes(m) && !first.includes(m)), 2 - first.length, first)];
    const bonus = pickCapped(BONUS_POOL.filter((m) => can.includes(m) && !req.includes(m)), BONUS_N, req);
    this.missions = this.withQuota(req, bonus);
    this.handOut();
  }

  /** Shop gadgets (host): each player's pick for this round; the props ones wait right in front of the pig. */
  private handOut() {
    const g = this.game;
    this.given = g.pigs.map((pig) => {
      if (pig.absent || (G.net === 'solo' && pig !== g.local)) return '';
      const id = pig === g.local ? loadout() : (gadget(pig.gadget) ? pig.gadget : '');
      if (POOL_IDS.includes(id as PoolId)) g.gadgets.give(id as PoolId, g.pigs.indexOf(pig), pig.pos, pig.yaw);
      return id;
    });
  }
  /** The gadget my pig has this round. */
  myGadget(): GadgetId | '' { return (this.given[this.game.pigs.indexOf(this.game.local)] ?? '') as GadgetId | ''; }

  /** Host: this round's modifier (admin can switch it live). Everyone gets a toast through the event. */
  setMod(m: ModId) {
    this.mod = m; G.mod = m;
    if (m !== 'none') G.events.push({ type: 'mod', text: m });
  }

  /** Game events (host): Bob knocked down / coughing, wolves scared… */
  onEvent(type: string, text = '', why = '') {
    if (this.phase === 'end') return;
    // chain modes: everything made counts toward the quota line; the chain's goals + buzzed challenges
    if (type === 'made') this.banked += Number(why) || 0;
    if (type === 'puff') this.done('rollJoint');
    if (type === 'bongRip') this.done('bongRip');
    if (type === 'bakeCookies') this.done('bakeCookies');
    if (type === 'brewBeer') this.done('brewBeer');
    if (type === 'beamCrossed' && why === 'buzzed') this.done('beamWalk');
    if (type === 'vision') this.count('visions');
    if (type === 'munch') this.count('munchies');
    if (type === 'hugBob') this.done('hugBob');
    if (type === 'cloudGaze') this.done('cloudGaze');
    if (type === 'tableDance') this.done('tableDance');
    if (type === 'serenade') this.done('serenade');
    if (type === 'smashed' && text === 'flowerPot') this.count('smashPots');
    if (type === 'smashed' && text === 'melon') this.count('melonSmash');
    if (type === 'splatBob') { if (text === 'ovenPie') this.done('pieBob'); else this.count(text === 'apple' ? 'appleBob' : text === 'snowball' ? 'snowballBob' : 'eggBob'); }
    if (type === 'radioOff') this.done('radioLure');
    if (type === 'bobDisco') this.done('discoBob');
    if (type === 'bedTumble') this.done('bedTumble');
    if (type === 'chairPull') this.done('chairPull');
    if (type === 'carHeist') this.done('carHeist');
    if (type === 'coldShower') this.done('coldShower');
    if (type === 'dingDong') this.done('dingDong');
    if (type === 'mailTrap') this.done('mailLure');   // (s59, user: done the moment it's set up, not when he finds out)
    if (type === 'sheetBob') this.done('sheetBob');
    if (type === 'bucketBob') this.done('bucketBob');
    if (type === 'scarecrowDown') this.done('scarecrowDown');
    if (type === 'towelGone') this.done('towelSteal');
    if (type === 'lunchGone') this.done('lunchSteal');
    if (type === 'lunchSpiked') this.done('lunchSpike');
    if (type === 'bath') this.done('bubbleBath');
    if (type === 'treeShaken') this.count('shakeTrees');
    if (type === 'pressLoaded') this.count('ciderPress');
    if (type === 'bobStung') this.done('beeBob');
    if (type === 'knockdown' && why !== 'self') { this.done('knockBob'); this.done('staggerBob'); }
    if (type === 'stagger' && why !== 'self') this.done('staggerBob');
    if (type === 'bobCough') this.done('fartBob');
    if (type === 'wolfScared' && why !== 'bob') this.done('wolfScare');
    if (type === 'bobGaveUp') this.done('loseBob');
    if (type === 'whacked') this.done('whackBob');
    if (type === 'gateBroken') this.done('gateBreak');
    if (type === 'cowTipped') this.count('cowTip');
    if (type === 'milkSpilled') this.count('spillMilk');
    if (type === 'bullBob') this.done('bullBob');
    if (type === 'cheeseBob') this.done('cheeseBob');
    if (type === 'bobSlipped') this.done(text === 'ice' ? 'bobIce' : text === 'water' ? 'floodSlip' : 'milkSlip');
    if (type === 'fireball') this.done('fireball');
    if (type === 'bobFireball') { this.done('fireball'); this.done('fireballBob'); }
    if (type === 'bobDunked') this.done('bobIce');
    if (type === 'bigSnowballBob') this.done('bigSnowball');
    if (type === 'sledBob') this.done('sledBob');
    if (type === 'snowmanDown') this.done('snowmanDown');
    if (type === 'iceHole') this.count('iceHole');
    if (type === 'lanternOut') this.count('lanternsOut');
    if (type === 'smashed' && (text === 'patchPumpkin' || text === 'patchPumpkinY')) this.count('pumpkinSmash');
    if (type === 'catapultBob') this.done('catapultBob');
    if (type === 'pigLaunched') this.done('pigLaunch');
    if (type === 'looLocked') this.done('looLock');
    if (type === 'looTipped' && text === 'bob') this.done('looTip');
    if (type === 'hangUp') this.done('hangUp');
    if (type === 'prankCall') this.done('prankCall');
    if (type === 'hammockFlip') this.done('hammockFlip');
    if (type === 'mudFace') this.done('mudFace');
    if (type === 'coffeeSpiked') this.done('coffeeSpike');
    if (type === 'mineBob') this.done('mineBob');
    if (type === 'fridge') this.count('fridgeRaid');
    if (type === 'flush') this.count('toiletFlush');
  }

  step(dt: number) {
    if (this.phase === 'end' || !this.missions.length) return;
    this.elapsed += dt;
    this.setOne(testRound(farmId()));
    this.secs = ADMIN.roundMins * 60;
    const { props, critters, places: P } = this.game.farm;
    // players: solo = just you (the other pigs in the sty are idle extras); online = every connected pig
    const pigs = G.net === 'solo' ? [this.game.local] : this.game.pigs.filter((p) => !p.absent);
    const st = stageOf(farmId());   // story stages get harder
    this.quota = this.game.farm.chain ? ROUND.madeBase + ROUND.madePer * Math.max(0, pigs.length - 1)
      : Math.round((ROUND.quotaBase + ROUND.quotaPer * Math.max(0, pigs.length - 1) + (this.mod === 'market' ? MOD.market.quota : 0)) * (st ? STAGE.quota[st - 1] : 1) / 10) * 10;
    // the lounge: high on the couch for a while (anyone)
    if (this.wants('couchSesh')) { if (pigs.some((p) => p.seat >= 0 && p.high > 0.35)) this.couchT += dt; this.check('couchSesh', this.couchT >= 8); }
    // chain modes: everyone buzzed at once / everyone finished a mug
    if (this.wants('everyoneHigh')) this.check('everyoneHigh', pigs[G.onePig ? 'some' : 'every']((p) => !p.out && p.high > 0.4));
    if (this.wants('drinkUp')) { const dm = (this.game.farm.chain as { drunkMugs?: Map<unknown, number> } | undefined)?.drunkMugs; this.check('drinkUp', !!dm && pigs[G.onePig ? 'some' : 'every']((p) => (dm.get(p) ?? 0) > 0)); }
    // a player who left takes their gadget slot along (someone joining that seat mid-round didn't bring it)
    if (this.given.some((x, i) => x && this.game.pigs[i]?.absent)) this.given = this.given.map((x, i) => (this.game.pigs[i]?.absent ? '' : x));
    // loot dropped in the stash
    for (const pr of props) {
      if (pr.banked || pr.value <= 0 || pr.heldBy || this.keeps(pr)) continue;
      const p = pr.synced.currP;
      if (!this.inStash(p) || p.y > this.stash.y + 2.5) continue;
      const lv = pr.body.linvel();
      if (Math.hypot(lv.x, lv.y, lv.z) < 2.5) this.bankProp(pr);
    }
    // loot in a pig's pockets: banked as soon as it's in the stash
    for (const pg of this.game.pigs) if (pg.pockets.length && !pg.out && !pg.absent && this.inStash(pg.pos)) for (const pr of pg.takePocketLoot((x) => !this.keeps(x))) this.bankProp(pr, pg.pos);
    this.restock(dt);
    // pranks that are places / states
    const inWater = this.game.farm.inWater;
    if (this.wants('mugPond')) this.check('mugPond', props.some((p) => (p.def === PROPS.mug || p.def === PROPS.coffeeMug) && !p.banked && inWater(p.synced.currP.x, p.synced.currP.z)));
    if (this.wants('laundryPond')) this.check('laundryPond', props.some((p) => LAUNDRY_IDS.includes(p.def?.id ?? '') && !p.banked && !p.heldBy && inWater(p.synced.currP.x, p.synced.currP.z)));
    if (this.wants('catBath')) this.check('catBath', critters.some((c) => c.def.kind === 'cat' && inWater(c.pos.x, c.pos.z)));
    if (this.wants('lambStash')) this.check('lambStash', critters.some((c) => c.def.kind === 'sheep' && this.inStash(c.pos, 0.3)));
    if (this.wants('hensOut')) this.check('hensOut', critters.filter((c) => c.def.kind === 'hen' && !inRect(P.coop, c.pos)).length >= 3);
    if (this.wants('pumpkinWell')) this.check('pumpkinWell', props.some((p) => (p.def === PROPS.pumpkin || p.def === PROPS.bigPumpkin) && !p.banked && !p.heldBy
      && this.atWell(p.synced.currP)));
    if (this.wants('sheepOut')) this.check('sheepOut', critters.filter((c) => c.def.kind === 'sheep' && !inRect(P.sheepPen, c.pos)).length >= 2);
    if (this.wants('cowsOut')) this.check('cowsOut', critters.filter((c) => BIG.includes(c.def.kind) && !inRect(P.pasture, c.pos)).length >= 2);
    if (this.wants('hayPond')) this.check('hayPond', props.some((p) => p.def === PROPS.hay && !p.banked && inWater(p.synced.currP.x, p.synced.currP.z)));
    if (this.wants('henPond')) this.check('henPond', critters.some((c) => c.def.kind === 'hen' && inWater(c.pos.x, c.pos.z)));
    if (this.wants('gnomePond')) this.check('gnomePond', props.some((p) => p.def === PROPS.gnome && !p.banked && inWater(p.synced.currP.x, p.synced.currP.z)));
    if (this.wants('undiesWell')) this.check('undiesWell', props.some((p) => p.def === PROPS.undies && !p.banked && !p.heldBy && this.atWell(p.synced.currP)));
    if (this.wants('bullOut')) this.check('bullOut', !!this.game.farm.dairy?.loose);
    if (this.wants('mudPorch')) {
      const door = this.game.farm.zones.door;
      this.check('mudPorch', pigs.some((p) => p.muddy > 0 && !p.out && Math.hypot(p.pos.x - door.x, p.pos.z - door.z) < 2.6));
    }
    this.newChecks(dt, pigs);
    this.check('quota', this.banked >= this.quota);
    // phases
    const reqDone = this.missions.every((m) => !m.req || m.done);
    if (this.phase === 'play' && reqDone) { this.phase = 'escape'; G.events.push({ type: 'roundEscape' }); }
    if (this.phase === 'escape') {
      // everyone back in the sty = a 5 s countdown, then the round ends (user s29: it ended at once — you're standing
      // in the sty when you bank the last loot — "let them choose": walk out = keep going for the bonus missions)
      const ready = pigs.filter((p) => !p.out);
      const all = ready.length > 0 && ready.every((p) => (this.inStash(p.pos, 2.5) || Math.hypot(p.pos.x - p.spawn.x, p.pos.z - p.spawn.z) < 2.5) && !p.heldBy && !p.cage);   // (back where they started: the sty)
      this.finishT = all ? this.finishT + dt : 0;
      this.finishN = this.finishT > 0 ? Math.max(1, Math.ceil(FINISH - this.finishT)) : 0;
      if (this.finishT >= FINISH) return this.end(true, 'win');
    }
    if (G.grills >= 3) return this.end(false, 'grill');
    if (this.timeLeft <= 0) return this.end(reqDone, 'time');
    if (!this.lastMin && this.timeLeft < 60) { this.lastMin = true; G.events.push({ type: 'lastMinute' }); }
    const sf = STAGE.floor[stageOf(farmId()) - 1] ?? 0;
    G.farmer?.setFloor(this.timeLeft < 120 ? 2 : Math.max(sf, this.mod === 'grumpy' ? MOD.grumpy.floor : 0));   // the last 2 minutes: at least "on alert"
  }

  /** s22 missions that are places / states (host, every step). */
  private newChecks(dt: number, pigs: Pig[]) {
    const g = this.game, f = G.farmer, T = G.terrain, inWater = g.farm.inWater, it = g.interiors;
    // Bob down in the water (knocked into the pond / river / bog)
    if (this.wants('bobSoak') && f && f.state === 'down' && inWater(f.pos.x, f.pos.z)) this.done('bobSoak');
    // a cheese wheel rolled / thrown into the river
    if (this.wants('cheeseRiver')) this.check('cheeseRiver', g.farm.props.some((p) => (p.def === PROPS.cheeseWheel || p.def === PROPS.prizeCheese) && !p.banked && !p.heldBy
      && T.waterAt(p.synced.currP.x, p.synced.currP.z) > 0.15));
    // the mountain's peak (farm 5)
    const pk = g.farm.places.peak;
    if (this.wants('peakClimb') && pk) this.check('peakClimb', pigs.some((p) => !p.out && !p.heldBy && Math.hypot(p.pos.x - pk.x, p.pos.z - pk.z) < pk.r));
    // up a terrace wall without a ramp (a fart-jump, a crate, a catapult…): a pig lands a level higher, away from the ramps
    if (this.wants('wallJump') && T.steps.length) for (const p of pigs) {
      if (p.out || p.heldBy || !p.grounded) continue;
      let lv = 0; for (const st of T.steps) if (p.pos.z < st.z - 1.2) lv++;
      const was = this.lvl.get(p);
      this.lvl.set(p, lv);
      if (was === undefined || lv <= was) continue;
      const st = T.steps.slice().sort((a, b) => b.z - a.z)[lv - 1];
      if (st && !st.ramps.some(([r0, r1]) => p.pos.x > r0 - 2 && p.pos.x < r1 + 2)) this.done('wallJump');
    }
    // dancing right in front of Bob (he's awake and looking your way)
    if (this.wants('danceBob') && f && !f.asleep && f.state !== 'down') {
      const fw = f.yaw as number;
      // (user s35: "didn't work" — 8 m and a narrow cone was too strict, and Bob chased a pig on two legs)
      const ok = pigs.some((p) => p.danceId && !p.out && Math.hypot(p.pos.x - f.pos.x, p.pos.z - f.pos.z) < 11
        && (Math.abs(wrapAngle(Math.atan2(p.pos.x - f.pos.x, p.pos.z - f.pos.z) - fw)) < 1.7 || f.sees?.(p)));
      this.danceT = ok ? this.danceT + dt : Math.max(0, this.danceT - dt * 0.5);
      this.check('danceBob', this.danceT >= 1.2);
    }
    // up high: hooves 2.4 m over the ground (a roof, the top of a stack, the catapult's landing…)
    if (this.wants('highUp')) {
      const ok = pigs.some((p) => !p.out && !p.heldBy && p.grounded && p.seat < 0 && p.pos.y - 0.4 - T.height(p.pos.x, p.pos.z) > 2.4);
      this.highT = ok ? this.highT + dt : 0;
      this.check('highUp', this.highT >= 1);
    }
    if (!it) return;
    // a nap in a bed (6 s)
    if (this.wants('bedNap')) { if (pigs.some((p) => p.seat >= 0 && it.bedSeats.has(p.seat))) this.napT += dt; this.check('bedNap', this.napT >= 6); }
    // furniture dragged out of its building (3) / a piece in the water
    if (this.wants('yardSale')) {
      const m = this.missions.find((x) => x.id === 'yardSale')!;
      m.n = it.pieces.filter(({ pr, home, x0, z0 }) => pr.banked || (!pr.heldBy && Math.hypot(pr.synced.currP.x - home.x, pr.synced.currP.z - home.z) > home.r
        && Math.hypot(pr.synced.currP.x - x0, pr.synced.currP.z - z0) > 3)).length;   // (moved, not just a piece that sits by a wall)
      this.check('yardSale', m.n >= (NEED.yardSale ?? 3));
    }
    if (this.wants('sofaSwim')) this.check('sofaSwim', it.pieces.some(({ pr }) => !pr.banked && !pr.heldBy && inWater(pr.synced.currP.x, pr.synced.currP.z)));
  }

  /** An open mission still needs this thing somewhere else (smash it, into the pond, onto Bob…): the stash leaves it
   *  alone (user s35: a melon dropped in the stash was banked → "smash 3 melons" could never be finished). */
  keeps(pr: Prop) {
    const id = pr.def?.id ?? '';
    return this.missions.some((m) => { const d = MDEF[m.id]; return !m.done && !!d?.props?.includes(id) && d.to !== 'stash'; });
  }
  /** Every open mission stays doable (user s35: "if the player has a mission he must be able to finish it"): when fewer
   *  of its things are left than it still needs (smashed by an animal, banked, sunk, fell off the world), one comes
   *  back where it started, every few seconds, until there are enough. */
  private restockT = 0;
  private restock(dt: number) {
    if (G.net === 'client' || (this.restockT -= dt) > 0) return;
    this.restockT = 3;
    const props = this.game.farm.props;
    for (const m of this.missions) {
      const d = MDEF[m.id]; if (m.done || !d?.props) continue;
      const mine = props.filter((p) => d.props!.includes(p.def?.id ?? ''));
      if (!mine.length) continue;
      const need = (NEED[m.id] ?? 1) - m.n;
      const lost = (p: Prop) => { const c = p.synced.currP; return c.y < G.terrain.height(c.x, c.z) - 3 || c.y < -20; };
      const usable = mine.filter((p) => !p.banked && !p.smashed && !lost(p) && !p.pooled);
      if (usable.length >= need) continue;
      const back = mine.find((p) => (p.banked || p.smashed || lost(p)) && !p.heldBy && !p.pooled && !inPocket(p));
      if (back) back.reset();
    }
    // (user s54: "let me load a pumpkin or something nearby — after the mission there's nothing left") two pumpkins
    // always wait beside each launcher: a burst one comes back there
    for (const l of this.game.farm.pumpkins?.launchers() ?? []) {
      const ammo = (p: Prop) => AMMO.includes(p.def?.id ?? '');
      const at = l.ammoAt(0, new THREE.Vector3());
      const near = props.filter((p) => ammo(p) && !p.banked && !p.smashed && !p.pooled && p.synced.currP.distanceTo(at) < 6);
      if (near.length >= 2) continue;
      const back = props.find((p) => ammo(p) && p.smashed && !p.heldBy && !p.pooled && !inPocket(p));
      if (!back) continue;
      back.reset();
      const spot = l.ammoAt(near.length, new THREE.Vector3());
      spot.y = G.terrain.height(spot.x, spot.z) + (back.half ?? 0.25) + 0.08;
      back.body.setTranslation(spot, true); back.synced.capture(); back.synced.capture();
    }
    // (user s53: "not enough eggs — respawn under a certain amount") the hens lay: under KEEP_MIN usable, one comes back
    for (const id in KEEP_MIN) {
      const mine = props.filter((p) => p.def?.id === id);
      const ok = mine.filter((p) => !p.banked && !p.smashed && !p.pooled && p.synced.currP.y > -20);
      if (ok.length >= KEEP_MIN[id]) continue;
      const back = mine.find((p) => (p.banked || p.smashed || p.synced.currP.y < -20) && !p.heldBy && !p.pooled && !inPocket(p));
      if (back) back.reset();
    }
  }
  private atWell(p: THREE.Vector3) { const w = this.game.farm.places.well; return !!w && Math.hypot(p.x - w.x, p.z - w.z) < 1.6 && p.y > G.terrain.height(w.x, w.z) + 0.9; }
  private wants(id: MissionId) { return this.missions.some((m) => m.id === id && !m.done); }
  private hookOpen = (() => { G.missionOpen = (id: string) => this.phase !== 'end' && this.wants(id as MissionId); return true; })();
  /** One more of a counted prank (pots smashed, eggs on Bob…). */
  private count(id: MissionId) {
    const m = this.missions.find((x) => x.id === id);
    if (!m || m.done) return;
    m.n++;
    if (m.n >= (NEED[id] ?? 1)) this.done(id);
    else G.events.push({ type: 'missionStep', text: 'm.' + id, why: `${m.n}/${NEED[id]}` });
  }
  private check(id: MissionId, ok: boolean) { if (ok) this.done(id); }
  private done(id: MissionId) {
    const m = this.missions.find((x) => x.id === id);
    if (!m || m.done) return;
    m.done = true;
    G.events.push({ type: 'missionDone', text: 'm.' + id });
    G.farmer?.raise('prank');   // he notices the mess: the farm gets more alert
    G.audio.play('fanfare', { vol: 0.5 });
  }
  bankProp(pr: Prop, at?: THREE.Vector3) {
    const p = v1.copy(at ?? pr.synced.currP);
    pr.bank();
    const value = Math.round(pr.value * (this.mod === 'grumpy' ? MOD.grumpy.loot : 1));
    this.banked += value;
    if (pr.def === PROPS.pie) this.done('pieSteal');
    if (pr.def === PROPS.honeyPot) this.done('honeySteal');
    if (pr.def === PROPS.goldApple) this.done('goldApple');
    if (pr.def === PROPS.trophy) this.done('mazeTrophy');
    if (pr.def === PROPS.prizeCheese) this.done('prizeCheese');
    if (pr.def === PROPS.giantPumpkin) this.done('giantPumpkin');
    if (pr.def === PROPS.bigPresent) this.done('bigPresent');
    if (pr.def === PROPS.safe) this.done('safeSteal');
    if (pr.def === PROPS.tv && !pr.broken) this.done('tvSteal');
    if (pr.def === PROPS.clock) this.done('clockSteal');
    if (pr.def === PROPS.piggyBank) this.done('piggyBank');
    if (pr.def?.id === 'bobLunch') this.done('lunchSteal');   // his plate in the stash: no lunch for Bob (he'll find it gone)
    G.audio.play('coins', { pos: p, vol: 0.9 });
    G.fx.bits(p, { count: 18, color: 0xffd166, spread: 0.3, speed: 3, up: 4, grav: 8, life: 0.9, size: 0.1, grow: 0, alpha: 1 });
    G.events.push({ type: 'banked', text: pr.label ?? '', why: String(value) });
  }
  end(won: boolean, reason: string) {
    if (this.phase === 'end') return;
    this.phase = 'end'; this.won = won; this.reason = reason;
    G.events.push({ type: 'roundEnd' });
  }
  /** Admin: tick every mission. */
  finishAll() { for (const m of this.missions) if (m.id !== 'quota') this.done(m.id); this.banked = Math.max(this.banked, this.quota); }

  stars() { return this.won ? Math.min(3, 1 + this.missions.filter((m) => !m.req && m.done).length) : 0; }
  pranks() { return this.missions.filter((m) => m.id !== 'quota' && m.done).length; }
  coinsEarned() { return this.won ? this.banked + ROUND.prankCoins * this.pranks() : Math.floor(this.banked * 0.25); }
  /** What I get: + the lucky horseshoe's bonus if I brought one. */
  myCoins() { return Math.round(this.coinsEarned() * (this.myGadget() === 'horseshoe' ? HORSESHOE_BONUS : 1)); }

  // ================================================================== network (synced entity, no body)
  netState(n: number[], s: string[]) {
    n.push(PHASES.indexOf(this.phase), Math.round(this.elapsed * 10) / 10, this.secs, this.banked, this.quota, this.won ? 1 : 0, 0, this.no, ...this.missions.map((m) => m.n));
    s.push(this.missions.map((m) => m.id + (m.req ? '!' : '') + (m.done ? '+' : '')).join(','), this.reason, this.mod, this.given.join(','), String(this.finishN), G.onePig ? '1' : '');
  }
  netApply(n: number[], s: string[]) {
    if (n.length < 8) return;
    this.phase = PHASES[n[0]] ?? 'play'; this.elapsed = n[1]; this.secs = n[2]; this.banked = n[3]; this.quota = n[4];
    this.won = n[5] === 1; this.no = n[7];
    if (s[0] !== undefined) {
      const ids = s[0] ? s[0].split(',') : [];
      this.missions = ids.map((x) => ({ id: x.replace(/[!+]/g, '') as MissionId, req: x.includes('!'), done: x.includes('+'), n: 0 }));   // (s56: done in the text, not bits: any number of missions)
    }
    this.missions.forEach((m, i) => { m.n = n[8 + i] ?? m.n; });
    if (s[1] !== undefined) this.reason = s[1];
    if (s[4] !== undefined) this.finishN = +s[4] || 0;
    if (s[5] !== undefined) this.setOne(s[5] === '1');
    if (s[2] !== undefined) {
      const m = (MOD_IDS.includes(s[2] as ModId) ? s[2] : 'none') as ModId;
      if (m !== this.mod && m !== 'none') G.events.push({ type: 'mod', text: m });   // set outside the host's steps: not in its recorded events
      this.mod = m; G.mod = m;
    }
    if (s[3] !== undefined) this.given = s[3].split(',').map((x) => (gadget(x) ? x : ''));
  }

  // ================================================================== every frame (all browsers)
  render(dt: number, camera: THREE.Camera) {
    const tt = G.time;
    this.coin.rotation.y += dt * 2.2;
    this.coin.position.y = 2.2 + Math.sin(tt * 2) * 0.12;
    const m = this.ring.material as THREE.MeshBasicMaterial;
    const hot = this.phase === 'escape' || this.carrying();
    m.opacity = 0.55 + Math.sin(tt * (hot ? 7 : 3)) * 0.3;
    this.ring.scale.setScalar(hot ? 1 + Math.sin(tt * 7) * 0.03 : 1);
    this.renderPanel();
    this.renderGuide();
    this.renderBobNews();
    this.renderMark(camera);
    this.renderResults();
    this.useGadget();
  }

  /** A new round started with my gadget: one fewer in my bag, and say where it is / what it does. */
  private useGadget() {
    if (this.no === this.usedNo || this.no <= 0 || this.phase === 'end') return;
    this.usedNo = this.no;
    const id = this.myGadget();
    if (!id) return;
    consumeGadget(id);
    this.game.onLoadout?.();
    // (user s55: "how do you use them?") its name + one line on how, after the round-start toast
    const ic: Record<string, IconId> = { cherryBomb: 'bang', stinkBomb: 'cloud', bone: 'feet', horseshoe: 'coin', key: 'key' };
    setTimeout(() => this.game.hud.toast(`<b>${t(('g.' + id) as Key)}</b> `, 5, t(('g.' + id + '.use') as Key, { rmb: t('key.rmb') }), ic[id]), 2600);
  }

  /** The {n} of a mission text key ('m.smashPots' → 4, 'm.quota' → the quota). */
  textN(key: string) { const id = key.replace('m.', '') as MissionId; return id === 'quota' ? this.quota : NEED[id] ?? 0; }
  /** How to do a mission's next step, as icons (user: "I didn't get what to do"): the chain's step, mud → porch… */
  private mHow(x: Mission) {
    if (x.done || x.id === 'quota') return '';
    const L = this.game.local, ch = this.game.farm.chain;
    if (ch) { const h = ch.stepIcons(x.id, L); if (h) return h; }
    if (x.id === 'mudPorch') return L.muddy > 0 ? IC.house : kc('C') + IC.mud;
    if (x.id === 'couchSesh') return IC.leaf + kc('F') + IC.couch;
    // s22
    if (x.id === 'wallJump') return kc('Q') + IC.cloud + IC.feet;
    if (x.id === 'danceBob') return kc('B') + IC.note + IC.bob;
    if (x.id === 'bedNap') return kc('F') + IC.zzz;
    if (x.id === 'bedTumble') return IC.zzz + IC.fist + IC.bob;
    if (x.id === 'fridgeRaid') return IC.rmb + IC.can;
    if (x.id === 'yardSale') return IC.rmb + IC.couch + IC.walk;
    if (x.id === 'sofaSwim') return IC.couch + IC.water;
    if (x.id === 'toiletFlush') return kc('F') + IC.loo;
    if (x.id === 'radioLure') return IC.fist + IC.note + IC.bob;
    if (x.id === 'discoBob') return kc('F') + IC.note + IC.bob;
    if (x.id === 'floodSlip') return kc('F') + IC.water + IC.bob;
    if (x.id === 'fireball') return kc('Q') + IC.flame;
    if (x.id === 'fireballBob') return kc('Q') + IC.flame + IC.bob;
    if (x.id === 'pieBob') return L.held?.kind === 'prop' && (L.held as { def?: { id?: string } }).def?.id === 'ovenPie' ? IC.lmb + IC.throw + IC.bob : kc('F') + IC.oven;
    if (x.id === 'bubbleBath') return kc('F') + IC.water;
    if (x.id === 'highUp') return kc('Q') + IC.cloud + IC.house;
    if (x.id === 'bobSoak') return IC.fist + IC.bob + IC.water;
    if (x.id === 'cheeseRiver') return IC.grab + IC.water;
    if (x.id === 'peakClimb') return IC.feet + IC.stars;
    if (x.id === 'coldShower') return (G.farmer?.state === 'inShower' ? IC.circle : IC.water + IC.bob + IC.wait) + IC.gear;
    if (x.id === 'towelSteal') return IC.rmb + IC.pocket + IC.water + IC.bob;
    if (x.id === 'sledBob') return this.game.local.riding ? kc('Q') + IC.cloud + IC.bob : kc('F') + IC.sled;
    if (x.id === 'chairPull') return IC.rmb + IC.chair + IC.bob;
    // s41: the yard
    if (x.id === 'dingDong') return kc('F') + IC.bell + IC.hidden;
    if (x.id === 'mailLure') return (this.game.yard?.mailTaken ? kc('F') + IC.flag : IC.rmb + IC.mail);
    if (x.id === 'sheetBob') return L.held?.kind === 'prop' && (L.held as Prop).def?.id === 'sheet' ? IC.lmb + IC.throw + IC.bob : IC.rmb + IC.shirt;
    if (x.id === 'bucketBob') return L.held === this.game.yard?.bucket ? IC.lmb + IC.pour + IC.bob : IC.rmb + IC.bucket;
    if (x.id === 'scarecrowDown') return IC.fist + IC.scarecrow;
    if (x.id === 'laundryPond') return IC.rmb + IC.shirt + IC.water;
    if (x.id === 'lunchSteal') return IC.rmb + IC.plate + IC.stash;
    if (x.id === 'lunchSpike') {
      const lu = this.game.lunch;
      if (lu && L.held === lu.sauce) return IC.lmb + IC.pour + IC.plate;
      return L.muddy > 0 ? kc('F') + IC.mud + IC.plate : IC.rmb + IC.chili + IC.plate;
    }
    if (x.id === 'coffeeSpike') {
      const pc = this.game.porch;
      if (pc?.sauce && L.held === pc.sauce) return IC.lmb + IC.pour + IC.mug;
      if (L.muddy > 0) return kc('F') + IC.mud + IC.mug;
      return IC.rmb + IC.chili + IC.mug;
    }
    return this.mHowRest(x, L);
  }
  /** (s43, "guided steps everywhere") every other mission: what to do next, from what's in my hooves / where Bob is. */
  private mHowRest(x: Mission, L: Pig) {
    const I = (...k: string[]) => k.map((s) => (s === 'sprint' ? kc(t('key.shift')) + ICONS.sprint : s in IC ? IC[s as IconId] : kc(s))).join('');
    const f = G.farmer, st = f?.state ?? '', id = x.id, g = this.game;
    const held = L.held as { kind: string; def?: { id?: string; kind?: string }; helper?: unknown } | null;
    const d = MDEF[id];
    const mine = !!held && !!d && ((held.kind === 'prop' && !!d.props?.includes(held.def?.id ?? '')) || (held.kind === 'critter' && !!d.critters?.includes(held.def?.kind ?? '')));
    const heavy = !G.onePig && (d?.props ?? []).some((k) => PROPS[k]?.coop);
    // chain modes' challenges: high / drunk first
    const ch = g.farm.chain;
    if (ch && ['hugBob', 'cloudGaze', 'munchies', 'visions', 'tableDance', 'serenade', 'everyoneHigh'].includes(id) && !(L.high > 0.3 || L.drunk > 0.3))
      return I(ch.kind === 1 ? 'joint' : 'beer');
    if (id !== 'shakeTrees' && !mine && this.treeToShake(id, L.pos)) return I('fist', 'apple');
    switch (id) {
      case 'hugBob': return I('F', 'heart', 'bob');
      case 'carHeist': {   // key (his bedroom) → F at the jeep → everyone in → the rings
        const hs = this.game.heist; if (!hs) return '';
        const st = hs.stepNow(L);
        if (st === 0) return I('rmb', 'key', 'car');
        if (st === 1) return I('F', 'key', 'car');
        if (st === 2) return I('F', 'car') + `<b>${hs.riders().length}/${hs.needed().length}</b>`;
        if (st === 3) return I('car', 'ring') + `<b>${hs.ring}/${hs.rings.length}</b>`;
        return I('car');
      }
      case 'cloudGaze': return I('C', 'dead', 'cloud');
      case 'munchies': return I('rmb', 'can', 'lmb', 'eat');
      case 'visions': return I('eye', 'swirl', 'feet');
      case 'beamWalk': return I('beam', 'A', 'D');
      case 'tableDance': return L.standing ? I('feet', 'note') : I('E', 'note');
      case 'serenade': return I('T', 'note', 'bob');
      case 'everyoneHigh': return I('joint', 'pass', 'two');
      case 'knockBob': return I('sprint', 'bob');
      case 'staggerBob': return mine || held?.kind === 'prop' ? I('lmb', 'throw', 'bob') : I('rmb', 'grab', 'throw', 'bob');
      case 'fartBob': return I('Q', 'cloud', 'bob');
      case 'loseBob': return st === 'chase' ? I('walk', 'hidden') : I('bob', 'eye', 'walk', 'hidden');
      case 'whackBob': return (held as Prop | null)?.def?.weapon ? I('lmb', 'whack', 'bob') : I('rmb', 'whack');
      case 'mineBob': return I('bob', 'walk', 'bang');
      case 'beeBob': return g.farm.bees?.angry ? I('bee', 'walk', 'bob') : I('fist', 'bee');
      case 'wolfScare': return G.wolves?.some((w: { active: boolean }) => w.active) ? I('Q', 'cloud', 'wolf') : I('wait', 'wolf');
      case 'gateBreak': return I('sprint', 'gate');
      case 'hensOut': case 'sheepOut': case 'cowsOut': {   // the pen's gate first, then walk round behind them
        const P = g.farm.places, r = id === 'hensOut' ? P.coop : id === 'sheepOut' ? P.sheepPen : P.pasture;
        const gt = r ? ((G.gates?.list ?? []) as Gate[]).find((q) => inRect(r, q.center) || (q.def.rect.x0 === r.x0 && q.def.rect.z0 === r.z0)) : null;
        if (gt?.state === 'shut') return I('rmb', 'gate');
        if (gt?.state === 'locked') return I('sprint', 'gate');
        return I('gate', 'walk');
      }
      case 'bullOut': return I('sprint', 'gate');
      case 'smashPots': case 'melonSmash': case 'pumpkinSmash': return mine ? I('lmb', 'throw', 'bang') : I('rmb', 'grab', 'throw', 'bang');
      case 'shakeTrees': return I('fist', 'apple');
      case 'cowTip': return I('sprint', 'fist');
      case 'spillMilk': return I('fist', 'splash');
      case 'milkSlip': return I('fist', 'splash', 'bob');
      case 'lanternsOut': return I('fist', 'light');
      case 'catapultBob': return g.farm.pumpkins?.launchers().some((l) => l.bobInZone()) ? I('F', 'aim', 'bob') : I('bob', 'walk', 'aim');
      case 'pigLaunch': return I('pig', 'F', 'aim');
      case 'snowmanDown': return I('fist', 'snow');
      case 'bobIce': return I('bob', 'walk', 'snow');
      case 'iceHole': return held?.kind === 'prop' ? I('walk', 'water') : I('rmb', 'grab', 'water');
      case 'looLock': return st === 'inLoo' ? I('rmb', 'lock', 'loo') : I('wait', 'loo');
      case 'looTip': return st === 'inLoo' ? I('sprint', 'loo') : I('wait', 'loo');
      case 'hangUp': return st === 'onPhone' || st === 'phone' ? I('sprint', 'bob') + I('Q', 'cloud') : I('wait', 'phone');
      case 'prankCall': return g.phones?.ringing ? I('rmb', 'phone', 'F', 'pig') : I('rmb', 'coin', 'phone');
      case 'hammockFlip': return st === 'hammock' ? I('sprint', 'zzz') : I('wait', 'zzz');
      case 'mudFace': return L.muddy > 0 ? I('F', 'mud', 'bob', 'zzz') : I('C', 'mud');
    }
    // the rest: take the thing (two pigs for a heavy one) → where it goes
    if (d?.to) {
      const where = IC[WHERE_IC[d.to]];
      if (mine) return d.to === 'bob' ? I('lmb', 'throw') + where : (heavy && !held?.helper ? I('two') : '') + I('walk') + where;
      return I('rmb', 'grab') + (heavy ? I('two') : '') + where;
    }
    return '';
  }
  /** Mission line: text + progress for counted pranks. */
  private mText(x: Mission) {
    if (x.id === 'quota') return t(this.game.farm.chain ? 'm.quotaMade' : 'm.quota', { n: this.quota });
    const need = NEED[x.id];
    return t(('m.' + x.id) as Key, { n: need ?? 0 }) + (need && !x.done ? ` <span class="val">${x.n}/${need}</span>` : '');
  }

  // ---------------------------------------------------------------- what to point at (markers.ts draws the arrows)
  /**
   * One arrow per open prank, in its colour (markers.ts draws them), showing the NEXT step only: the thing to take
   * (the nearest one, not all of them) → once someone holds it, where it goes. Animals that live in a pen (hens,
   * sheep, cows…) get one arrow at their pen's gate, not one each. Pranks on Bob: over Bob.
   */
  /** Orchard missions: the nearest tree still full (the golden one for the golden apple); null = an apple lies about: take that. */
  private treeToShake(id: MissionId, at: THREE.Vector3) {
    const o = this.game.farm.orchard; if (!o || !['shakeTrees', 'appleBob', 'ciderPress', 'goldApple'].includes(id)) return null;
    const kind = id === 'goldApple' ? 'goldApple' : 'apple';
    if (id !== 'shakeTrees' && this.game.farm.props.some((p) => p.def.id === kind && !p.banked && !p.smashed)) return null;
    let best: { x: number; y: number; z: number } | null = null, bd = Infinity;
    for (const t of o.trees) {
      if (t.gold !== (id === 'goldApple') || t.fruit < (t.gold ? 1 : ORCHARD.fruit)) continue;
      const d = (t.x - at.x) ** 2 + (t.z - at.z) ** 2; if (d < bd) { bd = d; best = t; }
    }
    return best && new THREE.Vector3(best.x, best.y + 1.4, best.z);
  }
  missionMarks(): MissionMark[] {
    const out: MissionMark[] = [];
    if (this.phase === 'end') return out;
    const g = this.game, L = g.local, { props, critters, places: P } = g.farm;
    const near = <T>(list: T[], pos: (x: T) => THREE.Vector3) => {
      let best: T | null = null, bd = Infinity;
      for (const x of list) { const p = pos(x), d = (p.x - L.pos.x) ** 2 + (p.z - L.pos.z) ** 2; if (d < bd) { bd = d; best = x; } }
      return best;
    };
    const bob = G.farmer;
    let onBob = 0;
    const mark = (i: number, at: THREE.Vector3 | null | undefined, top = 0) => { if (at) out.push({ at: at.clone(), top, color: missionColor(i), i }); };
    const atBob = (i: number) => { if (bob && bob.visual.root.visible) { const v = bob.visual.root.position; out.push({ at: v.clone(), top: 2.1, color: missionColor(i), i, ...{ off: onBob++ } } as MissionMark); } };
    const pens = [P.coop, P.sheepPen, P.pasture].filter(Boolean) as { x0: number; x1: number; z0: number; z1: number }[];
    /** A pen's spot to aim at: its gate if it has one, else its middle. */
    const penSpot = (r: { x0: number; x1: number; z0: number; z1: number }) => {
      const gate = ((G.gates?.list ?? []) as Gate[]).find((x) => { const q = x.def.rect; return q.x0 === r.x0 && q.z0 === r.z0 && q.x1 === r.x1 && q.z1 === r.z1; })
        ?? ((G.gates?.list ?? []) as Gate[]).find((x) => inRect(r, x.center));
      if (gate) return gate.markPos;
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
      return new THREE.Vector3(cx, G.terrain.height(cx, cz) + 1, cz);
    };
    this.missions.forEach((m, i) => {
      if (m.done || m.id === 'quota') return;
      // chain modes: the mode knows the next step of its chain
      const cm = g.farm.chain && !ON_BOB.has(m.id) ? g.farm.chain.markFor(m.id, L) : null;
      if (cm) { mark(i, cm); return; }
      const d = MDEF[m.id];
      const isMine = (h: unknown) => !!h && !!d && ((d.props?.includes((h as Prop).def?.id ?? '') && (h as Prop).kind === 'prop')
        || ((h as Critter).kind === 'critter' && !!d.critters?.includes((h as Critter).def.kind)));
      // 1) somebody already holds the thing: where it goes
      if (d?.to && g.pigs.some((p) => !p.out && isMine(p.held))) {
        if (d.to === 'bob') atBob(i); else mark(i, this.wherePos(d.to, new THREE.Vector3()), 0.6);
        return;
      }
      switch (m.id) {
        case 'gateBreak': { const gt = near(((G.gates?.list ?? []) as Gate[]).filter((x) => x.state !== 'broken'), (x) => x.center); mark(i, gt?.markPos); return; }
        case 'lanternsOut': { const sp = near(g.farm.pumpkins?.litSpots() ?? [], (x) => x.markPos); mark(i, sp?.markPos); return; }
        case 'catapultBob': {   // (s52: catapult + mortar) Bob in a red X = that one's launcher; else the red X nearest to Bob (lure him there)
          // (user s54: "the arrow isn't on the mortar, it's on a pumpkin in the field" — the red X lies on the prize
          // pumpkin) the arrow sits on the launcher itself: the one Bob stands in the X of, else the nearest to me
          const ls = g.farm.pumpkins?.launchers() ?? [], hot = ls.find((l) => l.bobInZone());
          const z = hot ?? ls.slice().sort((a, b) => Math.hypot(a.x - L.pos.x, a.z - L.pos.z) - Math.hypot(b.x - L.pos.x, b.z - L.pos.z))[0];
          if (z) mark(i, z.spot.markPos);
          return;
        }
        case 'pigLaunch': { const ls = (g.farm.pumpkins?.launchers() ?? []).slice().sort((a, b) => Math.hypot(a.x - L.pos.x, a.z - L.pos.z) - Math.hypot(b.x - L.pos.x, b.z - L.pos.z)); mark(i, ls[0]?.spot.markPos); return; }
        case 'snowmanDown': mark(i, g.farm.winter?.snowmanSpots()[0]?.markPos); return;
        case 'iceHole': if (L.held?.kind === 'prop') { mark(i, this.wherePos('hole', new THREE.Vector3()), 0.6); return; } mark(i, g.farm.winter?.holeSpot?.markPos); return;
        case 'bobIce': atBob(i); return;
        case 'beeBob': { const hv = g.farm.bees?.hiveMark(L.pos); if (hv) mark(i, hv); else atBob(i); return; }   // a hive first; once they're out: Bob
        case 'carHeist': { const hs = g.heist; if (hs) mark(i, hs.markPos(new THREE.Vector3()), 0.3); return; }
        case 'looLock': case 'looTip': { const o = near(G.loos as Outhouse[], (x) => x.base); mark(i, o?.markPos); return; }
        case 'hangUp': { const ph = g.phones; if (ph?.off && ph.ring === 1) atBob(i); else mark(i, ph?.phoneMark); return; }
        case 'prankCall': mark(i, g.phones?.payMark); return;
        case 'bedTumble': mark(i, g.farm.house?.markPos); return;
        case 'hammockFlip': case 'mudFace': mark(i, m.id === 'mudFace' && (g.farmer?.inBed || !g.hammock) ? g.farm.house?.markPos : g.hammock?.markPos); return;
        case 'couchSesh': mark(i, g.lounge?.markPos); return;
        // s22: the furnished buildings (nearest bed / fridge / toilet / piece), the peak, the terrace walls
        case 'pieBob': {   // a baked pie lying about (user s55: a teammate dropped it → "where is it?"): the arrow on it; else the nearest oven
          const loose = near((props as Prop[]).filter((pr) => pr.def?.id === 'ovenPie' && !pr.banked && !pr.smashed && !pr.heldBy && pr.obj.visible), (x) => x.obj.position);
          if (loose) { mark(i, loose.obj.position, loose.half); return; }
        }
        // eslint-disable-next-line no-fallthrough
        case 'bedNap': case 'toiletFlush': case 'fridgeRaid': case 'yardSale': case 'sofaSwim': case 'radioLure': case 'bubbleBath': case 'discoBob': case 'floodSlip': {
          const it = g.interiors; if (!it) return;
          const want = m.id === 'bedNap' ? ['f_bed', 'f_bedKing', 'f_bunk'] : m.id === 'toiletFlush' ? ['f_toilet'] : m.id === 'fridgeRaid' ? ['f_fridge']
            : m.id === 'radioLure' ? ['f_radio', 'f_tvSet'] : m.id === 'discoBob' ? ['f_gramo'] : m.id === 'pieBob' ? ['f_oven'] : m.id === 'bubbleBath' ? ['f_bathtub']
            : m.id === 'floodSlip' ? ['f_kSink', 'f_bSink'] : null;
          const list = it.pieces.filter(({ pr, home }) => !pr.banked && !pr.heldBy && (!want || want.includes(pr.def.id ?? ''))
            && (m.id !== 'yardSale' || Math.hypot(pr.synced.currP.x - home.x, pr.synced.currP.z - home.z) <= home.r));
          const pc = near(list, (x) => x.pr.obj.position);
          if (pc) mark(i, pc.pr.obj.position, pc.pr.half);
          return;
        }
        case 'fireball': case 'fireballBob': {   // the nearest BBQ grill (always lit; user s52: not a lantern / the stove…), else the nearest flame
          let best: THREE.Vector3 | null = null, bd = Infinity;
          const grills = G.flames.some((fl) => fl.grill);
          for (const fl of G.flames) { if (grills && !fl.grill) continue; const p = fl.at(new THREE.Vector3()); if (!p) continue; const d = p.distanceToSquared(L.pos); if (d < bd) { bd = d; best = p; } }
          if (best) mark(i, best.setY(best.y + 0.6));
          return;
        }
        case 'peakClimb': { const pk = P.peak; if (pk) mark(i, new THREE.Vector3(pk.x, G.terrain.height(pk.x, pk.z) + 1, pk.z)); return; }
        case 'wallJump': {   // the nearest bit of terrace wall (not a ramp)
          const st = G.terrain.steps.slice().sort((a, b) => Math.abs(a.z - L.pos.z) - Math.abs(b.z - L.pos.z))[0];
          if (st) { let x = L.pos.x; for (const [r0, r1] of st.ramps) if (x > r0 - 3 && x < r1 + 3) x = r1 + 6; mark(i, new THREE.Vector3(x, G.terrain.base(x, st.z - 2), st.z - 0.5)); }
          return;
        }
        // s41: the yard
        case 'dingDong': mark(i, g.yard?.bellMark); return;
        case 'mailLure': mark(i, g.yard?.mailMark); return;
        case 'sheetBob': { const sh = g.yard?.cloths.find((c) => c.pr.def.id === 'sheet')?.pr; if (sh && !sh.banked) mark(i, sh.obj.position, 0.6); return; }
        case 'bucketBob': { const bk = g.yard?.bucket; if (bk && !bk.banked) mark(i, bk.obj.position, 0.4); return; }
        case 'scarecrowDown': { const c = near(g.yard?.crows.filter((x) => x.up) ?? [], (x) => x.markPos); mark(i, c?.markPos); return; }
        case 'laundryPond': mark(i, g.yard?.lineMark); return;
        case 'chairPull': { const lu = g.lunch; if (lu && !lu.chair.banked) mark(i, lu.chair.obj.position, lu.chair.half); return; }
        case 'lunchSteal': { const lu = g.lunch; if (lu && !lu.plate.banked) mark(i, lu.plate.obj.position, 0.4); return; }
        case 'coldShower': { const sh = g.shower; if (sh) mark(i, sh.valveAt, 0.4); return; }
        case 'towelSteal': { const tw = g.shower?.towel; if (tw && !tw.banked && !tw.heldBy) mark(i, tw.obj.position, 0.3); return; }
        case 'lunchSpike': {   // hot sauce in hand (or a muddy pig): his plate; else the bottle on his table
          const lu = g.lunch; if (!lu) return;
          const sauce = !lu.sauce.banked && lu.sauce.left > 0.01 ? lu.sauce : null;
          if (L.held === sauce || L.muddy > 0 || !sauce) { if (!lu.plate.banked) mark(i, lu.plate.obj.position, 0.4); return; }
          mark(i, sauce.obj.position, sauce.half);
          return;
        }
        case 'coffeeSpike': {   // hot sauce in hand (or a muddy pig): his mug; else the bottle by the grill
          const pc = g.porch; if (!pc) return;
          const sauce = pc.sauce && !pc.sauce.banked && pc.sauce.left > 0.01 ? pc.sauce : null;
          if (L.held === sauce || L.muddy > 0 || g.pigs.some((p) => p.held === sauce) || !sauce) { if (pc.full && !pc.spiked) mark(i, pc.mugPos, 0.5); return; }
          mark(i, sauce.obj.position, sauce.half);
          return;
        }
        case 'mudPorch': {   // muddy: the porch; not yet: the nearest mud to wallow in first
          if (L.muddy > 0) { mark(i, this.wherePos('porch', new THREE.Vector3()), 1.4); return; }
          const mz = near(G.terrain.mudZones, (z) => new THREE.Vector3(z.x, 0, z.z));
          if (mz) mark(i, new THREE.Vector3(mz.x, G.terrain.height(mz.x, mz.z) + 0.6, mz.z));
          return;
        }
        case 'wolfScare': { const w = near((G.wolves as { active: boolean; pos: THREE.Vector3 }[]).filter((x) => x.active), (x) => x.pos); if (w) mark(i, w.pos, 1.2); return; }
        case 'whackBob': {
          const wpn = (h: unknown) => !!(h as Prop)?.def?.weapon;
          if (wpn(L.held)) { atBob(i); return; }
          const pr = near(props.filter((p) => !p.banked && !p.heldBy && p.def.weapon), (p) => p.obj.position);
          if (pr) mark(i, pr.obj.position, pr.half);
          return;
        }
      }
      if (ON_BOB.has(m.id)) { atBob(i); return; }
      if (m.id === 'shakeTrees') { mark(i, this.treeToShake(m.id, L.pos)); return; }
      if (!d) return;
      // farm 2: no apple about yet → the tree to shake (s59: these had no arrow at all until one lay on the ground)
      const tr = this.treeToShake(m.id, L.pos); if (tr) { mark(i, tr); return; }
      // 2) the thing to take / smash / tip: the nearest one
      const pr = d.props ? near(props.filter((p) => !p.banked && !p.heldBy && d.props!.includes(p.def.id ?? '') && p.worth === null), (p) => p.obj.position) : null;
      if (pr && !d.critters) { mark(i, pr.obj.position, pr.half); return; }
      if (d.critters) {
        const cs = critters.filter((c) => {
          if (!d.critters!.includes(c.def.kind) || c.heldBy) return false;
          if (d.inCoop && !inRect(P.coop, c.pos)) return false;
          if (d.inPen && !inRect(P.sheepPen, c.pos)) return false;
          if (d.inPasture && !inRect(P.pasture, c.pos)) return false;
          if (d.inBullPen && g.farm.dairy?.loose) return false;
          return true;
        });
        // the bull and its rag: the rag first (whoever holds it gets charged)
        if (pr && d.to === 'bob') { mark(i, pr.obj.position, pr.half); return; }
        const c = near(cs, (x) => x.pos);
        if (!c) { if (pr) mark(i, pr.obj.position, pr.half); return; }
        const pen = pens.find((r) => inRect(r, c.pos));
        if (pen) mark(i, penSpot(pen));
        else mark(i, c.visual.root.position, c.height * 0.5);
      }
    });
    // following one mission (picked on the Tab map): only its arrow
    const ti = this.trackAt(); if (ti >= 0) for (let k = out.length - 1; k >= 0; k--) if (out[k].i !== ti) out.splice(k, 1);
    for (const k of out) k.num = this.num(k.i);
    this.lastMarks = out;
    return out;
  }
  /** The mission's number (long lists only: 0 = none). */
  num(i: number) { return this.missions.length > NUMBERED && i > 0 ? i : 0; }
  arrow(i: number, w: number) { return arrowSvg(missionColor(i), this.num(i) ? Math.max(w, 20) : w, this.num(i)); }
  /** The one mission I follow (Tab map, click its line): only its arrow shows; mine alone, over when it's done. */
  track: MissionId | null = null;
  trackAt() { return this.track ? this.missions.findIndex((m) => m.id === this.track && !m.done) : -1; }
  follow(id: string) { this.track = this.track === id || !this.missions.some((m) => m.id === id && !m.done && m.id !== 'quota') ? null : id as MissionId; this.panelKey = ''; }
  /** (s43) The open mission a thing is for (any mission about it, not only the take-it-somewhere ones). */
  missionOf(h: unknown): MissionId | null {
    const tg = this.targetFor(h); if (tg) return tg.id;
    const pr = h as Prop, cr = h as Critter;
    for (const m of this.missions) {
      const d = MDEF[m.id]; if (m.done || !d) continue;
      if (d.props && pr.kind === 'prop' && d.props.includes(pr.def?.id ?? '')) return m.id;
      if (d.critters && cr.kind === 'critter' && d.critters.includes(cr.def.kind)) return m.id;
    }
    return null;
  }
  /** Where an open prank wants this thing taken (null = nowhere special). */
  targetFor(h: unknown): { where: Where; id: MissionId } | null {
    if (this.phase === 'end' || !h) return null;
    const pr = h as Prop, cr = h as Critter;
    for (const m of this.missions) {
      const d = MDEF[m.id]; if (m.done || !d?.to) continue;
      if (d.props && pr.def && d.props.includes(pr.def.id ?? '')) return { where: d.to, id: m.id };
      if (d.critters && cr.kind === 'critter' && d.critters.includes(cr.def.kind)) return { where: d.to, id: m.id };
    }
    // a piece of Bob's furniture: into the water
    if (pr.kind === 'prop' && this.wants('sofaSwim') && pr.def?.id?.startsWith('f_')) return { where: G.terrain.waters.length ? 'river' : 'pond', id: 'sofaSwim' };
    // farm 5: anything you carry can go down Bob's ice-fishing hole
    const hole = this.missions.find((m) => m.id === 'iceHole' && !m.done);
    if (hole && pr.kind === 'prop' && this.game.farm.winter?.hole) return { where: 'hole', id: 'iceHole' };
    return null;
  }
  wherePos(w: Where, out: THREE.Vector3) {
    const { pond, well } = this.game.farm.places;
    if (w === 'pond') out.set(pond.x, G.terrain.height(pond.x, pond.z), pond.z);
    else if (w === 'well' && well) out.set(well.x, G.terrain.height(well.x, well.z) + 2.2, well.z);
    else if (w === 'press' && this.game.farm.orchard?.pressAt) out.copy(this.game.farm.orchard.pressAt);
    else if (w === 'hole' && this.game.farm.winter?.hole) { const h = this.game.farm.winter.hole; out.set(h.x, h.y + 0.3, h.z); }
    else if (w === 'porch') out.copy(this.game.farm.zones.door);
    else if (w === 'river') {   // the nearest bit of river / stream to me
      const L = this.game.local; let bd = Infinity;
      for (const wt of G.terrain.waters) for (const [x, z] of wt.pts) { const d = (x - L.pos.x) ** 2 + (z - L.pos.z) ** 2; if (d < bd && G.terrain.inFarm(x, z, 2)) { bd = d; out.set(x, G.terrain.surfaceAt(x, z), z); } }
      if (bd === Infinity) out.set(pond.x, G.terrain.height(pond.x, pond.z), pond.z);
    }
    else if (w === 'bob' && G.farmer) out.copy(G.farmer.pos).setY(G.farmer.pos.y + 1);
    else out.copy(this.stash);
    return out;
  }

  /** The modifier chip (icon + name) for the panel / results. */
  modLine() {
    if (this.mod === 'none') return '';
    return `<div class="mod ${this.mod}" title="${t(('mod.' + this.mod + '.d') as Key)}">${MOD_SVG[this.mod]}<span>${t(('mod.' + this.mod) as Key)}</span></div>`;
  }

  private carrying() { const h = this.game.local?.held as Prop | null; return !!h && (h as Prop).value > 0; }

  private renderPanel() {
    const left = Math.ceil(this.timeLeft), mm = Math.floor(left / 60), ss = String(left % 60).padStart(2, '0');
    const hows = this.missions.map((m) => this.mHow(m));
    // what's in my hooves and where it goes, in words (user s35: "take the .. to .." on the side)
    const L = this.game.local, held = L && !L.out ? L.held as (Prop & { label?: string }) | null : null;
    const tg = held ? this.targetFor(held) : null;
    const where = tg ? tg.where : held && (held as Prop).value > 0 && !this.keeps(held as Prop) ? 'stash' : null;
    const take = held && where && held.label ? `<div class="take"${tg ? ` style="--gc:${missionColor(this.missions.findIndex((m) => m.id === tg.id))}"` : ''}>${IC[WHERE_IC[where]]}<span>${t('take.to', { item: t(held.label as Key), where: t(('where.' + where) as Key) })}</span></div>` : '';
    const key = [this.trackAt(), take, left, this.banked, this.quota, this.phase, this.mod, this.missions.map((m) => m.id + m.done + m.n).join(), hows.join('#')].join('|');
    if (key === this.panelKey) return;
    this.panelKey = key;
    if (!this.missions.length) { this.panel.style.display = 'none'; return; }
    this.panel.style.display = this.phase === 'end' ? 'none' : '';
    // (user s35: "fewer icons in the mission list, no over-explaining"): the how-to icons only in the production modes,
    // and only on the first open step; elsewhere the arrow + the next-step bubble show it
    const howAt = this.game.farm.chain ? this.missions.findIndex((m) => !m.done && m.id !== 'quota' && !!this.mHow(m)) : -1;
    // (s56) an admin's long list: small lines, only the open ones that fit; all of them are on the Tab map
    const many = this.missions.length > 9; this.panel.classList.toggle('many', many);
    const fit = many ? Math.max(6, Math.floor((innerHeight - 420) / 21)) : Infinity;
    let shown = 0, hidden = 0;
    const ti = this.trackAt();
    const rows = this.missions.map((x, i) => {
      const hid = many && i !== ti && (x.done || shown >= fit - (ti > i ? 1 : 0));
      if (!hid) shown++; else if (!x.done) hidden++;
      const txt = this.mText(x);
      // (user s35: a mission's progress bar sits under that mission, not at the top of the list)
      const bar = x.id === 'quota' && !x.done ? `<div class="bar"><div style="width:${Math.min(100, (this.banked / Math.max(1, this.quota)) * 100)}%"></div></div><span class="qn"><i class="coin"></i>${this.banked} / ${this.quota}</span>`
        : !x.done && (NEED[x.id] ?? 1) > 1 ? `<div class="bar"><div style="width:${Math.min(100, x.n / NEED[x.id]! * 100)}%"></div></div>` : '';
      return `<div class="m${x.done ? ' done' : ''}${hid ? ' hid' : ''}${i === ti ? ' trk' : ''}" data-m="${x.id}"><i>${x.done ? "✔" : this.arrow(i, 16)}</i><span>${txt}${bar}${hows[i] && i === howAt ? `<span class="how">${hows[i]}</span>` : ''}</span>${x.req || x.done ? '' : '<s>★</s>'}</div>`;
    });
    if (ti > 1) rows.splice(1, 0, ...rows.splice(ti, 1));   // the one I follow: right under the loot
    const list = rows.join('') + (canAdmin() ? `<div class="labCue"><kbd class="kc">Tab</kbd> 📝</div>` : '') + (many ? `<div class="more">${hidden ? `+${hidden} · ` : ''}✔ ${this.missions.filter((m) => m.done).length}/${this.missions.length}</div>` : '');
    this.pHead.innerHTML = `<span class="tm${left < 60 ? ' low' : ''}">⏱ ${mm}:${ss}</span>${G.onePig ? `<span class="one" title="${t('lab.one')}">🧪🐷×1</span>` : ''}`;
    this.pBody.innerHTML = `${this.modLine()}${take}${list}` + (this.phase === 'escape' ? `<div class="goal">${t('m.escape')}${this.finishN ? ` 🏁 ${this.finishN}` : this.missions.some((m) => !m.req && !m.done) ? ` · ★ ${t('m.bonusLeft')}` : ''}</div>` : '');
    if (this.finishN !== this.shownN) { this.shownN = this.finishN; if (this.finishN) this.game.hud.toast(`🏁 ${this.finishN}`, 0.9); }
  }

  private news!: HTMLElement; private newsKey = ''; private newsUntil = 0;
  /**
   * (user s50: "Bob was in the outhouse — I only knew from a row of icons; write it at the top, with the mission's colour
   * arrow, for a few seconds") Bob just went into one of his breaks an open mission needs: a line at the top.
   */
  private renderBobNews() {
    const f = G.farmer as { state: string; doing: boolean; chores: { id: string }[]; choreIdx: number; inBed: boolean } | null;
    let key = '', txt: Key | null = null, ic: IconId = 'work', ids: MissionId[] = [];
    if (f && ADMIN.bob && (this.phase === 'play' || this.phase === 'escape')) {
      const st = f.state;
      if (st === 'inLoo') { txt = 'bob.inLoo'; ic = 'loo'; ids = ['looLock', 'looTip']; }
      else if (st === 'inShower') { txt = 'bob.inShower'; ic = 'water'; ids = ['coldShower', 'towelSteal']; }
      else if (st === 'drive') { txt = 'bob.carChase'; ic = 'car'; ids = ['carHeist']; }
      else if (st === 'hammock') { txt = 'bob.nap'; ic = 'zzz'; ids = ['hammockFlip', 'mudFace']; }
      else if (st === 'onPhone') { txt = 'bob.onPhone'; ic = 'phone'; ids = ['hangUp', 'prankCall']; }
      else if (st === 'meal') { txt = 'bob.lunch'; ic = 'plate'; ids = ['chairPull', 'lunchSteal', 'lunchSpike']; }
      else if (st === 'routine' && f.doing && f.chores[f.choreIdx]?.id === 'paper' && G.porch) { txt = 'bob.coffee'; ic = 'mug'; ids = ['coffeeSpike', 'mugPond']; }
      else if (f.inBed) { txt = 'bob.sleep'; ic = 'zzz'; ids = ['bedTumble', 'mudFace', 'piggyBank']; }
      key = txt ?? '';
    }
    const i = this.missions.findIndex((m) => ids.includes(m.id) && !m.done);
    if (i < 0) key = '';
    const now = performance.now() / 1000;
    if (key !== this.newsKey) {
      this.newsKey = key;
      if (key && txt) {
        this.newsUntil = now + 5;
        this.news.style.setProperty('--gc', missionColor(i));
        this.news.innerHTML = `${this.arrow(i, 20).replace('<svg', '<svg class="arr"')}${IC[ic]}<span>${t(txt)}</span>`;
        this.news.classList.remove('on'); void this.news.offsetWidth; this.news.classList.add('on');
      }
    }
    if (this.news.classList.contains('on') && (now > this.newsUntil || !key)) this.news.classList.remove('on');
  }
  private farBob = false;
  private heldWas: unknown = null;
  private renderGuide() {
    const now = performance.now() / 1000, L = this.game.local;
    // (user s50: "the item isn't on the pig any more and the bubble stays"): letting go of / throwing what I held ends
    // its bubble at once (the step it falls back to, "grab it", is no news)
    const heldNow = L && !L.out ? L.held : null, dropped = !!this.heldWas && heldNow !== this.heldWas;
    this.heldWas = heldNow;
    if (dropped) { this.focus = null; this.nearT = now + 3; }
    if (this.phase === 'play' || this.phase === 'escape') this.missions.forEach((m) => {
      if (m.id === 'quota') return;
      const h = this.mHow(m), wasH = this.howWas.get(m.id), wasN = this.nWas.get(m.id);
      // its next step just changed (watered → wait; harvested → into the barrow…) or it counted up: show what's next
      if (!m.done && h && ((wasH !== undefined && wasH !== h && !dropped) || (wasN !== undefined && wasN !== m.n))) this.focus = { id: m.id, until: now + 9 };
      this.howWas.set(m.id, h); this.nWas.set(m.id, m.n);
    });
    const tg = L && !L.out ? this.targetFor(L.held) : null;
    if (tg) this.focus = { id: tg.id, until: now + 1.5 };   // what's in my hooves is for this one
    else if (L && !L.out && (this.phase === 'play' || this.phase === 'escape') && now > this.nearT) {
      // (s43, "guided steps everywhere") the crosshair on a mission's thing, or my pig next to a mission's arrow: show its step
      this.nearT = now + 0.2;
      const pk = L.held ? null : HANDS.target(L)?.h, pm = pk ? this.missionOf(pk) : null;
      if (pm) this.focus = { id: pm, until: now + 1.5 };
      else {
        let bd = 5 * 5, best: MissionId | null = null;
        for (const mk of this.lastMarks) { const d = (mk.at.x - L.pos.x) ** 2 + (mk.at.z - L.pos.z) ** 2; if (d < bd) { bd = d; best = this.missions[mk.i]?.id ?? null; } }
        if (best && best !== 'quota' && (!this.focus || this.focus.id === best || now > this.focus.until)) this.focus = { id: best, until: now + 1.5 };
      }
    }
    const i = this.focus ? this.missions.findIndex((m) => m.id === this.focus!.id) : -1;
    const m = i >= 0 ? this.missions[i] : null;
    const show = !!m && !m.done && now < this.focus!.until && this.phase !== 'end' && !L?.out;
    let how = show ? this.mHow(m!) : '';
    // a mission that needs Bob and he's far off: three oinks bring him (s59)
    const bob = G.farmer;
    if (how && L && bob && ADMIN.bob && NEEDS_BOB(m!.id)) {
      const d = Math.hypot(bob.pos.x - L.pos.x, bob.pos.z - L.pos.z);
      this.farBob = d > (this.farBob ? 16 : 22);
      if (this.farBob) how += `<span class="call">${kc('T')}<b>×3</b>${IC.bob}</span>`;
    }
    const key = how ? m!.id + '|' + how : '';
    if (key === this.guideKey) return;
    const changed = !!key && this.guideKey.split('|')[0] !== m!.id;
    this.guideKey = key;
    this.guide.classList.toggle('on', !!key);
    if (!key) return;
    this.guide.style.setProperty('--gc', missionColor(i));
    this.guide.innerHTML = `${this.arrow(i, 22).replace('<svg', '<svg class="arr"')}<span class="nx">${how}</span>`;
    this.guide.title = this.mText(m!).replace(/<[^>]+>/g, '');
    if (changed) { this.guide.classList.remove('pop'); void this.guide.offsetWidth; this.guide.classList.add('pop'); }
  }

  /** Waypoints: where the thing you hold goes (a prank's place, the stash), Bob's porch when you're muddy for that prank. */
  private renderMark(camera: THREE.Camera) {
    const L = this.game.local;
    const list: { at: THREE.Vector3; label: string; mission: boolean; color: string }[] = [];
    const col = (id: MissionId) => missionColor(this.missions.findIndex((m) => m.id === id));
    if (this.phase !== 'end' && L && !L.out && !L.cage) {
      const tg = this.targetFor(L.held);
      if (tg && tg.where !== 'bob') list.push({ at: this.wherePos(tg.where, this.wp[0]), label: IC[WHERE_IC[tg.where]], mission: true, color: col(tg.id) });
      if (this.wants('mudPorch') && L.muddy > 0 && !tg) list.push({ at: this.wherePos('porch', this.wp[0]), label: IC.house, mission: true, color: col('mudPorch') });
      if ((this.carrying() && tg?.where !== 'stash') || (this.phase === 'escape' && !this.inStash(L.pos)) || tg?.where === 'stash')
        list.push({ at: this.wp[1].copy(this.stash), label: IC.stash, mission: false, color: MISSION_COLORS[0] });
    }
    let px = -1e9, py = -1e9;
    [this.mark, this.mark2].forEach((el, i) => {
      const m = list[i];
      el.style.opacity = m ? '1' : '0';
      if (!m) return;
      v1.copy(m.at).setY(m.at.y + 3).project(camera);
      const W = innerWidth, H = innerHeight;
      let x = (v1.x * 0.5 + 0.5) * W, y = (-v1.y * 0.5 + 0.5) * H;
      if (v1.z > 1) { x = W - x; y = H - 130; }
      x = Math.min(W - 60, Math.max(60, x)); y = Math.min(H - 130, Math.max(110, y));   // clear of the ability rings / Bob's chip
      if (Math.abs(x - px) < 150 && Math.abs(y - py) < 46) y = py - 48;   // two waypoints the same way: stack them
      px = x; py = y;
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.classList.toggle('mission', m.mission);
      el.style.color = m.color;
      const d = Math.hypot(L.pos.x - m.at.x, L.pos.z - m.at.z);
      const html = `${m.label}<b>${arrowSvg(m.color, 26)}</b>${Math.round(d)} m`;
      if (el.innerHTML !== html) el.innerHTML = html;
    });
  }
  private wp = [new THREE.Vector3(), new THREE.Vector3()];
  private lvUp = 0;

  private renderResults() {
    if (this.phase !== 'end') { if (this.resNo !== -1) { this.res.style.display = 'none'; this.resNo = -1; } return; }
    if (this.resNo === this.no) return;
    this.resNo = this.no;
    const earned = this.myCoins(), lv0 = level();
    if (this.paid !== this.no) {
      this.paid = this.no; SETTINGS.coins += earned; SETTINGS.xp += earned;
      saveSettings(); this.lvUp = level() > lv0 ? level() : 0;
      // story: the host's save (solo: mine) keeps the stage won (the next one unlocks), its stars and who played
      const st = stageOf(farmId());
      if (st && G.net !== 'client') {
        const names = online.room ? [...online.peers.values()].sort((a, b) => a.slot - b.slot).map((p) => p.name) : [profile.name];
        recordStage(st, this.won, this.stars(), names);
      }
    }
    const lv = level(), shoe = this.myGadget() === 'horseshoe' && earned > 0;
    const stars = this.stars();
    const can = G.net !== 'client';
    // story stage won → straight on to the next one (in a room: everyone reloads into it, back in the room)
    const sn = stageOf(farmId()), next = this.won && sn && sn < STORY.length ? STORY[sn] : null;
    const li = this.missions.map((x) => {
      const txt = this.mText(x);
      return `<li class="${x.done ? 'ok' : 'no'}"><i>${x.done ? '✔' : '✘'}</i>${txt}${x.req ? '' : ` <em>${t('m.bonus')}</em>`}</li>`;
    }).join('');
    this.res.innerHTML = `<div class="panel"><h1 class="${this.won ? '' : 'lose'}">${t(this.won ? 'r.win' : 'r.lose')}</h1>` +
      `<div class="why">${t(('r.why.' + (this.reason || 'time')) as Key)}</div>` + this.modLine() +
      `<div class="stars">${[0, 1, 2].map((i) => (i < stars ? '<b>★</b>' : '★')).join('')}</div><ul${this.missions.length > 9 ? ' class="many"' : ''}>${li}</ul>` +
      `<div class="sum">${t('r.loot')}: <b><i class="coin"></i>${this.banked}</b> · ${t('r.coins')}: <b><i class="coin"></i>${earned}</b></div>` +
      (shoe ? `<div class="tot shoe">${t('r.horseshoe')}</div>` : '') +
      `<div class="tot">${t('r.total', { n: SETTINGS.coins })}</div>` +
      `<div class="lvl${this.lvUp ? ' up' : ''}"><b>${this.lvUp ? t('r.levelUp', { n: lv }) : t('shop.level', { n: lv })}</b><div class="xp"><div style="width:${Math.round(levelProgress() * 100)}%"></div></div></div>` +
      `<div class="btns">${can && next ? `<button class="chip big icn" data-r="next">${t('r.next')}${ui('play', 28)}</button>` : ''}${can ? `<button class="chip icn" data-r="again">${ui('retry', 22)}${t('r.again')}</button>` : `<span class="tot">${t('r.wait')}</span>`}<button class="chip icn" data-r="menu">${ui('home', 22)}${t('r.menu')}</button></div></div>`;
    this.res.style.display = 'flex';
    document.exitPointerLock?.();
    this.res.querySelector('[data-r=again]')?.addEventListener('click', () => this.game.restartRound());
    this.res.querySelector('[data-r=next]')?.addEventListener('click', () => {
      if (!next) return;
      if (G.net === 'host') online.setRoom({ farm: next, save: saveLabel() });
      else { SETTINGS.farm = next; saveSettings(); gotoFarm(next); }   // (s40: in place — back on the stage of the next farm)
    });
    // 🏠: solo = the lobby; the host = everyone back to the room's lobby together (s26); a player = leaves the room
    this.res.querySelector('[data-r=menu]')?.addEventListener('click', () => {
      if (G.net === 'host' && online.room) { online.regroup(true); return; }
      if (G.net === 'client' && this.game.menu.onLeave) { this.game.menu.onLeave(); return; }   // (a player: out of the room, in place when it can)
      if (G.net === 'solo' && this.game.onToStage) { this.game.onToStage(); return; }   // (s40: solo = back on the stage in place)
      location.href = G.net === 'solo' ? location.pathname : location.pathname + '?lobby=1';
    });
  }
}

function el(tag: string, id: string, cls = '') { const e = document.createElement(tag); e.id = id; if (cls) e.className = cls; return e; }
/** Missions that wait for Bob's break somewhere (he must come to it, at its own time): one a round at most. */
export const TIMED = new Set<MissionId>(['looLock', 'looTip', 'hammockFlip', 'mudFace', 'coldShower', 'towelSteal', 'chairPull',
  'lunchSteal', 'lunchSpike', 'hangUp', 'coffeeSpike', 'bedTumble']);
/** `pick` that keeps the round to one TIMED mission (counting the ones already in `have`). */
function pickCapped(arr: MissionId[], n: number, have: MissionId[]): MissionId[] {
  let timed = have.some((m) => TIMED.has(m));
  const out: MissionId[] = [];
  for (const m of pick(arr, arr.length)) {
    if (out.length >= n) break;
    if (TIMED.has(m)) { if (timed) continue; timed = true; }
    out.push(m);
  }
  return out;
}
function pick<T>(arr: T[], n: number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
