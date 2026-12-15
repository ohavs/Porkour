import * as THREE from 'three';
import type RAPIER_T from '@dimforge/rapier3d-compat';
import { RAPIER, world, groups, L, owners } from '../core/physics';
import { G } from '../game/ctx';
import { toonMat } from '../render/toon';
import { Synced } from '../core/synced';
import { clamp, wrapAngle } from '../core/util';
import { SEATS } from './seats';
import { PROPS, Prop } from './props';
import { Gulag } from './gulag';
import type { Nav } from '../farmer/nav';
import type { Rect } from './terrain';
import type { Pig } from '../pig/pig';
import type { Farmhouse } from './farmhouse';

/**
 * Steal Bob's car (user s50): his jeep is parked by the house and locked; the key lies on the dresser in his bedroom.
 * A pig holding the key (or with it in a pocket) presses F at the jeep = unlocked. F next to it = get in (driver first).
 * Once EVERY pig is aboard the engine starts: the driver steers (WASD / stick), Q = a fart turbo, F = out. Rings float
 * over the farm — drive through them all, in order (mission `carHeist`). Bob hears the engine, runs to his old pickup
 * and gives chase: a little slower than his jeep, he rams it and shoots rock salt at it. Too many hits = the jeep is
 * wrecked: everybody flies out, it smokes; he tows it home (it's back, locked, the key on the dresser) a while later.
 * A real vehicle (Rapier's ray-cast vehicle controller: suspension, grip, engine, brakes) driven on the host; synced
 * as two bodies + numbers. Riders sit in seats (world/seats.ts `car`: no collisions while aboard).
 */
export const HEIST = {
  hp: 100, shot: 7, shotEvery: [3.5, 5.5] as [number, number], shotRange: 26, shotHit: 0.6,   // (s50 test: wrecked in ~1 min = too harsh)
  ramK: 2.6, ramMin: 3,
  fixAfter: 35, rings: 8, ringR: 2.7, ringPass: 3.4,
  /** Top speeds (m/s): his jeep, Bob's pickup (fast, not too fast — user), engine force per driven wheel, turbo kick. */
  maxV: 17, bobV: 15, engine: 1500, brake: 30, boost: 7,
  /** Bob gives up when nobody's in the jeep for … s; walking to his pickup gives up after … s. */
  giveUp: 9, walkMax: 30,
};

// ================================================================== the key (on the dresser in his bedroom)
function makeKey() {
  const g = new THREE.Group(), brass = toonMat(0xe8b830), red = toonMat(0xd23a2a);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), brass); ring.rotation.x = Math.PI / 2; ring.position.set(-0.05, 0.012, 0); g.add(ring);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.014, 0.026), brass); blade.position.set(0.04, 0.012, 0); g.add(blade);
  for (const x of [0.06, 0.08]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.014, 0.02), brass); t.position.set(x, 0.012, -0.018); g.add(t); }
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.04), red); tag.position.set(-0.12, 0.01, 0.01); tag.rotation.y = 0.3; g.add(tag);
  return g;
}
PROPS.carKey = { make: makeKey, mass: 0.3, sound: 'metal', label: 'item.carKey', value: 0, id: 'carKey', bounce: 0.2 };

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

// ================================================================== a car
/** Seat spots (chassis space): driver, front passenger, two in the back. */
const SEAT_AT: [number, number, number][] = [[-0.42, 0.18, 0.25], [0.42, 0.18, 0.25], [-0.42, 0.25, -0.95], [0.42, 0.25, -0.95]];
const WHEEL: [number, number][] = [[-0.92, 1.35], [0.92, 1.35], [-0.92, -1.35], [0.92, -1.35]];
const WR = 0.44;

export class Car {
  kind = 'car' as const;
  root = new THREE.Group();
  body: RAPIER_T.RigidBody;
  synced: Synced;
  vc: RAPIER_T.DynamicRayCastVehicleController | null = null;
  mass = 600;
  heldBy = null;
  private wheels: { steer: THREE.Group; spin: THREE.Group }[] = [];
  private spinA = 0;
  /** Synced look: steering angle, wheel spin speed, damage 0..1. */
  steer = 0; speed = 0; dmg = 0;
  home: { p: THREE.Vector3; yaw: number };
  smokeT = 0;

  constructor(scene: THREE.Scene, at: THREE.Vector3, yaw: number, color: number, pickup: boolean) {
    this.home = { p: at.clone(), yaw };
    this.build(color, pickup);
    scene.add(this.root);
    const q = q1.setFromAxisAngle(UP, yaw);
    const bd = RAPIER.RigidBodyDesc.dynamic().setTranslation(at.x, at.y + 1.1, at.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinearDamping(0.05).setAngularDamping(0.6).setCanSleep(true)
      .setAdditionalMassProperties(this.mass, { x: 0, y: -0.35, z: 0 }, { x: 1000, y: 1150, z: 520 }, { x: 0, y: 0, z: 0, w: 1 });
    this.body = world.createRigidBody(bd);
    // the chassis: a low tub + the bonnet (no mass of their own: the mass is set above)
    const cg = groups(L.PROP);
    const c1 = world.createCollider(RAPIER.ColliderDesc.cuboid(1.02, 0.42, 2.05).setTranslation(0, 0.05, 0).setDensity(0).setFriction(0.4).setCollisionGroups(cg), this.body);
    const c2 = world.createCollider(RAPIER.ColliderDesc.cuboid(0.9, 0.16, 0.7).setTranslation(0, 0.55, 1.25).setDensity(0).setFriction(0.4).setCollisionGroups(cg), this.body);
    owners.set(c1.handle, this); owners.set(c2.handle, this);
    this.synced = new Synced(this.body, this.root);
    // its wheels (host drives it; every machine builds the same)
    const vc = world.createVehicleController(this.body);
    (vc as unknown as { setIndexForwardAxis: number }).setIndexForwardAxis = 2;
    for (const [x, z] of WHEEL) {
      vc.addWheel({ x, y: -0.15, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, 0.38, WR);
      const i = vc.numWheels() - 1;
      vc.setWheelSuspensionStiffness(i, 28); vc.setWheelSuspensionCompression(i, 3.2); vc.setWheelSuspensionRelaxation(i, 2.4);
      vc.setWheelMaxSuspensionTravel(i, 0.35); vc.setWheelMaxSuspensionForce(i, 60000);
      vc.setWheelFrictionSlip(i, 2.6); vc.setWheelSideFrictionStiffness(i, 1.1);
    }
    this.vc = vc;
  }

  private build(color: number, pickup: boolean) {
    const r = this.root, M = toonMat;
    const paint = M(color), dark = M(0x2b2b30), chrome = M(0xc9ced6), seat = M(0x7a4a2a), glass = M(0xbfe6ff), tyre = M(0x222226);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, p: THREE.Object3D = r, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; p.add(o); return o;
    };
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
    // the tub (floor + sides), bonnet, wings, bumpers
    add(box(2.0, 0.22, 4.0), dark, 0, -0.28, 0);
    for (const s of [-1, 1]) add(box(0.14, 0.6, 3.9), paint, s * 0.98, 0.05, 0);
    add(box(2.0, 0.6, 0.14), paint, 0, 0.05, -1.95);
    add(box(1.9, 0.5, 1.25), paint, 0, 0.32, 1.35);                       // bonnet
    add(box(1.82, 0.08, 1.15), M(color === 0xc23b2e ? 0xa83226 : 0x2f7a3a), 0, 0.6, 1.35);   // its top stripe
    for (const s of [-1, 1]) {
      add(box(0.3, 0.18, 1.0), paint, s * 1.02, 0.32, 1.35);               // front wings over the wheels
      add(box(0.3, 0.18, 1.0), paint, s * 1.02, 0.32, -1.35);
      add(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 12), M(0xfff3b0), s * 0.62, 0.42, 2.0, r, Math.PI / 2);   // headlights
      add(new THREE.BoxGeometry(0.2, 0.12, 0.05), M(0xe0302a), s * 0.75, 0.22, -2.03);                           // tail lights
    }
    add(box(2.1, 0.16, 0.2), chrome, 0, -0.08, 2.08);                        // bumpers
    add(box(2.1, 0.16, 0.2), chrome, 0, -0.08, -2.08);
    add(box(1.5, 0.3, 0.06), dark, 0, 0.3, 2.0);                             // grille
    // windscreen (a frame + glass), the steering wheel, seats, a roll bar
    add(box(1.9, 0.07, 0.07), dark, 0, 1.08, 0.72);
    for (const s of [-1, 1]) add(box(0.07, 0.62, 0.07), dark, s * 0.92, 0.78, 0.72);
    const gl = add(box(1.78, 0.54, 0.03), glass, 0, 0.8, 0.72); (gl.material as THREE.MeshToonMaterial).transparent = true; (gl.material as THREE.MeshToonMaterial).opacity = 0.35;
    const wheelT = add(new THREE.TorusGeometry(0.2, 0.035, 6, 16), dark, -0.42, 0.68, 0.55, r, -0.9); void wheelT;
    for (const [x, , z] of SEAT_AT) { add(box(0.62, 0.16, 0.6), seat, x, 0.0, z); add(box(0.62, 0.62, 0.14), seat, x, 0.32, z - 0.34, r, -0.15); }
    const bar = new THREE.TorusGeometry(0.88, 0.06, 6, 18, Math.PI);
    add(bar, chrome, 0, 0.35, -0.35);
    if (pickup) {   // Bob's old pickup: a crate + a sack in the back, a spare wheel on the tailgate
      add(box(0.7, 0.5, 0.6), M(0x9a6a3a), 0.4, 0.25, -1.45);
      add(new THREE.SphereGeometry(0.32, 10, 8), M(0xc8b27a), -0.45, 0.15, -1.5);
    }
    add(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 14), tyre, 0, 0.32, -2.12, r, Math.PI / 2);   // the spare
    // wheels: a steering pivot (front) + a spinning tyre
    for (const [x, z] of WHEEL) {
      const st = new THREE.Group(); st.position.set(x, -0.42, z); r.add(st);
      const sp = new THREE.Group(); st.add(sp);
      add(new THREE.CylinderGeometry(WR, WR, 0.34, 16), tyre, 0, 0, 0, sp, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 10), chrome, 0, 0, 0, sp, 0, 0, Math.PI / 2);
      add(box(0.37, 0.08, 0.5), dark, 0, 0, 0, sp);   // tread blocks: you see it spin
      this.wheels.push({ steer: st, spin: sp });
    }
  }

  /** Host: drive it. throttle −1..1 (back = reverse once stopped), steer −1..1 (right +), brake 0..1. */
  drive(throttle: number, steer: number, brake: number, maxV: number) {
    const vc = this.vc; if (!vc) return;
    const sp = vc.currentVehicleSpeed();
    this.speed = sp;
    const st = -steer * 0.55 * (1 - 0.45 * clamp(Math.abs(sp) / maxV, 0, 1));
    this.steer += (st - this.steer) * 0.25;
    let eng = 0, br = brake * HEIST.brake;
    if (throttle > 0.05) { if (sp < -0.5) br = Math.max(br, HEIST.brake); else if (sp < maxV) eng = throttle * HEIST.engine; }
    else if (throttle < -0.05) { if (sp > 0.5) br = Math.max(br, HEIST.brake); else if (sp > -maxV * 0.4) eng = throttle * HEIST.engine * 0.7; }
    else br = Math.max(br, 1.5);   // rolls to a stop
    if (this.dmg >= 1) { eng = 0; br = Math.max(br, 6); }
    // parked (handbrake on, nearly still): hold it there (the wheels' brake alone lets it creep down a slope)
    if (brake >= 1 && Math.abs(sp) < 0.6) { const lv = this.body.linvel(); this.body.setLinvel({ x: lv.x * 0.8, y: lv.y, z: lv.z * 0.8 }, true); }
    for (let i = 0; i < 4; i++) {
      vc.setWheelSteering(i, i < 2 ? this.steer : 0);
      vc.setWheelEngineForce(i, i >= 2 ? eng : eng * 0.6);   // (all-wheel drive, more at the back)
      vc.setWheelBrake(i, br);
    }
    if (Math.abs(throttle) > 0.05 || Math.abs(sp) > 0.3) this.body.wakeUp();
  }
  /** Host, every fixed step (before the physics step that follows). */
  update(dt: number) {
    this.vc?.updateVehicle(dt, undefined, groups(0xffff, L.STATIC));
  }
  /** Forward (world, flat). */
  forward(out: THREE.Vector3) { const r = this.body.rotation(); return out.set(0, 0, 1).applyQuaternion(q1.set(r.x, r.y, r.z, r.w)); }
  private _p = new THREE.Vector3();
  get pos() { const t = this.body.translation(); return this._p.set(t.x, t.y, t.z); }
  yaw() { const f = this.forward(v2); return Math.atan2(f.x, f.z); }
  upright() { const r = this.body.rotation(); return v2.set(0, 1, 0).applyQuaternion(q1.set(r.x, r.y, r.z, r.w)).y; }
  /** A seat spot (world) on the interpolated visual (riders drawn in step with the car). */
  seatAt(i: number, out: THREE.Vector3) {
    const t = this.body.translation(), r = this.body.rotation();
    const [x, y, z] = SEAT_AT[i];
    return out.set(x, y + 0.2, z).applyQuaternion(q1.set(r.x, r.y, r.z, r.w)).add(v2.set(t.x, t.y, t.z));
  }
  /** Back where it was parked, upright, still. */
  park(p: THREE.Vector3, yaw: number) {
    const q = q1.setFromAxisAngle(UP, yaw);
    this.body.setTranslation({ x: p.x, y: p.y + 1.1, z: p.z }, true); this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true); this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.synced.capture(); this.synced.capture();
  }
  /** Turned over / on its side: put it back on its wheels where it is. */
  rightUp() {
    const t = this.body.translation(), y = this.yaw(), h = G.terrain.height(t.x, t.z);
    this.park(v1.set(t.x, Math.max(h, t.y - 0.6) + 0.4, t.z), y);
  }

  render(alpha: number, dt: number) {
    this.synced.apply(alpha);
    this.spinA += (this.speed / WR) * dt;
    this.wheels.forEach((w, i) => { w.spin.rotation.x = this.spinA; if (i < 2) w.steer.rotation.y = this.steer; });
    if (this.dmg > 0.55 && G.time > this.smokeT) {   // hurt: smoke from the bonnet (black once it's wrecked)
      this.smokeT = G.time + (this.dmg >= 1 ? 0.08 : 0.25);
      const p = this.root.localToWorld(v1.set(0, 0.7, 1.4));
      G.fx.puff(p, { count: 1, color: this.dmg >= 1 ? 0x2a2a2a : 0x8a8a8a, spread: 0.2, speed: 0.5, up: 1.6, life: 1.6, size: 0.6, grow: 1.6, drag: 1, alpha: 0.55 });
      if (this.dmg >= 1 && Math.random() < 0.4) G.fx.bits(p, { count: 2, color: 0xff8a2a, spread: 0.2, speed: 1, up: 2, life: 0.5, size: 0.14, grow: 0, alpha: 1 });
    }
  }
  netState(n: number[]) { n.push(Math.round(this.steer * 100) / 100, Math.round(this.speed * 10) / 10, Math.round(this.dmg * 100) / 100); }
  netApply(n: number[]) { if (n.length < 3) return; this.steer = n[0]; this.speed = n[1]; this.dmg = n[2]; }
}

// ================================================================== the heist
/** 0 locked · 1 unlocked (get in) · 2 driving · 3 wrecked. */
export type HeistPhase = 0 | 1 | 2 | 3;

export class Heist {
  jeep: Car; pickup: Car;
  key: Prop | null = null;
  phase: HeistPhase = 0;
  /** The next ring to drive through (rings.length = all done). */
  ring = 0;
  rings: { at: THREE.Vector3; yaw: number; mesh: THREE.Mesh }[] = [];
  seats: number[] = [];
  hp = HEIST.hp;
  /** Bob: 0 none · 1 running to his pickup · 2 driving it. */
  bob = 0;
  private wreckT = 0; private emptyT = 0; private shotT = 0; private ramT = 0; private flipT = 0; private bobFlipT = 0;
  private engine: ReturnType<typeof G.audio.loop> = null; private engine2: ReturnType<typeof G.audio.loop> = null;
  private ringG = new THREE.Group();
  private stuckT = 0; private backT = 0;

  static spot(nav: Nav, F: Rect, house: Farmhouse, inWater: (x: number, z: number) => boolean, avoid: THREE.Vector3[]) {
    return Gulag.findSpot(nav, F, house.door, avoid, inWater, { min: 7, max: 26, pref: 11, half: 3 });
  }

  constructor(scene: THREE.Scene, nav: Nav, F: Rect, house: Farmhouse, props: Prop[], inWater: (x: number, z: number) => boolean, avoid: THREE.Vector3[]) {
    const a = Heist.spot(nav, F, house, inWater, avoid)!;
    const b = Heist.spot(nav, F, house, inWater, [...avoid, a.at]) ?? { at: a.at.clone().add(new THREE.Vector3(6, 0, 0)), yaw: a.yaw };
    this.jeep = new Car(scene, a.at, a.yaw, 0x3f9a4a, false);
    this.pickup = new Car(scene, b.at, b.yaw, 0xc23b2e, true);
    this.key = props.find((p) => p.def === PROPS.carKey) ?? null;
    // the seats: the jeep's 4 (driver first) — only the heist puts pigs in them (F next to the jeep)
    for (let i = 0; i < 4; i++) {
      this.seats.push(SEATS.add({
        h: 0.5, r: 0, ride: true, car: true,
        at: (o) => (this.phase === 3 ? null : this.jeep.seatAt(i, o)),
        yaw: () => this.jeep.yaw(),
        vel: (o) => { const v = this.jeep.body.linvel(); return o.set(v.x, v.y, v.z); },
        exit: (o) => { const s = i % 2 ? 1 : -1, r = this.jeep.body.rotation(); return o.set(s * 1.9, 0.2, SEAT_AT[i][2]).applyQuaternion(q1.set(r.x, r.y, r.z, r.w)).add(this.jeep.pos); },
        body: this.jeep.body,
      }));
    }
    this.buildRings(scene, nav, F, inWater, a.at);
    // F at the jeep: unlock it (with the key) / get in
    G.uses.push({
      near: (p: Pig) => p.seat < 0 && this.canUse(p),
      icon: (p: Pig) => (this.phase === 0 ? 'key' : 'car'),
      at: (p: Pig) => this.door(p, v1),
    });
  }

  // ---------------------------------------------------------------- the course
  private buildRings(scene: THREE.Scene, nav: Nav, F: Rect, inWater: (x: number, z: number) => boolean, start: THREE.Vector3) {
    const T = G.terrain, cx = (F.x0 + F.x1) / 2, cz = (F.z0 + F.z1) / 2, hx = (F.x1 - F.x0) / 2, hz = (F.z1 - F.z0) / 2;
    const pts: THREE.Vector3[] = [];
    const ok = (x: number, z: number) => {
      let lo = Infinity, hi = -Infinity;
      for (let dx = -2; dx <= 2; dx += 1) for (let dz = -2; dz <= 2; dz += 1) {
        if (!nav.free(x + dx, z + dz) || inWater(x + dx, z + dz)) return false;
        const h = T.height(x + dx, z + dz); lo = Math.min(lo, h); hi = Math.max(hi, h);
      }
      return hi - lo < 1.2;
    };
    const a0 = Math.atan2(start.z - cz, start.x - cx);
    for (let k = 0; k < HEIST.rings; k++) {
      const a = a0 + 0.5 + (k / HEIST.rings) * Math.PI * 2;
      for (const fr of [0.72, 0.64, 0.56, 0.48, 0.4, 0.32, 0.8]) {
        const x = cx + Math.cos(a) * hx * fr, z = cz + Math.sin(a) * hz * fr;
        if (ok(x, z)) { pts.push(new THREE.Vector3(x, T.height(x, z), z)); break; }
      }
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0xffd34a, toneMapped: false, transparent: true, opacity: 0.95 });
    const geo = new THREE.TorusGeometry(HEIST.ringR, 0.16, 8, 40);
    pts.forEach((p, i) => {
      const n = pts[(i + 1) % pts.length], pr = pts[(i - 1 + pts.length) % pts.length];
      const yaw = Math.atan2(n.x - pr.x, n.z - pr.z);
      const m = new THREE.Mesh(geo, mat.clone()); m.position.set(p.x, p.y + HEIST.ringR + 0.35, p.z); m.rotation.y = yaw;
      m.renderOrder = 6; this.ringG.add(m);
      this.rings.push({ at: m.position.clone(), yaw, mesh: m });
    });
    this.ringG.visible = false;
    scene.add(this.ringG);
  }

  // ---------------------------------------------------------------- queries (every machine)
  /** This pig rides in the jeep. */
  aboard(p: Pig) { return p.seat >= 0 && this.seats.includes(p.seat); }
  riders() { return (G.pigs as Pig[]).filter((p) => this.aboard(p)); }
  driver() { return (G.pigs as Pig[]).find((p) => p.seat === this.seats[0]) ?? null; }
  /** The pigs that must be aboard before it starts (all who can: not caught / grilled / in the gulag / away). */
  needed() { return G.net === 'solo' ? [G.localPig as Pig] : (G.pigs as Pig[]).filter((p) => !p.absent && !p.out && !p.gulag && !p.cage); }
  hasKey(p: Pig) { const k = this.key; return !!k && (p.held === k || p.pockets.includes(k)); }
  /** The driver's door / the side of the jeep nearest this pig (where its hoof goes). */
  door(p: Pig, out: THREE.Vector3) {
    const r = this.jeep.body.rotation(); q1.set(r.x, r.y, r.z, r.w);
    const j = this.jeep.pos, lx = v2.copy(p.pos).sub(j).applyQuaternion(q1.clone().invert()).x;
    return out.set(lx < 0 ? -1.05 : 1.05, 0.45, 0.2).applyQuaternion(q1).add(j);
  }
  private canUse(p: Pig) {
    if (this.phase === 3 || this.phase === 2 && !this.freeSeat() || p.out || p.cage || p.heldBy || p.mode !== 'normal') return false;
    const j = this.jeep.pos;
    if (Math.hypot(p.pos.x - j.x, p.pos.z - j.z) > 3.3 || Math.abs(p.pos.y - j.y) > 2.5) return false;
    if (this.phase === 0) return this.hasKey(p);
    return this.freeSeat() >= 0;
  }
  private freeSeat() { for (const s of this.seats) if (!(G.pigs as Pig[]).some((p) => p.seat === s)) return s; return -1; }
  /** The mission's next step (HUD): 0 find the key · 1 bring it to the jeep · 2 all aboard · 3 drive the rings · 4 done / wrecked. */
  stepNow(me: Pig) {
    if (this.phase === 0) return (G.pigs as Pig[]).some((p) => this.hasKey(p)) ? 1 : 0;
    if (this.phase === 1) return 2;
    if (this.phase === 2) return this.ring < this.rings.length ? 3 : 4;
    void me; return 4;
  }
  /** Where the mission's arrow points. */
  markPos(out: THREE.Vector3) {
    const st = this.stepNow(G.localPig as Pig);
    if (st === 0 && this.key) { const t = this.key.body.translation(); return out.set(t.x, t.y + 0.4, t.z); }
    if (st === 3) return out.copy(this.rings[this.ring].at);
    return out.copy(this.jeep.pos).setY(this.jeep.pos.y + 1.6);
  }

  // ---------------------------------------------------------------- host
  /** Q aboard the jeep: a fart turbo. */
  boost(p: Pig) {
    if (!this.aboard(p) || this.phase !== 2) return false;
    const f = this.jeep.forward(v1), lv = this.jeep.body.linvel(), k = HEIST.boost * (p.boosted('beans') ? 1.35 : 1);
    this.jeep.body.setLinvel({ x: lv.x + f.x * k, y: lv.y + 0.8, z: lv.z + f.z * k }, true);
    G.audio.play('whoosh', { pos: p.pos, vol: 0.9, pitch: 0.7 });
    return true;
  }

  /** Host, every fixed step (after the physics step: what it sets acts in the next one). */
  step(dt: number) {
    const bob = G.farmer as BobDriver | null;
    for (const p of G.pigs as Pig[]) {
      if (!p.input.useP || p.seat >= 0 || !this.canUse(p)) continue;
      if (this.phase === 0) {   // the key turns: unlocked
        const k = this.key!;
        if (p.held === k) p.release(false);
        const pi = p.pockets.indexOf(k); if (pi >= 0) p.pockets.splice(pi, 1);
        k.bank();
        this.phase = 1;
        p.touch(this.door(p, v1));
        G.audio.play('unlock', { pos: this.jeep.pos, vol: 1, pitch: 0.9 });
        G.events.push({ type: 'carUnlock', who: p });
      } else {
        const s = this.freeSeat(); if (s < 0) continue;
        p.sitIn(s);
        G.audio.play('thud', { pos: this.jeep.pos, vol: 0.7, pitch: 0.8 });
      }
    }
    // all aboard: the engine starts — and Bob hears it
    if (this.phase === 1) {
      const need = this.needed(), rid = this.riders();
      if (need.length && need.every((p) => rid.includes(p)) && this.driver()) {
        this.phase = 2; this.ring = 0; this.emptyT = 0;
        G.audio.play('clunk', { pos: this.jeep.pos, vol: 1, pitch: 0.7 });
        G.noise(this.jeep.pos, 45);
        G.events.push({ type: 'carStolen' });
        bob?.carStolen?.();
      }
    }
    // driving
    const drv = this.phase === 2 ? this.driver() : null;
    if (drv) {
      // arcade steering: the car heads where the stick / WASD points (camera-relative, like walking); pointing back =
      // reverse (S with the camera behind it = back up)
      const inp = drv.input, f = this.jeep.forward(v1).setY(0).normalize(), mag = Math.min(1, Math.hypot(inp.mx, inp.mz));
      let thr = 0, st = 0;
      if (mag > 0.15) {
        const err = wrapAngle(Math.atan2(inp.mx, inp.mz) - Math.atan2(f.x, f.z));
        if (Math.abs(err) < 2.1) { thr = mag; st = clamp(-err * 1.6, -1, 1); }
        else { thr = -mag; st = clamp(wrapAngle(err + Math.PI) * 1.6, -1, 1); }
      }
      this.jeep.drive(thr, st, inp.jump ? 1 : 0, HEIST.maxV);
    } else this.jeep.drive(0, 0, this.phase === 2 ? 0.3 : 1, HEIST.maxV);
    this.jeep.update(dt);
    // the rings
    if (this.phase === 2 && this.ring < this.rings.length) {
      const r = this.rings[this.ring], p = this.jeep.pos;
      if (p.distanceTo(r.at) < HEIST.ringPass + 0.6 || (Math.hypot(p.x - r.at.x, p.z - r.at.z) < HEIST.ringPass && p.y < r.at.y + 1.5)) {
        this.ring++;
        G.audio.play('coin', { pos: r.at, vol: 1.2, pitch: 0.8 + this.ring * 0.06 });
        G.audio.play('ding', { pos: r.at, vol: 0.8 });
        G.fx.bits(r.at, { count: 40, color: 0xffd34a, spread: HEIST.ringR, speed: 4, up: 2, life: 0.9, size: 0.16, grow: 0, alpha: 1 });
        G.events.push({ type: 'carRing', text: String(this.ring) });
        if (this.ring >= this.rings.length) G.events.push({ type: 'carHeist' });
      }
    }
    // flipped over: back on its wheels after a moment (riders stay aboard)
    if (this.jeep.upright() < 0.35 && Math.abs(this.jeep.speed) < 2) { if ((this.flipT += dt) > 2.2) { this.flipT = 0; this.jeep.rightUp(); } } else this.flipT = 0;
    if (this.pickup.upright() < 0.35) { if ((this.bobFlipT += dt) > 2.2) { this.bobFlipT = 0; this.pickup.rightUp(); } } else this.bobFlipT = 0;
    // Bob at the wheel of his pickup
    this.bobDrive(dt, bob);
    this.pickup.update(dt);
    // wrecked: smoke, then towed home
    if (this.phase === 3 && G.time > this.wreckT) this.fixUp();
    if (this.phase === 2 && !this.riders().length) {   // everybody out: it just stands there (anyone can get back in)
      if ((this.emptyT += dt) > HEIST.giveUp && this.bob) bob?.carGiveUp?.();
    } else this.emptyT = 0;
    // the engines (sound) follow the cars
    this.sound();
  }

  /** Bob's driving: chase the jeep (aim ahead of it), ram it, shoot rock salt at it; reverse out of a wall. */
  private bobDrive(dt: number, bob: BobDriver | null) {
    if (!bob || this.bob !== 2 || bob.state !== 'drive') { this.pickup.drive(0, 0, 1, HEIST.bobV); return; }
    const me = this.pickup, j = this.jeep, mp = me.pos.clone(), jp = j.pos.clone();
    const jv = j.body.linvel(), d = mp.distanceTo(jp);
    const lead = clamp(d / 14, 0, 1.2);
    const tx = jp.x + jv.x * lead, tz = jp.z + jv.z * lead;
    const f = me.forward(v1).setY(0).normalize();
    const want = Math.atan2(tx - mp.x, tz - mp.z), err = wrapAngle(want - Math.atan2(f.x, f.z));
    let thr = Math.abs(err) < 1.6 ? 1 : 0.4, st = clamp(-err * 1.8, -1, 1);
    if (d < 7 && Math.abs(err) < 0.5) thr = 1;          // close + lined up: ram it
    // stuck against something: back up, wheel turned the other way
    if (Math.abs(me.speed) < 1 && thr > 0) this.stuckT += dt; else this.stuckT = Math.max(0, this.stuckT - dt);
    if (this.stuckT > 1.6) { this.backT = G.time + 1.3; this.stuckT = 0; }
    if (G.time < this.backT) { thr = -1; st = -st; }
    me.drive(thr, st, 0, HEIST.bobV);
    // a ram: damage by the closing speed
    if (d < 4.6 && G.time > this.ramT) {
      const mv = me.body.linvel(), rel = Math.hypot(mv.x - jv.x, mv.z - jv.z);
      if (rel > HEIST.ramMin) {
        this.ramT = G.time + 1;
        this.hurt(rel * HEIST.ramK, v2.set(jp.x - mp.x, 0, jp.z - mp.z).normalize());
        G.audio.play('metal', { pos: jp, vol: 1.3, pitch: 0.6 });
        G.audio.play('clunk', { pos: jp, vol: 1, pitch: 0.8 });
        for (const p of this.riders()) G.shakeFor(p, 0.4);
      }
    }
    // rock salt out of the window
    if (this.phase === 2 && d < HEIST.shotRange && G.time > this.shotT) {
      this.shotT = G.time + HEIST.shotEvery[0] + Math.random() * (HEIST.shotEvery[1] - HEIST.shotEvery[0]);
      const muzzle = me.seatAt(0, v2).add(v3.set(0, 0.7, 0));
      const dir = v3.copy(jp).sub(muzzle).normalize();
      G.audio.play('shot', { pos: muzzle, vol: 1.4 });
      G.noise(muzzle, 40);
      G.fx.puff(muzzle, { count: 7, color: 0xe8e2d6, spread: 0.25, speed: 1.6, up: 0.6, life: 1.1, size: 0.4, grow: 1.4, drag: 2, alpha: 0.7, dir });
      G.fx.bits(muzzle, { count: 24, color: 0xffffff, spread: 0.3, speed: 16, up: 0.4, life: 0.45, size: 0.06, grow: 0, grav: 6, alpha: 1, dir });
      bob.voice?.(Math.random() < 0.5 ? 'hey' : 'grr', 0.7);
      if (Math.random() < HEIST.shotHit * clamp(1.3 - d / HEIST.shotRange, 0.3, 1)) {
        this.hurt(HEIST.shot, dir);
        G.audio.play('metal', { pos: jp, vol: 1, pitch: 1.3 });
        G.fx.bits(jp.clone().setY(jp.y + 0.6), { count: 18, color: 0xffd28a, spread: 0.6, speed: 4, up: 2, life: 0.4, size: 0.08, grow: 0, alpha: 1 });
        for (const p of this.riders()) if (Math.random() < 0.5) G.audio.play('squeal', { pos: p.pos, vol: 0.8 });
      }
    }
  }

  private hurt(dmg: number, dir: THREE.Vector3) {
    if (this.phase !== 2) return;
    this.hp = Math.max(0, this.hp - dmg);
    this.jeep.dmg = 1 - this.hp / HEIST.hp;
    const lv = this.jeep.body.linvel();
    this.jeep.body.setLinvel({ x: lv.x + dir.x * dmg * 0.18, y: lv.y + 0.6, z: lv.z + dir.z * dmg * 0.18 }, true);
    this.jeep.body.setAngvel({ x: 0, y: (Math.random() - 0.5) * dmg * 0.12, z: 0 }, true);
    G.events.push({ type: 'carHit', text: String(Math.round(this.hp)) });
    if (this.hp <= 0) this.wreck();
  }
  /** Too many hits: everyone flies out, it smokes; Bob gets out to grab them. */
  private wreck() {
    this.phase = 3; this.jeep.dmg = 1; this.wreckT = G.time + HEIST.fixAfter;
    const jp = this.jeep.pos.clone(), jv = this.jeep.body.linvel();
    G.audio.play('bang', { pos: jp, vol: 1.3 });
    G.fx.puff(jp.clone().setY(jp.y + 1), { count: 24, color: 0x3a3a3a, spread: 1, speed: 3, up: 3, life: 1.8, size: 1.2, grow: 1.6, alpha: 0.8 });
    G.fx.bits(jp, { count: 30, color: 0xff8a2a, spread: 0.8, speed: 6, up: 4, life: 0.7, size: 0.18, grow: 0, alpha: 1 });
    for (const p of this.riders()) {
      p.seat = -1;
      p.knock(new THREE.Vector3(jv.x * 0.6 + (Math.random() - 0.5) * 6, 7, jv.z * 0.6 + (Math.random() - 0.5) * 6), true);
    }
    G.events.push({ type: 'carWreck' });
    (G.farmer as BobDriver | null)?.carGiveUp?.();
  }
  /** Towed home: parked, locked, the key back on the dresser. */
  private fixUp() {
    for (const p of this.riders()) p.seat = -1;
    this.phase = 0; this.hp = HEIST.hp; this.jeep.dmg = 0; this.ring = 0;
    this.jeep.park(this.jeep.home.p, this.jeep.home.yaw);
    if (this.key && this.key.banked) this.key.reset();
  }
  private sound() {
    const on = this.phase === 2;
    if (on && !this.engine) this.engine = G.audio.loop('mower', { vol: 0.9, pos: this.jeep.pos, bus: 'sfx', ref: 9, rate: 0.6 });
    if (!on && this.engine) { this.engine.stop(); this.engine = null; }
    if (this.engine) { this.engine.setPos(this.jeep.pos); this.engine.setRate(0.55 + clamp(Math.abs(this.jeep.speed) / HEIST.maxV, 0, 1) * 0.7); }
    const b = this.bob === 2;
    if (b && !this.engine2) this.engine2 = G.audio.loop('mower', { vol: 0.9, pos: this.pickup.pos, bus: 'sfx', ref: 9, rate: 0.5 });
    if (!b && this.engine2) { this.engine2.stop(); this.engine2 = null; }
    if (this.engine2) { this.engine2.setPos(this.pickup.pos); this.engine2.setRate(0.45 + clamp(Math.abs(this.pickup.speed) / HEIST.bobV, 0, 1) * 0.7); }
  }

  // ---------------------------------------------------------------- Bob (farmer.ts calls these)
  /** Where Bob gets in (his door) and sits. */
  bobDoor(out: THREE.Vector3) { const r = this.pickup.body.rotation(); return out.set(-1.7, 0, 0.25).applyQuaternion(q1.set(r.x, r.y, r.z, r.w)).add(this.pickup.pos).setY(this.pickup.pos.y - 0.6); }
  bobIn() { this.bob = 2; this.stuckT = 0; this.shotT = G.time + 2; }
  bobOut() { this.bob = 0; this.pickup.drive(0, 0, 1, HEIST.bobV); }
  /** Bob's visual in the driver's seat (farmer.ts render). */
  bobPose(pos: THREE.Vector3, quat: THREE.Quaternion) {
    this.pickup.seatAt(0, pos); pos.y -= 0.55;
    quat.copy(this.pickup.root.quaternion);
  }
  /** Things that run on every machine (the riders are drawn with the car; the rings). */
  render(alpha: number, dt: number) {
    this.jeep.render(alpha, dt); this.pickup.render(alpha, dt);
    if (G.net === 'client') this.sound();
    this.ringG.visible = this.phase === 2 && this.ring < this.rings.length;
    if (this.ringG.visible) this.rings.forEach((r, i) => {
      r.mesh.visible = i >= this.ring;
      const m = r.mesh.material as THREE.MeshBasicMaterial, next = i === this.ring;
      m.color.setHex(next ? 0xffd34a : 0xbfe6ff); m.opacity = next ? 0.75 + 0.25 * Math.sin(G.time * 6) : 0.35;
      r.mesh.scale.setScalar(next ? 1 + 0.05 * Math.sin(G.time * 6) : 0.8);
      r.mesh.rotation.z += dt * (next ? 1.2 : 0.3);
    });
  }
  /** After the physics step (host): remember where the cars are for drawing. */
  capture() { this.jeep.synced.capture(); this.pickup.synced.capture(); }
  /** A new round: both parked, locked, the key home. */
  reset() {
    for (const p of this.riders()) p.seat = -1;
    this.phase = 0; this.hp = HEIST.hp; this.ring = 0; this.bob = 0; this.jeep.dmg = 0; this.pickup.dmg = 0;
    this.jeep.park(this.jeep.home.p, this.jeep.home.yaw); this.pickup.park(this.pickup.home.p, this.pickup.home.yaw);
    this.engine?.stop(); this.engine = null; this.engine2?.stop(); this.engine2 = null;
  }
  dispose() { this.engine?.stop(); this.engine2?.stop(); this.engine = this.engine2 = null; }

  // ---------------------------------------------------------------- admin (host)
  /** The key in my hooves. */
  adminKey(p: Pig) { const k = this.key; if (!k) return; if (k.heldBy) k.heldBy.release?.(false); for (const o of G.pigs as Pig[]) { const i = o.pockets.indexOf(k); if (i >= 0) o.pockets.splice(i, 1); } k.unbank(v1.copy(p.pos).setY(p.pos.y + 0.3), p.yaw); p.grab(k, true); }
  /** Unlocked + every pig who can aboard (the engine starts on the next step). */
  adminGo() {
    if (this.phase === 3) this.fixUp();
    if (this.phase === 0) { this.key?.bank(); this.phase = 1; }
    const need = this.needed(), me = G.localPig as Pig;
    need.sort((a, b) => (a === me ? -1 : b === me ? 1 : 0));
    for (const p of need) { if (this.aboard(p)) continue; const s = this.freeSeat(); if (s < 0) break; if (p.held) p.release(false); p.sitIn(s); }
  }
  /** The next ring done. */
  adminRing() { if (this.phase === 2 && this.ring < this.rings.length) { this.jeep.park(this.rings[this.ring].at.clone().setY(this.rings[this.ring].at.y - HEIST.ringR - 0.35), this.rings[this.ring].yaw); } }
  adminWreck() { if (this.phase === 2) this.hurt(this.hp + 1, v1.set(1, 0, 0)); }

  netState(n: number[]) { n.push(this.phase, this.ring, Math.round(this.hp), this.bob); }
  netApply(n: number[]) { if (n.length < 4) return; this.phase = n[0] as HeistPhase; this.ring = n[1]; this.hp = n[2]; this.bob = n[3]; }
}

interface BobDriver { state: string; carStolen?(): void; carGiveUp?(): void; voice?(k: string, vol?: number): void }
