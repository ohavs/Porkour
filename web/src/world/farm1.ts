import * as THREE from 'three';
import { V3 } from '../core/util';
import { Terrain, type Rect } from './terrain';
import { DecorAnimal } from './animals';
import { Cage } from './cage';
import type { Chore } from '../farmer/farmer';
import type { DayNight } from './daynight';
import { buildDecor } from './decor';
import { buildHideouts } from './hideouts';
import { buildLandmarks } from './landmarks';
import { farmKit, type FarmBuild, type FarmDef } from './farmKit';
import type { MissionId } from '../game/round';
import { Weed } from './weed';
import { Brew } from './brew';
import { V3 as V } from '../core/util';

/**
 * Farm 1 — Bob's family farm. North = −z. Everything placed from code (art-agnostic: missing models → magenta box).
 * Layout: sty (start, east) · big barn (centre) · farmhouse (north-west) · garage (west) · chicken pen · cow pasture ·
 * vegetable garden · orchard · windmills · hay shed · well. Farm fence all around, hills + forest outside.
 */
export const FARM: Rect = { x0: -64, x1: 64, z0: -110, z1: 20 };
/**
 * (s45) Farm 1's own shape: a brook comes in through the east hedge, runs down past the wheat into the duck pond and out
 * through the south-east corner (a plank footbridge + stepping stones over to the bushes behind it = a corner Bob only
 * wades into); the big windmill on a knoll, a lone oak on a knoll in the west meadow; rolling hills outside.
 */
const BROOK_IN: [number, number][] = [[78, -56], [66, -48.5], [61.2, -42], [60.2, -33], [60.4, -24], [60.2, -16], [58.4, -10.2], [55.6, -5.9], [52.6, -3.4]];
const BROOK_OUT: [number, number][] = [[52.4, 0.6], [54.6, 5], [55.4, 10], [55, 15], [54.4, 21], [54, 32]];
const KNOLLS = [{ x: 48, z: -37, r: 10, h: 2.4, flat: 4 }, { x: -56.5, z: -21, r: 7.5, h: 1.6, flat: 2.2 }];


/**
 * Bob's day on farm 1. Day chores loop in order (05:30–20:00), evening = flashlight patrol (20:00–22:30),
 * night = bed (he sleeps in the house until dawn). Stand points are snapped to walkable cells.
 */
const CHORES: Chore[] = [
  { id: 'pigs', at: [26, 0.5], look: [26, 4], anim: 'pour', dur: 12, view: 'busy' },
  { id: 'chickens', at: [21, -22.5], look: [24, -26], anim: 'feed', dur: 18, view: 'busy' },
  { id: 'mow', at: [0, 0], look: [0, 0], anim: 'ride', dur: 55, view: 'busy' },
  { id: 'cows', at: [20.7, -59], look: [30, -59], anim: 'lean', dur: 14, view: 'normal' },
  { id: 'laundry', at: [-31.5, -27.2], look: [-31.5, -28.6], anim: 'laundry', dur: 14, view: 'busy' },
  { id: 'nap', at: [38, -81], look: [38, -74], anim: 'nap', dur: 28, view: 'nap' },
  { id: 'garden', at: [-36, -58.5], look: [-41, -58.5], anim: 'water', dur: 20, view: 'busy' },
  { id: 'paper', at: [-15.3, -29.2], look: [-12, -22], anim: 'read', dur: 30, view: 'paper' },
  { id: 'coffee', at: [-4.5, -30.5], look: [0, -20], anim: 'coffee', dur: 18, view: 'busy' },
  { id: 'wood', at: [-40.4, 10.4], look: [-40.4, 9], anim: 'chop', dur: 18, view: 'busy' },
  { id: 'tractor', at: [6.8, 6.6], look: [9, 9], anim: 'fix', dur: 16, view: 'busy' },
  // evening: flashlight round
  { id: 'patrol', at: [20, 0], look: [30, 6], anim: 'look', dur: 5, view: 'flashlight', phase: 'evening' },
  { id: 'patrol', at: [12, -24], look: [22, -26], anim: 'look', dur: 5, view: 'flashlight', phase: 'evening' },
  { id: 'patrol', at: [6, -58], look: [26, -62], anim: 'look', dur: 5, view: 'flashlight', phase: 'evening' },
  { id: 'patrol', at: [-28, -52], look: [-40, -58], anim: 'look', dur: 5, view: 'flashlight', phase: 'evening' },
  { id: 'patrol', at: [-6, -18], look: [-8, -35], anim: 'look', dur: 5, view: 'flashlight', phase: 'evening' },
  // night
  { id: 'bed', at: [-17.6, -33.4], look: [-24, -40], anim: 'idle', dur: 1, view: 'normal', phase: 'night' },
];

/** Pranks that work on farm 1 (every place / thing they need is here). */
const MISSIONS: MissionId[] = ['knockBob', 'staggerBob', 'fartBob', 'mugPond', 'catBath', 'lambStash', 'hensOut', 'wolfScare', 'pumpkinWell',
  'sheepOut', 'hayPond', 'loseBob', 'whackBob', 'henPond', 'smashPots', 'melonSmash', 'eggBob', 'gnomePond', 'undiesWell', 'pieSteal',
  'mudPorch', 'mazeTrophy', 'cowsOut', 'gateBreak'];

/**
 * Chain modes (farms 6 / 7) are built on Bob's family farm: his vegetable garden becomes the cannabis / wheat field,
 * the greenhouse becomes the shed (kitchen + machines), a pump by the field, a balance beam over the duck pond.
 */
export type FarmMode = 'weed' | 'beer';
export function buildFarm1(scene: THREE.Scene, mode?: FarmMode): FarmDef {
  const terrain = new Terrain(FARM);
  for (const k of KNOLLS) terrain.hill(k.x, k.z, k.r, k.h, k.flat);
  terrain.river(BROOK_IN, 2.8, 0.55); terrain.river(BROOK_OUT, 2.8, 0.55);
  terrain.outside = { base: 4, amp: 15, freq: 0.012 };   // rolling green hills all round
  // ---- ground paint (before terrain.build)
  const P = (pts: [number, number][], w = 3) => terrain.path(pts, w);
  P([[0, 26], [0, 10]], 4.5);                                  // road in from the south gate
  P([[0, 10], [-4, -12], [-14, -26], [-22, -30]], 3.5);        // barn → farmhouse
  P([[-22, -30], [-10, -46], [0, -56], [-8, -70], [-14, -76]], 3); // house → well → north barn
  P([[0, -56], [22, -56], [36, -62]], 2.6);                    // well → pasture gate
  P([[24, 6], [12, 7], [4, 8]], 2.6);                          // sty → barn
  P([[-38, 4], [-20, 6], [-6, 8]], 3);                         // garage → yard
  P([[16, -22], [8, -10], [2, 0]], 2.2);                       // chicken pen
  P([[44, -34], [36, -48], [30, -56]], 2.2);                   // windmill
  P([[-40, -52], [-24, -44], [-18, -36]], 2.2);                // garden
  P([[34, -80], [28, -66]], 2.2);                              // hay shed
  terrain.dirt({ x0: -12, x1: 12, z0: -9, z1: 12 }, 3);        // barn yard
  terrain.dirt({ x0: 24, x1: 36, z0: 3, z1: 13 }, 1.5);        // sty floor
  terrain.dirt({ x0: 16, x1: 28, z0: -30, z1: -18 }, 2);       // chicken pen
  terrain.dirt({ x0: -48, x1: -32, z0: -64, z1: -54 }, 1);     // garden soil
  terrain.dirt({ x0: -46, x1: -34, z0: -4, z1: 8 }, 2);        // garage apron
  terrain.mud(30, 8.5, 3.2, 2.4);                              // the sty wallow
  terrain.mud(9, -28, 2.2, 1.6); terrain.mud(-30, -12, 2.6, 2); terrain.mud(42, -8, 1.8, 1.5);
  terrain.mud(-6, -66, 2.4, 1.8); terrain.mud(38, -64, 2.5, 2); terrain.mud(-52, 10, 2, 1.6);

  terrain.dirt({ x0: -36, x1: -26, z0: -29, z1: -26 }, 1);          // under the laundry line
  terrain.dirt({ x0: -64, x1: -50, z0: -52, z1: -34 }, 1.5);       // sheep pen
  const POND = { x: 50, z: -2, r: 5.2 };
  // Bob's walk-in farmhouse (s26; was the closed Silo_House): the ground under it is flattened first
  const HOUSE = { x: -23, z: -42, yaw: 0.25, style: 'classic' as const };
  terrain.pad(HOUSE.x, HOUSE.z, HOUSE.yaw, 14, 17, 3);
  P([[-22, -30], [-21.4, -35]], 3);                            // the path up to the stoop

  const build = (t: Terrain, daynight: DayNight): FarmBuild => {
    const garden = { x0: -50, x1: -30, z0: -66, z1: -52 };
    const F = FARM;
    const out: FarmBuild = {
      props: [], critters: [], decor: [], spinners: [], updaters: [], statics: [], pigSpawns: [],
      cage: new Cage(scene, V3(-8, t.height(-8, -35), -35), 0), chores: CHORES,
      farmerSpawn: V3(-4, t.height(-4, -28), -28),
      zones: { garden: [garden], lawn: { x0: -28, x1: -12, z0: -25, z1: -14 }, door: V3(-17.6, t.height(-17.6, -33.4), -33.4), mowerAt: V3(-31, t.height(-31, -16), -16),
        roadGate: V3(0, t.height(0, 16.5), 16.5) },
      inWater: (x, z) => Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.3,
      gates: [],
      places: {
        pond: POND, well: { x: 0, z: -56 },
        coop: { x0: 16, x1: 30, z0: -32, z1: -18 }, sheepPen: { x0: -63, x1: -50, z0: -52, z1: -34 }, pasture: { x0: 22, x1: 52, z0: -76, z1: -50 },
        stash: V3(30, t.height(30, 7.5), 7.5), roadGate: V3(0, t.height(0, 16.5), 16.5), dogPatrol: { x: 0, z: -40, r: 46 },
        tp: [['sty', 30, 6], ['cage', -6.5, -33.5], ['house', -16.6, -31.4], ['barn', 0, 8], ['pasture', 30, -62], ['garden', -24, -54], ['wheat', 46, -22],
          ['maze', 47.9, -93.6], ['sunflowers', 21, -95.5], ['junkyard', -50, 5], ['greenhouse', -37, -77]],
      },
      missions: mode ? MISSIONS.filter((m) => !['pumpkinWell', 'melonSmash', 'smashPots'].includes(m)) : MISSIONS,
    };
    t.noGrass({ x0: -11, x1: -2, z0: -38, z1: -32 });
    const kit = farmKit(scene, t, out, F, 2026);
    const { rng, blocked, y, building, decor, fence, pen, prop, critter, spinner, forest, tree } = kit;

    // ---------------------------------------------------------------- buildings
    building('farm/BigBarn', 0, -2, 13);
    kit.farmhouse(HOUSE, daynight);
    building('farm/SmallBarn', -40, -6, 7.5, Math.PI / 2);
    building('farm/Silo', 14, -9, 15);
    building('farm/Barn', -16, -86, 9, Math.PI);
    building('farm/ChickenCoop', 25, -27, 3.4, -Math.PI / 2);
    spinner(building('farm/Windmill', 48, -36, 17, -0.5), 'Windmill_Blades', 0.6);
    spinner(building('farm/TowerWindmill', -48, -94, 15, 0.4), 'TowerWindmill_Blades', 0.9);
    building('farm/WaterTower', -46, -24, 12);
    building('farm/Well', 0, -56, 3.2);
    building('farm/OpenBarn', 36, -86, 6.5, Math.PI);
    // sty shelter
    building('farm/ChickenCoop', 34.5, 11.2, 2.8, Math.PI); // the pigs' hut

    blocked.push({ x0: -12, x1: -1, z0: -39, z1: -28 });               // cage + grill + Bob's coffee spot
    // ---------------------------------------------------------------- pens & fences
    pen({ x0: 24, x1: 37, z0: 2, z1: 14 }, 'w', 2.6, undefined, 'sty', { lockable: false, start: 'free' });   // sty
    pen({ x0: 16, x1: 30, z0: -32, z1: -18 }, 's', 2.4, undefined, 'chickens');                              // chickens
    pen({ x0: 22, x1: 52, z0: -76, z1: -50 }, 'w', 3.5, 'kenney/fence_planks', 'pasture');                   // pasture
    pen(garden, 'e', 2.4, undefined, 'garden');                                                                // garden
    pen({ x0: -63, x1: -50, z0: -52, z1: -34 }, 'e', 2.6, 'kenney/fence_planks', 'sheep');                   // sheep
    kit.outerFence();

    // ---------------------------------------------------------------- garden rows (the chain modes grow their crop here)
    for (let i = 0; i < (mode ? 0 : 6); i++) {
      const z = -63.5 + i * 2.1;
      for (let x = -48; x < -32; x += 2) {
        decor('kenney/crops_dirtRow', x + 1, z, { scale: 2, yaw: Math.PI / 2 });
        // Quaternius Ultimate Crops (carrot / beet roots sit in the soil)
        const [crop, sc, sink] = ([['crops/Carrot_4', 1.5, 0.9], ['crops/Lettuce_4', 1.2, 0.04], ['crops/Tomato_4', 1.5, 0],
          ['crops/Beet_4', 1.5, 0.45], ['crops/BushBerries_4', 0.85, 0], ['crops/Watermelon_4', 1.15, 0.22]] as const)[i];
        decor(crop, x + 1 + rng.range(-0.15, 0.15), z, { scale: sc, sink, yaw: rng.range(0, 6.28) });
      }
    }
    // corn field
    for (let x = -60; x < -36; x += 1.6) for (let z = -104; z < -94; z += 1.6)
      if (Math.hypot(x - -48, z - -99) > 1.8) decor('kenney/crops_cornStageD', x + rng.range(-0.2, 0.2), z + rng.range(-0.2, 0.2), { scale: 2.6, yaw: rng.range(0, 6) });
    t.noGrass({ x0: -61, x1: -36, z0: -105, z1: -93 });

    // ---------------------------------------------------------------- yard dressing (static)
    decor('kenney/tractor', 9, 9, { height: 2.6, yaw: -2.2, collide: 'box' });
    decor('kenney/truckFlat', -10, -46, { height: 2.4, yaw: 0.3, collide: 'box' });
    decor('kenney/cart', -9, 4, { height: 1.6, yaw: 0.6, collide: 'box' });
    decor('kit/Prop_Wagon', 18, 0, { height: 1.8, yaw: 1.2, collide: 'box' });
    decor('kenney/log_stackLarge', -36, 4, { height: 1.4, yaw: 1.57, collide: 'box' });
    decor('kenney/stall', -30, -36, { height: 2.6, yaw: 0.3, collide: 'box' });
    decor('kenney/sign', 3, 17, { height: 1.4, yaw: 0 });
    for (let i = 0; i < 4; i++) decor('kenney/stump_round', -42 + i * 1.6, 9 + rng.range(-0.3, 0.3), { height: 0.5, collide: 'box' });
    // trough in the sty
    decor('kit/Prop_Crate', 26, 4, { height: 0.5, scale: undefined, collide: 'box', yaw: 0 });

    // ---------------------------------------------------------------- loose props
    for (const [x, z] of [[-6, 9], [-7, 10.5], [6, 9.5], [-8, -12]] as const) prop('crate', x, z);
    prop('crate', -6.5, 9.8, 0.2, 0.85);
    for (const [x, z] of [[7, -11], [8.2, -11.4], [-34, -2], [-34.5, -0.8], [46, -42]] as const) prop('barrel', x, z, 0);
    for (const [x, z] of [[-30, -50], [-31.5, -49], [-33, -50.5], [-28, -48], [-46, -50]] as const) prop('pumpkin', x, z);
    for (const [x, z] of [[-36, -50], [-38, -49.4]] as const) prop('melon', x, z);
    prop('veggieCrate', -26, -34.5); prop('potatoCrate', -28, -34); prop('tomatoCrate', -31, -34.2); prop('cheese', -21, -33);
    prop('ham', -29.5, -35.2, 0, 1.2);
    prop('pot', -18, -33); prop('mug', -2.6, -31.8);
    for (const [x, z] of [[-39, 6], [-40.5, 7], [-38, 7.6]] as const) prop('log', x, z);
    prop('wheel', -12, 6, 0.4);
    prop('sword', 36, -84); prop('axe', -38.6, 9.4, 0.3, 0.55);   // the axe lies on the chopping stumps
    // valuables (M5 loot): Bob's porch, the picnic table, the BBQ, the barn, the garage, the garden
    prop('chest', -14.2, -30.4, 2.4); prop('chalice', -15.6, -30.0); prop('necklace', -12.8, -31.6);
    prop('safe', -20.6, -31.2, 0.25);   // heavy loot: two pigs drag it (or one full of spinach)
    prop('tv', -13.2, -26.8, -2.3);     // Bob's porch TV (faces his rocker) — the screen cracks if it's dropped / hit
    prop('clock', -23.2, -31.6, 0.25);  // the grandfather clock (BONG every full hour, wherever it is)
    prop('phone', 8.1, -47.4, 0.3, 0.84); prop('radio', 9.35, -47.8, 0.3, 0.84);
    prop('crown', -39.9, -45.3, 0.6);
    prop('gold', -10.8, -49.5, 0.3);
    prop('gasCan', 7.6, 11.6); prop('propane', -2.6, -29.6, 0); prop('pan', -4.2, -29.2);
    prop('firstAid', 4.5, 7.2); prop('backpack', -3.5, 7.4);
    prop('shovel', -23.8, -59.5, 1.2); prop('trashcan', -13.2, -26.8, 0);
    // bones for the guard dog: by the trash can, in the junk by the garage, at the barn
    prop('bone', -12.2, -25.9); prop('bone', -40, 4.4); prop('bone', 4.4, 6.2); prop('bone', 24, -40);
    // pranks: the pie on the picnic table, Bob's undies (fell off the laundry line), a garden gnome, eggs by the coop,
    // flower pots on the porch, more melons by the garden
    prop('pie', 8.79, -47.59, 0, 0.84);
    prop('undies', -29.4, -27.4, 0.4);
    prop('gnome', -28.6, -55.4, 2.2);
    prop('bigPumpkin', -48.6, -65.2); prop('bigPumpkin', -31.4, -65.3);   // prize pumpkins behind the garden gate
    for (const [i, [x, z]] of ([[18.9, -20.6], [19.25, -20.75], [19.05, -21.0], [28.2, -29.3], [28.5, -29.0], [19.25, -20.3], [27.9, -29.0], [28.5, -29.6]] as const).entries()) prop('egg', x, z, i < 5 ? rng.range(0, 6) : i * 1.7);   // (s53: 3 more, no rng: the farm's layout stays)
    for (const [x, z] of [[-15.9, -31.6], [-16.6, -31.9], [-12.2, -32.6]] as const) prop('flowerPot', x, z, 0);
    for (const [x, z] of [[-34.4, -50.6], [-40.2, -50.8], [-29.4, -60.2]] as const) prop('melon', x, z);
    for (let i = 0; i < 4; i++) prop('crate', 34 + (i % 2) * 1.05, -84 + Math.floor(i / 2) * 1.05, 0);

    // ---------------------------------------------------------------- animals
    const coop = V3(22.5, y(22.5, -27), -27);
    for (let i = 0; i < 6; i++) critter('hen', rng.range(18, 28), rng.range(-30, -20), 4.5);
    for (let i = 0; i < 4; i++) critter('chick', rng.range(19, 27), rng.range(-29, -21), 3);
    critter('rooster', 21, -24, 6);                                  // crows when it sees a pig up to no good
    for (const c of out.critters) c.roost = coop;
    for (let i = 0; i < 3; i++) critter('cow', rng.range(28, 46), rng.range(-70, -56), 9);
    critter('horse', 40, -62, 8); critter('horse2', 33, -67, 8); critter('donkey', 46, -57, 5);
    for (let i = 0; i < 5; i++) critter('sheep', rng.range(-60, -52), rng.range(-50, -36), 5);
    critter('alpaca', -56, -40, 4);
    critter('dog', -16, -30, 5);
    // turkeys guard Bob's garden (chain modes: the yard by the house — the field / shed / pump are busy work spots)
    for (const [x, z] of (mode ? [[-6, -22], [-9, -20], [-4, -19]] : [[-25.5, -56], [-26.5, -60], [-25, -63]]) as [number, number][]) critter('turkey', x, z, 4.5);
    critter('cat', -4, 6, 6); critter('cat', -20, -36, 4);
    critter('bunny', -40, -58, 6); critter('bunny', -36, -61, 6); critter('bunny', 12, -76, 5);
    for (let i = 0; i < 3; i++) critter('duck', POND.x + rng.range(-3, 3), POND.z + rng.range(-3, 3), 3.5);
    for (let i = 0; i < 3; i++) out.decor.push(new DecorAnimal(scene, 'hen', V3(31 + i * 0.7, 3.3, -84.5), 0.3));

    // ---------------------------------------------------------------- pigs start in the sty
    out.pigSpawns.push(V3(28, y(28, 5) + 0.5, 5), V3(33, y(33, 5) + 0.5, 5), V3(27, y(27, 12) + 0.5, 12), V3(31, y(31, 12.5) + 0.5, 12.5));

    // ---------------------------------------------------------------- more life: lamps, pond, laundry, scarecrow, bees…
    buildDecor({ scene, t, rng, out, daynight, decor, prop, blocked, POND, F });

    // ---------------------------------------------------------------- nature (cartoon, instanced)
    // hiding spots: big bushes, wheat + corn, bale stacks, log piles, crates…
    buildHideouts({ scene, t, rng, out, blocked, forest, decor });
    // bigger places: hedge maze, sunflower field, junkyard, greenhouse
    buildLandmarks({ scene, t, rng, out, blocked, decor, prop }, mode ? { greenhouse: false } : {});
    // ---------------------------------------------------------------- chain modes: the field, the shed, the pump, the beam
    const shed: [number, number, number] = [-43, -77, Math.PI / 2];
    const beam: [THREE.Vector3, THREE.Vector3] = [V(50, 0, -8.6), V(50, 0, 4.6)];
    if (mode) out.places.tp.push(['shed', -36.5, -77], ['field', -27.5, -57], ['beam', 50, -17.5]);
    if (mode === 'weed') out.chain = new Weed(scene, out.props, kit, { field: garden, shed, pump: [-27.4, -64.5], beam, barrow: [-27, -61.5] });
    if (mode === 'beer') out.chain = new Brew(scene, out.props, kit, { field: garden, shed, pump: [-35.5, -70.5], beam, floor: [-25.5, -68.5], table: [-23.5, -76, 0.3] });
    kit.hedgeRing();
    kit.surroundings();
    // the brook (s45): a plank footbridge from the pond's meadow over to the south-east corner, stepping stones further down,
    // the lone oak on the west knoll
    kit.water.walkway([[51.2, 8.2], [59, 8.6]], { w: 2.2, arch: 0.45, rails: true });
    kit.water.steppingStones([52.4, 17.4], [57.6, 17], 4);
    tree('oak', KNOLLS[1].x, KNOLLS[1].z, 1.7, true);
    out.places.tp.push(['brook', 56, 8.4], ['knoll', 48, -31]);
    // orchard + shade trees inside
    for (let x = 4; x <= 18; x += 4.6) for (let z = -84; z <= -70; z += 4.6) tree('apple', x + rng.range(-0.5, 0.5), z + rng.range(-0.5, 0.5), rng.range(1, 1.15), true);
    kit.scatter();
    // hay bales (rollable!)
    for (const [x, z] of [[30, -78], [32, -79.5], [40, -80], [-4, -14], [-2.5, -15.2], [12, 14], [-30, 0], [38, -10]] as const) prop('hay', x, z);
    return kit.finish();
  };
  return { bounds: FARM, terrain, build };
}
