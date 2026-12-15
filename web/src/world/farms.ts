import type * as THREE from 'three';
import { SETTINGS } from '../game/settings';
import { storyWon } from '../game/saves';
import { buildFarm1 } from './farm1';
import { buildFarm2, FARM2_MODELS } from './farm2';
import { buildFarm3, FARM3_MODELS } from './farm3';
import { buildFarm4, FARM4_MODELS } from './farm4';
import { buildFarm5, FARM5_MODELS } from './farm5';
import type { FarmDef } from './farmKit';
import { snowyForest } from './nature';
import { BOB_STYLE } from '../farmer/farmerModel';
import { GLB_ANIMALS } from './animalGlb';

/**
 * The levels (GDD "Farms"). The page builds its farm at load (`?farm=<id>` or my setting); another farm is built in
 * place (s40: `Game.switchFarm`, no reload); `reloadOnFarm` = the old way, kept for the cases that still reload.
 */
export type FarmId = 'farm1' | 'farm2' | 'farm3' | 'farm4' | 'farm5' | 'farm6' | 'farm7';
export const FARM_IDS: FarmId[] = ['farm1', 'farm2', 'farm3', 'farm4', 'farm5', 'farm6', 'farm7'];
/** The classic farms ('random' picks among these); farms 6 / 7 are the chain modes (cannabis farm, wheat & beer). */
export const CLASSIC_FARMS: FarmId[] = ['farm1', 'farm2', 'farm3', 'farm4', 'farm5'];
export const isChainFarm = (id: FarmId) => id === 'farm6' || id === 'farm7';
export const FARM_BUILDERS: Record<FarmId, (scene: THREE.Scene) => FarmDef> = { farm1: buildFarm1, farm2: buildFarm2, farm3: buildFarm3, farm4: buildFarm4, farm5: buildFarm5,
  farm6: (s) => buildFarm1(s, 'weed'), farm7: (s) => buildFarm1(s, 'beer') };

const isFarm = (x: unknown): x is FarmId => FARM_IDS.includes(x as FarmId);
let current: FarmId | null = null;

/** The farm this page plays: `?farm=` (an online room / a switch) → my setting ('random' = a new one each load). */
export function farmId(): FarmId {
  if (current) return current;
  const q = new URLSearchParams(location.search).get('farm');
  const want = isFarm(q) ? q : SETTINGS.farm;
  current = isFarm(want) ? want : randomFarm();
  return current;
}
/** 'random': one of the story stages I've unlocked. */
export function randomFarm(): FarmId {
  const open = CLASSIC_FARMS.slice(0, Math.max(1, Math.min(CLASSIC_FARMS.length, storyWon() + 1)));
  return open[Math.floor(Math.random() * open.length)];
}
/** This page plays another farm from now on (s40: switched in place, no reload). */
export function setFarm(id: FarmId) { current = id; }
const DOG0 = GLB_ANIMALS.dog;
/** What a farm's build switched on for itself (farm 5: snow on the trees, Bob's winter hat, the husky), back to the
 *  default before another farm is built in the same page. */
export function resetFarmGlobals() { snowyForest(false); BOB_STYLE.winter = false; GLB_ANIMALS.dog = DOG0; }

/** The chain modes' shed kitchen + brewing bits (KayKit Restaurant, Quaternius; CC0). */
const CHAIN_MODELS = ['kaykit/fridge_A', 'kaykit/stove_single', 'kaykit/oven', 'kaykit/kitchencounter_straight_A', 'kaykit/shelf_papertowel_decorated', 'kaykit/pot_A',
  'kaykit/bowl', 'kaykit/kitchentable_A', 'kaykit/chair_stool', 'brew/Scythe', 'brew/Bag', 'brew/Bag_Open', 'brew/Barrel', 'brew/Bucket', 'village/Cauldron', 'kenney/campfire_logs'];
/** The models only this farm needs (loaded on top of the shared ones). */
export const farmModels = (id: FarmId): string[] => (id === 'farm2' ? FARM2_MODELS : id === 'farm3' ? FARM3_MODELS : id === 'farm4' ? FARM4_MODELS : id === 'farm5' ? FARM5_MODELS
  : isChainFarm(id) ? CHAIN_MODELS : []);

export function asFarm(x: unknown): FarmId | null { return isFarm(x) ? x : x === undefined || x === '' ? null : 'farm1'; }

/** Reload the page on another farm (keeps an invite / lobby in the URL). */
/** Called just before a reload (the online layer leaves its room cleanly). */
let beforeReload: (() => void) | null = null;
export const onBeforeReload = (f: () => void) => { beforeReload = f; };
/** The game's in-place farm switch (main.ts: back on the stage, `Game.switchFarm`), once the game is up. */
let inPlace: ((id: FarmId) => void) | null = null;
export const onFarmSwitch = (f: (id: FarmId) => void) => { inPlace = f; };
/**
 * Solo (no room): on to another farm — in place (s40), the address bar following it (`?farm=`, so F5 comes back to
 * it; `random` = no farm in the address: a new pick on every load); before the game is up, the old reload.
 */
export function gotoFarm(id: FarmId, random = false) {
  if (!inPlace) { reloadOnFarm(id); return; }
  try {
    const u = new URL(location.href);
    if (random) u.searchParams.delete('farm'); else u.searchParams.set('farm', id);
    u.searchParams.delete('auto'); u.searchParams.delete('admin');
    history.replaceState(null, '', u.toString());
  } catch { /* */ }
  if (id !== farmId()) inPlace(id);
}
export function reloadOnFarm(id: FarmId, extra: Record<string, string> = {}) {
  beforeReload?.();
  const q = new URLSearchParams(location.search);
  q.set('farm', id);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  q.delete('auto');
  location.href = location.pathname + '?' + q.toString();
}

/**
 * Story mode (user: "the games are in stages: each stage another map, missions, the difficulty rising slowly"):
 * stage n = farm n (1..5), unlocked by winning the one before; the chain farms are separate modes.
 */
export const STORY: FarmId[] = ['farm1', 'farm2', 'farm3', 'farm4', 'farm5'];
export const MODES: FarmId[] = ['farm6', 'farm7'];
/** 1..5 for a story stage, 0 for a mode. */
export const stageOf = (f: FarmId) => STORY.indexOf(f) + 1;
/** How much harder a stage is: quota ×, Bob wary from the start (stage 4+). */
export const STAGE = { quota: [1, 1.1, 1.2, 1.3, 1.45], floor: [0, 0, 0, 1, 1] };
