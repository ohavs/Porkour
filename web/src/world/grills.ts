import * as THREE from 'three';
import { staticBox } from '../core/physics';
import { G } from '../game/ctx';
import { toonMat } from '../render/toon';
import type { Nav } from '../farmer/nav';
import type { Rect } from './terrain';
import { Gulag } from './gulag';

/**
 * More grills on the farm (user s35: "a fart next to the grill = a bomb that knocks Bob out longer — scatter more of
 * those grill spots on the maps, and bombs you can pick up and throw at him"). A few kettle grills with glowing coals
 * on open ground (found the same way on every machine), each one a flame for fart fireballs (world/fireball.ts), and
 * next to each one a cherry bomb lies ready (world/gadgets.ts: it comes back a while after it went off).
 */
export const GRILLS = { count: 3, prefs: [18, 34, 50] };

export interface GrillSpot { at: THREE.Vector3; bomb: THREE.Vector3 }

export function placeGrills(scene: THREE.Scene, nav: Nav, F: Rect, stash: THREE.Vector3, avoid: THREE.Vector3[], inWater: (x: number, z: number) => boolean): GrillSpot[] {
  const out: GrillSpot[] = [];
  const taken = [...avoid];
  for (let i = 0; i < GRILLS.count; i++) {
    const pref = GRILLS.prefs[i];
    const s = Gulag.findSpot(nav, F, stash, taken, inWater, { min: pref - 10, max: pref + 16, pref, half: 1.5 });
    if (!s) continue;
    taken.push(s.at);
    build(scene, s.at, s.yaw);
    const bomb = s.at.clone().add(new THREE.Vector3(Math.sin(s.yaw + 1.2) * 1.4, 0, Math.cos(s.yaw + 1.2) * 1.4));
    bomb.y = G.terrain.height(bomb.x, bomb.z);
    out.push({ at: s.at, bomb });
    const top = s.at.clone().setY(s.at.y + 0.95);
    G.flames.push({ r: 0.9, grill: true, at: (o) => o.copy(top) });
  }
  return out;
}

const M = (c: number) => toonMat(c);
function build(scene: THREE.Scene, at: THREE.Vector3, yaw: number) {
  const g = new THREE.Group(); g.position.copy(at); g.rotation.y = yaw; scene.add(g);
  const black = M(0x2a2a2e), steel = M(0x8a8f96);
  for (let k = 0; k < 3; k++) {   // three splayed legs
    const a = (k / 3) * Math.PI * 2, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 6), steel);
    leg.position.set(Math.sin(a) * 0.22, 0.38, Math.cos(a) * 0.22); leg.rotation.set(Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25); g.add(leg);
  }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), black);
  bowl.position.y = 0.86; g.add(bowl);
  const coals = new THREE.Mesh(new THREE.CircleGeometry(0.32, 16), new THREE.MeshBasicMaterial({ color: 0xff6a1a }));
  coals.rotation.x = -Math.PI / 2; coals.position.y = 0.8; g.add(coals);
  const grate = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.015, 4, 20), steel);
  grate.rotation.x = Math.PI / 2; grate.position.y = 0.87; g.add(grate);
  // the lid, propped open behind
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), black);
  lid.position.set(0, 0.98, -0.34); lid.rotation.x = -1.2; g.add(lid);
  const light = new THREE.PointLight(0xff7a2a, 1.2, 4, 2); light.position.y = 1.1; g.add(light);
  staticBox(at.clone().setY(at.y + 0.5), new THREE.Vector3(0.34, 0.5, 0.34), yaw);
  // a lazy curl of smoke now and then
  let t = Math.random() * 2;
  g.onBeforeRender = () => {
    if (G.time < t) return;
    t = G.time + 0.6 + Math.random() * 0.5;
    G.fx.puff(new THREE.Vector3(at.x, at.y + 1.05, at.z), { count: 1, color: 0xd9d9d9, spread: 0.1, speed: 0.2, up: 1.1, life: 2, size: 0.35, grow: 0.8, drag: 0.6, alpha: 0.3 });
  };
  // (onBeforeRender only fires on renderable objects: hang it on the bowl)
  bowl.onBeforeRender = g.onBeforeRender;
}
