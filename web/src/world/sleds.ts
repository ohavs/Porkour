import * as THREE from 'three';
import { G } from '../game/ctx';
import { SEATS } from './seats';
import { PROPS, type Prop } from './props';
import type { Pig } from '../pig/pig';
import { clamp, wrapAngle } from '../core/util';
import { RAPIER } from '../core/physics';

/**
 * Farm 5's sleds you ride (user s29: "snow sleds you ride — a fart = a boost"). RMB at a sled = sit on it (a `ride`
 * seat: the stick steers instead of getting up; Space / E / RMB = off). It's a real sliding body: downhill by itself on
 * snow and ice (low friction), a keel stops it skidding sideways, the stick turns it toward where it points (camera
 * relative), pushing ahead paddles it along when slow, pulling back brakes, Q = the fart = a boost. A hard crash throws the
 * rider off; a fast sled into Bob bowls him over (`Farmer` → event `sledBob`). Host; the rider + the sled are synced as usual.
 */
export const SLED = { steer: 2.1, paddle: 3.2, paddleMax: 4.2, brake: 2.4, boost: 7.5, crashDrop: 5.5, keel: 0.8, maxSpeed: 17 };

const q = new THREE.Quaternion(), f = new THREE.Vector3(), v = new THREE.Vector3(), up = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Vector3();

export class Sleds {
  list: { pr: Prop; seat: number; lastV: number; scrapeT: number; slick: boolean }[] = [];
  constructor(props: Prop[], private height: (x: number, z: number) => number) {
    for (const pr of props) if (pr.def === PROPS.sled) {
      // the model is long along x: the rider sits a little behind the middle, facing +x (the curled front)
      const seat = SEATS.onProp(pr, new THREE.Vector3(-0.12, pr.half - 0.04, 0), Math.PI / 2, pr.half * 2, 1.7, true);   // (RMB from anywhere beside it)
      this.list.push({ pr, seat, lastV: 0, scrapeT: 0, slick: false });
    }
  }
  /** The sled this pig rides (or undefined). */
  of(p: Pig) { return p.seat >= 0 ? this.list.find((s) => s.seat === p.seat) : undefined; }
  /** Q on a sled: a fart-powered boost along the runners. */
  boost(p: Pig) {
    const s = this.of(p); if (!s) return false;
    const b = s.pr.body, r = b.rotation();
    f.set(1, 0, 0).applyQuaternion(q.set(r.x, r.y, r.z, r.w)).setY(0).normalize();
    const lv = b.linvel(), k = SLED.boost * (p.boosted('beans') ? 1.35 : 1);
    b.setLinvel({ x: lv.x + f.x * k, y: lv.y + 1.2, z: lv.z + f.z * k }, true);
    G.audio.play('whoosh', { pos: p.pos, vol: 0.8, pitch: 0.8 });
    return true;
  }

  step(dt: number) {
    for (const s of this.list) {
      const rider = (G.pigs as Pig[]).find((p) => p.seat === s.seat);
      // ridden = the runners glide (its own low friction, not the ground's); parked = it stays where it was left
      if (!!rider !== s.slick) {
        s.slick = !!rider;
        for (let k = 0; k < s.pr.body.numColliders(); k++) s.pr.body.collider(k).setFrictionCombineRule(s.slick ? RAPIER.CoefficientCombineRule.Min : RAPIER.CoefficientCombineRule.Average);
      }
      if (!rider) { s.lastV = 0; continue; }
      const b = s.pr.body; b.wakeUp();
      const r = b.rotation(); q.set(r.x, r.y, r.z, r.w);
      f.set(1, 0, 0).applyQuaternion(q).setY(0);
      if (f.lengthSq() < 1e-4) continue;
      f.normalize();
      const lv = b.linvel(); v.set(lv.x, lv.y, lv.z);
      if (!Number.isFinite(v.x + v.y + v.z)) { b.setLinvel({ x: 0, y: 0, z: 0 }, true); continue; }
      const along = v.x * f.x + v.z * f.z;
      // the keel: most of a sideways skid goes
      v.x -= (v.x - f.x * along) * SLED.keel; v.z -= (v.z - f.z * along) * SLED.keel;
      // the stick: turn toward where it points; ahead (and slow) = paddle; back = brake
      const inp = rider.input, m = Math.hypot(inp.mx, inp.mz);
      let turn = 0;
      if (m > 0.2) {
        const d = wrapAngle(Math.atan2(inp.mx, inp.mz) - Math.atan2(f.x, f.z));
        if (Math.abs(d) < 2.3) turn = clamp(d * 3, -SLED.steer, SLED.steer) * clamp(0.35 + Math.abs(along) / 4, 0.35, 1);
        if (Math.abs(d) < 0.8 && along < SLED.paddleMax) { v.x += f.x * SLED.paddle * dt; v.z += f.z * SLED.paddle * dt; }
        if (Math.abs(d) > 2.3) { const k = Math.max(0, 1 - SLED.brake * dt); v.x *= k; v.z *= k; }
      }
      // keep it flat on the ground (a nudge toward the slope's normal), turning about the vertical
      const t = b.translation(), e = 0.6;
      n.set(this.height(t.x - e, t.z) - this.height(t.x + e, t.z), 2 * e, this.height(t.x, t.z - e) - this.height(t.x, t.z + e)).normalize();
      up.set(0, 1, 0).applyQuaternion(q);
      c.crossVectors(up, n).multiplyScalar(7);
      b.setAngvel({ x: clamp(c.x, -4, 4), y: turn, z: clamp(c.z, -4, 4) }, true);
      const sp = Math.hypot(v.x, v.z);
      if (sp > SLED.maxSpeed) { v.x *= SLED.maxSpeed / sp; v.z *= SLED.maxSpeed / sp; }
      b.setLinvel(v, true);
      // a crash (all that speed gone in a step: a wall, a tree, Bob): the rider flies on
      if (s.lastV > 6.5 && s.lastV - sp > SLED.crashDrop) {
        rider.seat = -1;
        rider.knock(new THREE.Vector3(f.x * s.lastV * 0.7, 4.5, f.z * s.lastV * 0.7), true);
        G.audio.play('wood', { pos: rider.pos, vol: 1 });
        G.events.push({ type: 'sledCrash', who: rider });
      }
      s.lastV = sp;
      // the runners hiss on the snow
      if (sp > 2 && G.time > s.scrapeT) {
        s.scrapeT = G.time + clamp(0.5 - sp * 0.025, 0.12, 0.5);
        G.audio.play('snowstep', { pos: rider.pos, vol: clamp(sp / 10, 0.2, 0.8), pitch: 1.4 });
        if (sp > 6) G.noise(rider.pos, 8);
      }
    }
  }
  reset() { for (const s of this.list) s.lastV = 0; }
}
