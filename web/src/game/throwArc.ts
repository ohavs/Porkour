import * as THREE from 'three';
import { raycast, L } from '../core/physics';
import type { Pig } from '../pig/pig';
import { G } from './ctx';

/**
 * The throw arc (user s37: "a progress bar at the bottom hides things — show an arc from the thing to where it lands,
 * forward / back with the mouse, like many games"): while LMB is held with something light in the hooves, a dotted
 * ballistic path (the same velocity `Pig.throwVel` will give it) from the thing to the first thing it hits, and a ring
 * where it lands. Local pig only, drawn every frame; dots march along the path.
 */
const MAX = 46, STEP = 1 / 40, GRAV = 20, GAP = 0.42;
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), vel = new THREE.Vector3(), dir = new THREE.Vector3();
const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const col = new THREE.Color(), WEAK = new THREE.Color(0xfff1a8), MID = new THREE.Color(0xffa62b), HARD = new THREE.Color(0xff3b2f);
/** Power 0..1 → dot colour: pale yellow (a lob) → orange → red (full strength). */
const powCol = (c: number, out: THREE.Color) => c < 0.5 ? out.copy(WEAK).lerp(MID, c * 2) : out.copy(MID).lerp(HARD, (c - 0.5) * 2);
const CSS = `#throwPow { position:fixed; left:calc(50% + 38px); top:50%; width:14px; height:96px; transform:translateY(-50%); border-radius:8px;
  background:rgba(40,20,5,.45); box-shadow:0 0 0 2px #3b2412, inset 0 0 0 1.5px rgba(255,255,255,.25); overflow:hidden; pointer-events:none; z-index:6; display:none; }
#throwPow.on { display:block; }
#throwPow i { position:absolute; left:0; right:0; bottom:0; border-radius:6px; background:linear-gradient(0deg,#fff1a8,#ffa62b 50%,#ff3b2f); background-size:100% 96px; background-position:bottom; }
#throwPow b { position:absolute; left:-3px; right:-3px; height:2px; background:#3b2412; }
#throwPow.max { animation: powMax .35s infinite; }
@keyframes powMax { 50% { box-shadow:0 0 0 2px #3b2412, 0 0 10px 3px #ff3b2f; } }`;

export class ThrowArc {
  private dots: THREE.InstancedMesh;
  private ring: THREE.Mesh;
  private pts: THREE.Vector3[] = [];
  private phase = 0;
  /** (user s50: "show better how much power I give") a little power gauge next to the crosshair, the dots warm up with it. */
  private pow: HTMLElement; private powFill: HTMLElement;

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, depthWrite: false });
    mat.color.set(0xffffff);
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), mat, MAX);
    for (let i = 0; i < MAX; i++) this.dots.setColorAt(i, WEAK);
    this.dots.frustumCulled = false; this.dots.renderOrder = 6; this.dots.visible = false;
    const rmat = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.46, 32).rotateX(-Math.PI / 2), rmat);
    this.ring.renderOrder = 6; this.ring.visible = false;
    const inner = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16).rotateX(-Math.PI / 2), rmat);
    this.ring.add(inner);
    scene.add(this.dots, this.ring);
    for (let i = 0; i < 160; i++) this.pts.push(new THREE.Vector3());
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.pow = document.createElement('div'); this.pow.id = 'throwPow';
    this.pow.innerHTML = '<i></i><b style="bottom:33%"></b><b style="bottom:66%"></b>';
    this.powFill = this.pow.querySelector('i')!;
    document.body.appendChild(this.pow);
  }

  update(pig: Pig | null, yaw: number, pitch: number, dt: number) {
    const show = !!pig && !pig.out && pig.aiming();
    this.dots.visible = this.ring.visible = show;
    const held = show && pig ? pig.held as unknown as { body: { translation(): { x: number; y: number; z: number }; handle: number } } | null : null;
    this.pow.classList.toggle('on', !!held?.body && !G.lobby);   // (the lobby aims with the pointer, not the middle)
    if (!show || !pig) return;
    if (!held?.body) { this.dots.visible = this.ring.visible = false; return; }
    const c = pig.aimC(pitch);
    this.powFill.style.height = `${Math.round(8 + c * 92)}%`;
    this.pow.classList.toggle('max', c > 0.97);
    powCol(c, col);
    const t0 = held.body.translation();
    const p = v1.set(t0.x, t0.y, t0.z);
    pig.throwVel(c, true, yaw, pitch, vel);
    const skip = (c: { parent(): { handle: number } | null }) => { const b = c.parent(); return !b || (b.handle !== pig.body.handle && b.handle !== held.body.handle); };
    // fly it: segment by segment, stop at the first hit
    let n = 0, hitN: THREE.Vector3 | null = null;
    this.pts[n++].copy(p);
    for (let i = 0; i < 150 && n < this.pts.length; i++) {
      const nx = v2.copy(p).addScaledVector(vel, STEP);
      nx.y -= GRAV * STEP * STEP * 0.5;
      dir.subVectors(nx, p); const len = dir.length();
      if (len > 1e-5) {
        dir.multiplyScalar(1 / len);
        const hit = raycast(p, dir, len, L.STATIC | L.PROP | L.CRITTER | L.FARMER | L.PIG, undefined, skip as never);
        if (hit) { p.addScaledVector(dir, hit.dist); hitN = hit.normal; this.pts[n++].copy(p); break; }
      }
      p.copy(nx); vel.y -= GRAV * STEP;
      this.pts[n++].copy(p);
      if (p.y < -30) break;
    }
    // dots every GAP metres along the path, marching forward
    this.phase = (this.phase + dt * 1.4) % GAP;
    let k = 0, acc = GAP - this.phase, total = 0;
    for (let i = 1; i < n; i++) total += this.pts[i].distanceTo(this.pts[i - 1]);
    let walked = 0;
    for (let i = 1; i < n && k < MAX; i++) {
      const a = this.pts[i - 1], b = this.pts[i], d = a.distanceTo(b);
      while (acc <= d && k < MAX) {
        const pos = v2.lerpVectors(a, b, acc / Math.max(d, 1e-5));
        const s = (0.7 + 0.5 * Math.min(1, (walked + acc) / Math.max(total, 0.01))) * (0.85 + c * 0.45);
        m4.compose(pos, q.identity(), sc.set(s, s, s));
        this.dots.setColorAt(k, col);
        this.dots.setMatrixAt(k++, m4);
        acc += GAP;
      }
      acc -= d; walked += d;
    }
    this.dots.count = k;
    this.dots.instanceMatrix.needsUpdate = true;
    if (this.dots.instanceColor) this.dots.instanceColor.needsUpdate = true;
    (this.ring.material as THREE.MeshBasicMaterial).color.copy(col);
    // the landing ring, flat on what it hits
    const end = this.pts[n - 1];
    this.ring.position.copy(end).addScaledVector(hitN ?? UP, 0.03);
    this.ring.quaternion.setFromUnitVectors(UP, hitN ?? UP);
    const pulse = 1 + Math.sin(performance.now() / 160) * 0.08;
    this.ring.scale.setScalar(pulse * (0.8 + c * 0.5));
  }
}
