import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { staticBox } from '../core/physics';
import { G } from '../game/ctx';
import { toonMat } from '../render/toon';
import { HOUSE, type Farmhouse } from './farmhouse';
import { crank, type Handle } from './hands';
import { PROPS, type Prop } from './props';
import type { Pig } from '../pig/pig';
import type { BobJob } from '../farmer/farmer';
import type { Loop } from '../core/audio';

/**
 * Bob's shower (s32, user: "more interior pieces — a shower, a mirror; Bob uses the bathroom in the morning"). In the
 * farmhouse bathroom's corner by the door: a tiled tray, a glass side, a striped curtain on a rail, a shower head. A
 * water heater stands outside the back wall with a red valve wheel; his towel lies folded on the washing machine; a
 * mirror hangs over the sink (a real reflection while you're close — see your outfit).
 * Pigs: RMB at the shower = water on / off; a pig under the running water gets its mud washed off.
 * Bob: his morning shower when the round starts and an evening wash (~19:00): ~26 s behind the closed curtain (blind;
 * over the water he hears only ≤ 6 m). Pranks: turn the heater's wheel while he's in = ice-cold water (`coldShower`:
 * he yelps and bursts out shivering, then hunts round the back); take his towel (`towelSteal`: he steps out dripping,
 * no towel — he searches the bathroom). He turns the wheel back when he sees it (a job). Host logic; synced entity.
 */
export const SHOWER = { time: 26, hear: 6, coldTurn: Math.PI * 2 * 1.1, eveHour: 18.5, eveSpread: 0.7, fixTime: 3, notice: 12, towelHome: 2.2 };

/** His towel (folded, striped): light enough to pocket. */
function makeTowel() {
  const g = new THREE.Group(), cream = toonMat(0xf3ead8), stripe = toonMat(0x4f8fd6);
  const b = (sx: number, sy: number, sz: number, m: THREE.Material, y: number, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(0, y, z); o.castShadow = true; g.add(o); };
  b(0.4, 0.07, 0.28, cream, 0.035);
  b(0.402, 0.072, 0.03, stripe, 0.035, 0.08); b(0.402, 0.072, 0.03, stripe, 0.035, -0.08);
  b(0.36, 0.03, 0.26, cream, 0.085);
  return g;
}
PROPS.towel = { make: makeTowel, mass: 0.6, sound: 'thud', label: 'item.towel', value: 5, id: 'towel', bounce: 0.05 };

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();

export class Shower {
  /** The glass side (world centre + yaw): game.ts stamps it into Bob's nav grid (he used to walk into it). */
  glassAt = new THREE.Vector3(); glassYaw = 0;
  /** Water running / the curtain (0 open .. 1 closed) / Bob inside / the heater's wheel (0 hot .. 1 cold). */
  on = false; curtain = 0; bobIn = false; cold = 0;
  /** Where Bob (or a pig) stands to step in: in front of the curtain; the middle of the tray (world, on the floor). */
  standAt = new THREE.Vector3(); inside = new THREE.Vector3();
  /** The heater's wheel (world) + the side of the house it's on (Bob searches there after an icy shower). */
  valveAt = new THREE.Vector3(); back = new THREE.Vector3();
  towel: Prop | null = null; private towelHome = new THREE.Vector3();
  private valve: Handle; private wheel = new THREE.Group();
  private curtainMesh: THREE.Mesh; private water: THREE.Mesh; private waterMat: THREE.MeshBasicMaterial;
  private loop: Loop | null = null; private steamT = 0;
  private mirror: Reflector | null = null; private mirrorFlat: THREE.Mesh; private mirrorAt = new THREE.Vector3();
  /** Seconds a pig has stood under the running water (the mud comes off after a moment). */
  private soak = new Map<Pig, number>();

  constructor(private house: Farmhouse, props: Prop[]) {
    const R = house.root, IT = HOUSE.IT, T = HOUSE.T;
    const x0 = HOUSE.bathX + IT / 2, x1 = x0 + 1.0, z1 = HOUSE.backZ - IT / 2, z0 = z1 - 1.05, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const tile = toonMat(0xeaf4f2), trim = toonMat(0x5fb3c9), chrome = toonMat(0xc9d3da), red = toonMat(0xd8402f), dark = toonMat(0x3a3f45);
    const box = (sx: number, sy: number, sz: number, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = R) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
    };
    // the tray (a low step), the glass side toward the back, a rail and the curtain on the open side
    box(1.0, 0.06, 1.05, tile, cx, 0.03, cz); box(1.02, 0.07, 0.04, trim, cx, 0.035, z0); box(0.04, 0.07, 1.05, trim, x1, 0.035, cz);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.95, 0.03), new THREE.MeshBasicMaterial({ color: 0xbfe6f0, transparent: true, opacity: 0.28, depthWrite: false }));
    glass.position.set(cx, 1.0, z0); R.add(glass);
    box(1.0, 0.04, 0.05, chrome, cx, 1.98, z0);
    box(0.03, 0.03, 1.05, chrome, x1, 2.02, cz);
    const stripes = document.createElement('canvas'); stripes.width = 64; stripes.height = 8;
    { const c = stripes.getContext('2d')!; for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#ff7aa8'; c.fillRect(i * 8, 0, 8, 8); } }
    const tex = new THREE.CanvasTexture(stripes); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(3, 1);
    const cg = new THREE.PlaneGeometry(1.05, 1.75, 12, 1);
    { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 22) * 0.035); cg.computeVertexNormals(); cg.translate(1.05 / 2, 0, 0); }
    this.curtainMesh = new THREE.Mesh(cg, toonMat(0xffffff, { map: tex, side: THREE.DoubleSide }));
    this.curtainMesh.position.set(x1, 1.1, z0); this.curtainMesh.rotation.y = -Math.PI / 2; this.curtainMesh.castShadow = true; R.add(this.curtainMesh);
    // the shower head on its pipe (the wall by the bedroom), the water when it runs
    box(0.04, 1.2, 0.04, chrome, x0 + 0.05, 1.45, cz); box(0.32, 0.04, 0.04, chrome, x0 + 0.2, 2.05, cz);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.05, 0.06, 14), chrome); head.position.set(x0 + 0.38, 2.0, cz); head.rotation.z = 0.35; R.add(head);
    box(0.06, 0.06, 0.06, red, x0 + 0.04, 1.1, cz - 0.2); box(0.06, 0.06, 0.06, toonMat(0x3f7fe0), x0 + 0.04, 1.1, cz + 0.2);   // hot / cold taps
    this.waterMat = new THREE.MeshBasicMaterial({ color: 0xcfefff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    this.water = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 1.95, 14, 1, true), this.waterMat);
    this.water.position.set(x0 + 0.42, 1.0, cz); this.water.visible = false; R.add(this.water);
    staticBox(house.toWorld(cx, z0, v1).setY(house.y0 + 1.0), v2.set(0.5, 1.0, 0.03), house.yaw);   // (the glass is solid)
    this.glassAt = house.toWorld(cx, z0, new THREE.Vector3()); this.glassYaw = house.yaw;
    house.toWorld(x1 + 0.6, cz, this.standAt).setY(house.y0);
    house.toWorld(cx + 0.1, cz, this.inside).setY(house.y0);
    // the water heater outside the back wall (behind the bathroom), its red wheel facing out
    const hx = 2.3, hz = -house.d / 2 - 0.5;
    const hw = house.toWorld(hx, hz, v1), gy = G.terrain.height(hw.x, hw.z) - house.y0;
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.3, 18), toonMat(0xd6d0c4)); tank.position.set(hx, gy + 0.85, hz); tank.castShadow = true; R.add(tank);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), toonMat(0xd6d0c4)); cap.position.set(hx, gy + 1.5, hz); R.add(cap);
    for (const a of [0.8, 2.4, 4.0]) box(0.05, 0.25, 0.05, dark, hx + Math.cos(a) * 0.26, gy + 0.12, hz + Math.sin(a) * 0.26);
    box(0.06, 0.06, 0.45, chrome, hx, gy + 1.25, hz + 0.3); box(0.06, 0.06, 0.45, chrome, hx + 0.15, gy + 0.55, hz + 0.3);
    staticBox(house.toWorld(hx, hz, v1).setY(house.y0 + gy + 0.8), v2.set(0.36, 0.8, 0.36), house.yaw);
    this.wheel.position.set(hx, gy + 0.95, hz - 0.42); R.add(this.wheel);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 8, 18), red); this.wheel.add(rim);
    for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.025), red); s.rotation.z = (i * Math.PI) / 3; this.wheel.add(s); }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), red); knob.position.set(0.15, 0, 0.02); this.wheel.add(knob);
    box(0.05, 0.05, 0.2, chrome, hx, gy + 0.95, hz - 0.32);
    house.toWorld(hx, hz - 0.42, this.valveAt).setY(house.y0 + gy + 0.95);
    house.toWorld(hx, hz - 2.2, this.back).setY(G.terrain.height(this.back.x, this.back.z));
    const axis = new THREE.Vector3(0, 0, -1).applyAxisAngle(THREE.Object3D.DEFAULT_UP, house.yaw);
    this.valve = crank({ c: this.valveAt.clone(), axis, r: 0.15, icon: 'gear', max: 7, turn: (d, p) => this.turnValve(d, p) });
    // the mirror over the bathroom sink (right wall), a wooden frame
    const mx = house.w / 2 - T - 0.015, mz = -1.85, my = 1.6;
    box(0.03, 0.86, 0.7, toonMat(0x8a5a32), mx + 0.005, my, mz);
    this.mirrorFlat = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.76), toonMat(0xb9c8d2)); this.mirrorFlat.position.set(mx - 0.012, my, mz); this.mirrorFlat.rotation.y = -Math.PI / 2; R.add(this.mirrorFlat);
    house.toWorld(mx, mz, this.mirrorAt).setY(house.y0 + my);
    // his towel (interiors.ts put it on the washing machine)
    this.towel = props.find((p) => p.def === PROPS.towel && house.inside(p.homePos)) ?? null;
    if (this.towel) this.towelHome.copy(this.towel.homePos);
    G.uses.push({ near: (p: Pig) => this.canUse(p), icon: () => 'water' });
    G.jobs.push({ spot: (bob: { looksAt(pt: THREE.Vector3, range?: number): boolean }) => this.jobFor(bob) });
  }

  get usable() { return true; }
  /** The towel's still where he left it (on the washer, or close by). */
  get towelThere() { const t = this.towel; return !!t && !t.banked && !t.heldBy && t.obj.position.distanceTo(this.towelHome) < SHOWER.towelHome; }
  /** RMB at the shower (outside the curtain, or standing in it): the water on / off. Not while Bob's in there. */
  private canUse(p: Pig) {
    if (this.bobIn || p.out || p.held || p.handle || p.seat >= 0) return false;
    return Math.hypot(p.pos.x - this.inside.x, p.pos.z - this.inside.z) < 1.3 && Math.abs(p.pos.y - this.inside.y) < 1.2;
  }
  /** Host: a pig's RMB — the water on / off (pig.ts asks the `G.uses` spots). */
  use(p: Pig) {
    if (!this.canUse(p)) return false;
    this.on = !this.on; p.touch(v1.copy(this.inside).setY(this.inside.y + 1.1));
    G.audio.play('clunk', { pos: this.inside, vol: 0.5, pitch: 1.3 });
    return true;
  }
  private turnValve(d: number, p: Pig) {
    const was = this.cold;
    this.cold = Math.min(1, this.cold + Math.abs(d) / SHOWER.coldTurn);
    if (this.cold >= 1 && was < 1) { G.audio.play('creak', { pos: this.valveAt, vol: 0.8, pitch: 0.8 }); G.events.push({ type: 'showerCold', who: p }); }
  }
  /** Bob turns the wheel back (a job) once he notices it from close enough. */
  private jobFor(bob: { looksAt(pt: THREE.Vector3, range?: number): boolean }): BobJob | null {
    if (this.cold < 0.5 || this.bobIn || !bob.looksAt(this.valveAt, SHOWER.notice)) return null;
    return {
      at: this.valveAt.clone().add(v1.copy(this.valveAt).sub(this.back).setY(0).normalize().multiplyScalar(-0.75)).setY(this.back.y), look: this.valveAt.clone(),
      dur: SHOWER.fixTime, activity: 'bob.fixShower', still: () => this.cold >= 0.5, done: () => { this.cold = 0; this.valve.v = 0; },
    };
  }
  /** Bob steps in: the curtain closes, the water runs (hot, unless someone's been at the heater). */
  bobEnter() { this.bobIn = true; this.on = true; }
  bobLeave() { this.bobIn = false; this.on = false; }

  /** Host, every fixed step: pigs under the running water lose their mud. */
  step(dt: number) {
    for (const p of G.pigs as Pig[]) if (p.input.useP && !p.held) this.use(p);   // RMB at the shower
    if (!this.on) { this.soak.clear(); return; }
    for (const p of G.pigs as Pig[]) {
      if (p.out || Math.hypot(p.pos.x - this.inside.x, p.pos.z - this.inside.z) > 0.55 || Math.abs(p.pos.y - this.inside.y) > 1.4) { this.soak.delete(p); continue; }
      const s = (this.soak.get(p) ?? 0) + dt; this.soak.set(p, s);
      if (s > 1.2 && p.muddyUntil > G.time) { p.muddyUntil = G.time; G.events.push({ type: 'showered', who: p }); }
    }
  }
  reset() { this.on = false; this.bobIn = false; this.cold = 0; this.valve.v = 0; this.curtain = 0; this.soak.clear(); }

  /** Every frame: the curtain slides, the water + steam, the wheel turns, the mirror reflects while you're close. */
  render(dt: number) {
    const want = this.bobIn ? 1 : 0;
    this.curtain += (want - this.curtain) * Math.min(1, dt * 5);
    this.curtainMesh.scale.x = 0.18 + this.curtain * 0.82;
    this.water.visible = this.on;
    if (this.on) {
      this.waterMat.opacity = 0.32 + Math.sin(G.time * 30) * 0.06;
      this.waterMat.color.setHex(this.cold >= 1 ? 0x9fd8ff : 0xcfefff);
      if (G.time > this.steamT && this.cold < 1) {
        this.steamT = G.time + 0.45;
        G.fx.puff(v1.copy(this.inside).setY(this.inside.y + 1.9), { count: 3, color: 0xffffff, spread: 0.3, speed: 0.4, up: 0.6, life: 2.2, size: 0.9, grow: 1.6, drag: 1.5, alpha: 0.35 });
      }
    }
    const me = G.localPig as Pig | null;
    const near = !!me && me.pos.distanceTo(this.inside) < 26;
    if (this.on && near && !this.loop) this.loop = G.audio.loop('pour', { pos: this.inside, vol: 0.55, bus: 'sfx', ref: 2.5, rate: 0.85 });
    else if ((!this.on || !near) && this.loop) { this.loop.stop(0.3); this.loop = null; }
    this.wheel.rotation.z = -this.valve.v;
    this.wheel.rotation.y = 0;
    // the mirror: a live reflection only while the camera is close (one extra small render), else a plain silvery glass
    const cam = G.cam as THREE.Camera | null, close = !!cam && cam.position.distanceTo(this.mirrorAt) < 5 && this.house.inside(cam.position, -0.3);
    if (close && !this.mirror) {
      try {
        this.mirror = new Reflector(new THREE.PlaneGeometry(0.6, 0.76), { textureWidth: 256, textureHeight: 324, color: 0xc4ccd2, clipBias: 0.003 });
        this.mirror.position.copy(this.mirrorFlat.position); this.mirror.rotation.copy(this.mirrorFlat.rotation); this.mirror.position.x -= 0.002;
        this.house.root.add(this.mirror);
      } catch { this.mirror = null; }
    }
    if (this.mirror) this.mirror.visible = close;
    this.mirrorFlat.visible = !close || !this.mirror;
  }

  /** Synced: water, Bob in, the wheel. */
  netState(n: number[]) { n.push((this.on ? 1 : 0) | (this.bobIn ? 2 : 0), Math.round(this.cold * 100) / 100, Math.round(this.valve.v * 100) / 100); }
  netApply(n: number[]) {
    if (!n.length) return;
    this.on = !!(n[0] & 1); this.bobIn = !!(n[0] & 2); this.cold = n[1] ?? 0; this.valve.v = n[2] ?? 0;
  }
}
