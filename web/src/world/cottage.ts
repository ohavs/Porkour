import * as THREE from 'three';
import { RAPIER, world, groups, L, staticBox } from '../core/physics';
import { G } from '../game/ctx';
import { toonMat } from '../render/toon';
import type { Prop } from './props';
import type { Pig } from '../pig/pig';
import { Mesher, V, canvasTex, hex, place, plankTex, rnd, shingleTex, stoneTex, tiled, type HouseItem } from './farmhouse';

/**
 * Walk-in village cottages (s46, roadmap "village house interiors"): the closed village models on farms 2 and 3 (the
 * cider house, the stable, the cheese house, the creamery) are now built from code like Bob's farmhouse, smaller and
 * in a half-timbered look: a stone plinth, whitewashed plaster between dark oak beams, an open doorway (one leaf swung
 * open) with a painted sign over it, open shuttered windows (pigs jump in / out), a thatched or shingled gable roof that
 * hides while my pig is inside. One open room each, furnished from fixed spots by interiors.ts (`layout`) with the
 * room's trade: barrels and crates in the cider house, cheeses + a bed in the cheese house, milk churns in the creamery,
 * hay and a stable hand's bunk in the stable.
 * Local frame: +z = the front (door), x across, y = 0 on the floor; `yaw` turns it on the farm.
 */
export type CottageKind = 'cider' | 'cheese' | 'creamery' | 'stable';
export interface CottageOpts { x: number; z: number; yaw: number; kind: CottageKind; w?: number; d?: number }
const C = {
  /** Wall height, wall thickness, floor over the highest ground, door width / height, roof rise / overhangs / slab. */
  H: 2.7, T: 0.22, floor: 0.16, door: 1.9, doorH: 2.3, rise: 2.2, over: 0.5, overSide: 0.35, slab: 0.2,
};
interface Look { roof: 'thatch' | number; plaster: number; beam: number; shutter: number; sign: (c: CanvasRenderingContext2D) => void }
const LOOKS: Record<CottageKind, Look> = {
  cider: { roof: 'thatch', plaster: 0xf4ead4, beam: 0x5a3a22, shutter: 0x6f9a3a, sign: (c) => { disc(c, 64, 70, 34, '#d8342c'); leaf(c, 74, 30); } },
  cheese: { roof: 0xb85a3a, plaster: 0xfbf3df, beam: 0x4e3320, shutter: 0x2f5f94, sign: (c) => wedge(c) },
  creamery: { roof: 0x55606f, plaster: 0xf0f4f6, beam: 0x5a3e2a, shutter: 0xc4473a, sign: (c) => churn(c) },
  stable: { roof: 'thatch', plaster: 0xefe2c4, beam: 0x63432a, shutter: 0x8a5a35, sign: (c) => shoe(c) },
};
// ---- the painted signs (simple shapes, no text: the world speaks in pictures)
function disc(c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.strokeStyle = '#2a170b'; c.lineWidth = 4; c.stroke(); }
function leaf(c: CanvasRenderingContext2D, x: number, y: number) { c.fillStyle = '#4f9a3a'; c.beginPath(); c.ellipse(x, y, 16, 8, -0.5, 0, Math.PI * 2); c.fill(); c.stroke(); c.fillStyle = '#5a3a22'; c.fillRect(62, 24, 5, 18); }
function wedge(c: CanvasRenderingContext2D) {
  c.fillStyle = '#ffd23f'; c.strokeStyle = '#2a170b'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(22, 96); c.lineTo(106, 96); c.lineTo(106, 52); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#e8b421'; for (const [x, y, r] of [[80, 84, 6], [96, 72, 5], [64, 90, 4]]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
}
function churn(c: CanvasRenderingContext2D) {
  c.fillStyle = '#dfe6ea'; c.strokeStyle = '#2a170b'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(40, 104); c.lineTo(88, 104); c.lineTo(84, 50); c.lineTo(74, 38); c.lineTo(54, 38); c.lineTo(44, 50); c.closePath(); c.fill(); c.stroke();
  c.fillRect(50, 26, 28, 12); c.strokeRect(50, 26, 28, 12); c.fillStyle = '#8fa3ad'; c.fillRect(42, 66, 44, 6);
}
function shoe(c: CanvasRenderingContext2D) {
  c.strokeStyle = '#2a170b'; c.lineWidth = 22; c.lineCap = 'round';
  c.beginPath(); c.arc(64, 60, 30, Math.PI * 0.85, Math.PI * 2.15, true); c.stroke();
  c.strokeStyle = '#b8bcc2'; c.lineWidth = 14; c.stroke();
  c.fillStyle = '#2a170b'; for (const a of [0.95, 1.35, 1.65, 2.05]) c.fillRect(64 + Math.cos(Math.PI * a) * 30 - 2, 60 - Math.sin(Math.PI * a) * 30 - 2, 4, 4);
}

// ---- textures (cached per colour pair)
const TEX = new Map<string, THREE.Texture>();
const once = (k: string, make: () => THREE.Texture) => { let t = TEX.get(k); if (!t) TEX.set(k, t = make()); return t; };
/** Half-timbering, 2.4 m × the wall height: plaster panels between a sill, a mid rail, a top plate, posts and braces. */
const timberTex = (plaster: number, beam: number) => once(`t${plaster}_${beam}`, () => canvasTex(256, 288, (c, w, h) => {
  const r = rnd(9);
  c.fillStyle = hex(plaster); c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { c.fillStyle = hex(plaster, 0.92 + r() * 0.1); c.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 4); }
  const b = hex(beam), bw = 18;
  c.fillStyle = b;
  c.fillRect(0, 0, w, bw * 0.8); c.fillRect(0, h - bw, w, bw); c.fillRect(0, h * 0.48, w, bw * 0.8);   // plate, sill, rail
  c.fillRect(0, 0, bw, h); c.fillRect(w / 2 - bw / 2, 0, bw, h);                                         // posts
  c.strokeStyle = b; c.lineWidth = bw * 0.8;
  c.beginPath(); c.moveTo(w / 2 + bw, h * 0.48); c.lineTo(w - bw / 2, bw); c.moveTo(bw, h - bw); c.lineTo(w / 2 - bw, h * 0.52); c.stroke();   // braces
  c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, bw * 0.8, w, 3); c.fillRect(0, h * 0.48 + bw * 0.8, w, 3);
}));
const thatchTex = () => once('thatch', () => canvasTex(256, 256, (c, w, h) => {
  const r = rnd(4);
  c.fillStyle = '#b98f3e'; c.fillRect(0, 0, w, h);
  for (let row = 0; row < 5; row++) {
    const y0 = row * h / 5;
    for (let i = 0; i < 220; i++) {
      const x = r() * w, len = 26 + r() * 26;
      c.strokeStyle = hex(0xd9ae55, 0.8 + r() * 0.35); c.lineWidth = 1.5 + r() * 1.5;
      c.beginPath(); c.moveTo(x, y0 + r() * 8); c.lineTo(x + (r() - 0.5) * 6, y0 + len + r() * 10); c.stroke();
    }
    c.fillStyle = 'rgba(70,45,15,0.35)'; c.fillRect(0, y0 + h / 5 - 4, w, 4);
  }
}));
const signTex = (k: CottageKind) => once('sign' + k, () => canvasTex(128, 128, (c, w, h) => {
  c.fillStyle = '#f3e3c2'; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#6b4a2e'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
  LOOKS[k].sign(c);
}));
const MATS = new Map<string, THREE.Material>();
const mat = (k: string, make: () => THREE.Material) => { let m = MATS.get(k); if (!m) MATS.set(k, m = make()); return m; };
const flat = (c: number) => mat('c' + c, () => toonMat(c));

interface Hole { c: number; w: number; y0: number; y1: number; door?: boolean }

export class Cottage {
  readonly kind: CottageKind;
  root = new THREE.Group();
  /** Hidden while my pig is inside (roof, gables, ceiling). */
  roofG = new THREE.Group();
  readonly x: number; readonly z: number; readonly yaw: number; readonly w: number; readonly d: number;
  readonly y0: number;
  private cos: number; private sin: number; private q: THREE.Quaternion;
  /** Furniture spots (local), placed by interiors.ts. */
  layout: HouseItem[] = [];
  /** Where a fireplace's smoke would go (the ridge: cottages have no fireplace) — interiors.ts reads it. */
  chimneyTop: THREE.Vector3;
  /** Just outside the door / just inside it (world). */
  door: THREE.Vector3; doorIn: THREE.Vector3;
  // (interiors.ts fills these on Bob's house; a cottage leaves them empty)
  bed: Prop | null = null; oven: Prop | null = null; fridge: Prop | null = null; table: Prop | null = null; chairs: Prop[] = [];
  private roofHandles: number[] = [];
  private skipOn = false;
  private wallBoxes: number[][] = [];

  constructor(scene: THREE.Scene, o: CottageOpts, ground: (x: number, z: number) => number) {
    this.kind = o.kind;
    this.x = o.x; this.z = o.z; this.yaw = o.yaw;
    this.w = o.w ?? (o.kind === 'stable' ? 9 : o.kind === 'cider' ? 8 : 7); this.d = o.d ?? 6;
    this.cos = Math.cos(o.yaw); this.sin = Math.sin(o.yaw);
    this.q = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, o.yaw);
    let top = -Infinity;
    const p = new THREE.Vector3();
    for (let a = -1; a <= 1; a += 0.25) for (let b = -1; b <= 1; b += 0.25) { this.toWorld(a * this.w / 2, b * this.d / 2, p); top = Math.max(top, ground(p.x, p.z)); }
    this.y0 = top + C.floor;
    this.root.position.set(o.x, this.y0, o.z); this.root.quaternion.copy(this.q);
    this.root.add(this.roofG);
    scene.add(this.root);
    this.door = this.toWorld(0, this.d / 2 + 1.6, new THREE.Vector3()); this.door.y = ground(this.door.x, this.door.z);
    this.doorIn = this.toWorld(0, this.d / 2 - 1.0, new THREE.Vector3()); this.doorIn.y = this.y0;
    this.chimneyTop = this.toWorld(0, 0, new THREE.Vector3()); this.chimneyTop.y = this.y0 + C.H + C.rise + 0.4;
    this.build();
    this.colliders();
    this.layout = LAYOUT[o.kind](this.w, this.d);
  }

  toWorld(lx: number, lz: number, out: THREE.Vector3) { return out.set(this.x + lx * this.cos + lz * this.sin, out.y, this.z - lx * this.sin + lz * this.cos); }
  toLocal(x: number, z: number) { const dx = x - this.x, dz = z - this.z; return [dx * this.cos - dz * this.sin, dx * this.sin + dz * this.cos]; }
  inside(p: THREE.Vector3, pad = 0) {
    const [lx, lz] = this.toLocal(p.x, p.z);
    return Math.abs(lx) < this.w / 2 - pad && Math.abs(lz) < this.d / 2 - pad && p.y < this.y0 + C.H + 0.3 && p.y > this.y0 - 1;
  }

  private build() {
    const look = LOOKS[this.kind], W = this.w, D = this.d, H = C.H, T = C.T;
    const M = new Mesher(), R = new Mesher();
    const outside = tiled(mat(`o${look.plaster}_${look.beam}`, () => toonMat(0xffffff, { map: timberTex(look.plaster, look.beam) })), 2.4, H);
    const inside = tiled(mat(`i${look.beam}`, () => toonMat(0xffffff, { map: timberTex(0xf7f0e2, look.beam) })), 2.4, H);
    const beam = flat(look.beam), wallTop = flat(0x6b4a2e), dark = flat(0x2b211b);
    const stone = tiled(mat('stone', () => toonMat(0xffffff, { map: stoneTex(0xa49c92) })), 0.9);
    const floor = tiled(mat('floor', () => toonMat(0xffffff, { map: plankTex(0xa8774a) })), 2);
    const roof = look.roof === 'thatch' ? tiled(mat('thatch', () => toonMat(0xffffff, { map: thatchTex() })), 1.6)
      : tiled(mat('sh' + look.roof, () => toonMat(0xffffff, { map: shingleTex(look.roof as number) })), 1);
    const roofEdge = flat(look.roof === 'thatch' ? 0x8a6428 : new THREE.Color(look.roof).multiplyScalar(0.7).getHex());
    const shutter = flat(look.shutter);

    // ---- walls: front (door + a window each side), back (2 windows), the gable ends (a window each)
    const win = (c: number, w = 1.0): Hole => ({ c, w, y0: 0.95, y1: 1.95 });
    const dw = this.kind === 'stable' ? 2.4 : C.door;
    type WallDef = { axis: 'x' | 'z'; at: number; from: number; to: number; holes: Hole[]; out: 1 | -1 };
    const walls: WallDef[] = [
      { axis: 'x', at: D / 2 - T / 2, from: -W / 2, to: W / 2, holes: [{ c: 0, w: dw, y0: 0, y1: C.doorH, door: true }, win(-W / 2 + 1.35), win(W / 2 - 1.35)], out: 1 },
      { axis: 'x', at: -D / 2 + T / 2, from: -W / 2, to: W / 2, holes: [win(-W / 4), win(W / 4)], out: -1 },
      { axis: 'z', at: -W / 2 + T / 2, from: -D / 2 + T, to: D / 2 - T, holes: [win(0, 0.9)], out: -1 },
      { axis: 'z', at: W / 2 - T / 2, from: -D / 2 + T, to: D / 2 - T, holes: [win(0, 0.9)], out: 1 },
    ];
    for (const wd of walls) {
      const cuts = new Set<number>([wd.from, wd.to]);
      for (const h of wd.holes) { cuts.add(h.c - h.w / 2); cuts.add(h.c + h.w / 2); }
      const cs = [...cuts].sort((a, b) => a - b), ht = T / 2;
      for (let i = 0; i < cs.length - 1; i++) {
        const a = cs[i], b = cs[i + 1]; if (b - a < 0.01) continue;
        const mid = (a + b) / 2, hole = wd.holes.find((h) => Math.abs(h.c - mid) < h.w / 2 - 1e-3);
        const spans: [number, number][] = hole ? [[0, hole.y0], [hole.y1, H]] : [[0, H]];
        for (const [y0, y1] of spans) {
          if (y1 - y0 < 0.01) continue;
          const top = y1 >= H - 1e-3 ? wallTop : beam, bottom = y0 > 0 ? beam : null;
          const po = wd.out > 0 ? outside : inside, ne = wd.out > 0 ? inside : outside;
          if (wd.axis === 'x') { M.box(a, y0, wd.at - ht, b, y1, wd.at + ht, { pz: po, nz: ne, py: top, ny: bottom }); this.wallBoxes.push([mid, (y0 + y1) / 2, wd.at, (b - a) / 2, (y1 - y0) / 2, ht]); }
          else { M.box(wd.at - ht, y0, a, wd.at + ht, y1, b, { px: po, nx: ne, py: top, ny: bottom }); this.wallBoxes.push([wd.at, (y0 + y1) / 2, mid, ht, (y1 - y0) / 2, (b - a) / 2]); }
        }
        if (hole) {   // the jambs
          const atA = Math.abs(a - (hole.c - hole.w / 2)) < 1e-3, atB = Math.abs(b - (hole.c + hole.w / 2)) < 1e-3;
          if (wd.axis === 'x') {
            if (atA) M.quad(beam, V(1, 0, 0), V(a, hole.y0, wd.at - ht), V(a, hole.y0, wd.at + ht), V(a, hole.y1, wd.at + ht), V(a, hole.y1, wd.at - ht));
            if (atB) M.quad(beam, V(-1, 0, 0), V(b, hole.y0, wd.at - ht), V(b, hole.y0, wd.at + ht), V(b, hole.y1, wd.at + ht), V(b, hole.y1, wd.at - ht));
          } else {
            if (atA) M.quad(beam, V(0, 0, 1), V(wd.at - ht, hole.y0, a), V(wd.at + ht, hole.y0, a), V(wd.at + ht, hole.y1, a), V(wd.at - ht, hole.y1, a));
            if (atB) M.quad(beam, V(0, 0, -1), V(wd.at - ht, hole.y0, b), V(wd.at + ht, hole.y0, b), V(wd.at + ht, hole.y1, b), V(wd.at - ht, hole.y1, b));
          }
        }
      }
      // shutters + a sill on the outside of each window, a lintel beam over every hole
      const f = wd.at + wd.out * ht;
      const put = (s0: number, s1: number, y0: number, y1: number, depth: number, m: THREE.Material) => {
        const d0 = Math.min(f, f + wd.out * depth), d1 = Math.max(f, f + wd.out * depth);
        if (wd.axis === 'x') M.box(s0, y0, d0, s1, y1, d1, m); else M.box(d0, y0, s0, d1, y1, s1, m);
      };
      for (const h of wd.holes) {
        const s0 = h.c - h.w / 2, s1 = h.c + h.w / 2;
        put(s0 - 0.14, s1 + 0.14, h.y1, h.y1 + 0.16, 0.05, beam);
        if (h.door) continue;
        put(s0 - 0.08, s1 + 0.08, h.y0 - 0.08, h.y0, 0.12, beam);
        const sw = h.w / 2;
        put(s0 - sw - 0.06, s0 - 0.06, h.y0, h.y1, 0.05, shutter); put(s1 + 0.06, s1 + sw + 0.06, h.y0, h.y1, 0.05, shutter);
        put(s0 - sw - 0.06 + 0.06, s0 - 0.12, (h.y0 + h.y1) / 2 - 0.04, (h.y0 + h.y1) / 2 + 0.04, 0.075, dark);   // shutter battens
        put(s1 + 0.12, s1 + sw, (h.y0 + h.y1) / 2 - 0.04, (h.y0 + h.y1) / 2 + 0.04, 0.075, dark);
      }
    }
    // corner posts, the stone plinth (outside faces), the floor, a step at the door
    for (const [cx, cz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) M.box(cx - 0.14, 0, cz - 0.14, cx + 0.14, H, cz + 0.14, beam);
    M.box(-W / 2 - 0.08, -1.2, -D / 2 - 0.08, W / 2 + 0.08, 0.05, D / 2 + 0.08, { px: stone, nx: stone, pz: stone, nz: stone });
    M.quad(floor, V(0, 1, 0), V(-W / 2, 0, D / 2), V(W / 2, 0, D / 2), V(W / 2, 0, -D / 2), V(-W / 2, 0, -D / 2));
    M.box(-dw / 2 - 0.2, -1.2, D / 2 + 0.08, dw / 2 + 0.2, -0.08, D / 2 + 0.75, { py: stone, px: stone, nx: stone, pz: stone });
    // one door leaf swung open against the front wall; the sign on a bracket over the door
    {
      const lw = dw / 2 - 0.02, g = new THREE.BoxGeometry(lw, C.doorH - 0.04, 0.07); g.translate(-lw / 2, (C.doorH - 0.04) / 2, 0);
      M.geo(flat(new THREE.Color(look.beam).multiplyScalar(1.35).getHex()), g, place(-dw / 2, 0.02, D / 2 + 0.06, 0, -2.8 + Math.PI, 0));
      M.geo(dark, new THREE.BoxGeometry(0.05, 0.05, 0.75), place(dw / 2 + 0.35, C.doorH + 0.35, D / 2 + 0.38));
      const sm = mat('sm' + this.kind, () => toonMat(0xffffff, { map: signTex(this.kind) }));
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.62), [flat(0x6b4a2e), flat(0x6b4a2e), flat(0x6b4a2e), flat(0x6b4a2e), flat(0x6b4a2e), flat(0x6b4a2e)]);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.58), sm);
      sign.position.set(dw / 2 + 0.35, C.doorH - 0.05, D / 2 + 0.55); face.position.set(0.03, 0, 0); face.rotation.y = Math.PI / 2;
      const face2 = face.clone(); face2.position.x = -0.03; face2.rotation.y = -Math.PI / 2;
      sign.add(face, face2); sign.castShadow = true; this.root.add(sign);
    }
    // ---- the roof (ridge along x), gables, the ceiling: its own group (hidden while my pig is inside)
    const k = C.rise / (D / 2), tv = C.slab * Math.sqrt(1 + k * k), Xr = W / 2 + C.overSide, Ze = D / 2 + C.over;
    const yU = (z: number) => H + C.rise - k * Math.abs(z), slopeLen = Ze * Math.sqrt(1 + k * k);
    const sv = look.roof === 'thatch' ? 1.6 : 1;
    for (const sd of [-1, 1]) {
      const n = V(0, 1, sd * k).normalize();
      R.quad(roof, n, V(-Xr, yU(0) + tv, 0), V(Xr, yU(0) + tv, 0), V(Xr, yU(Ze) + tv, sd * Ze), V(-Xr, yU(Ze) + tv, sd * Ze), [-Xr / sv, slopeLen / sv, Xr / sv, slopeLen / sv, Xr / sv, 0, -Xr / sv, 0]);
      R.quad(roofEdge, n.clone().negate(), V(-Xr, yU(0), 0), V(Xr, yU(0), 0), V(Xr, yU(Ze), sd * Ze), V(-Xr, yU(Ze), sd * Ze));
      R.quad(roofEdge, V(0, 0, sd), V(-Xr, yU(Ze), sd * Ze), V(Xr, yU(Ze), sd * Ze), V(Xr, yU(Ze) + tv, sd * Ze), V(-Xr, yU(Ze) + tv, sd * Ze));
      for (const sx of [-1, 1]) R.quad(roofEdge, V(sx, 0, 0), V(sx * Xr, yU(0), 0), V(sx * Xr, yU(Ze), sd * Ze), V(sx * Xr, yU(Ze) + tv, sd * Ze), V(sx * Xr, yU(0) + tv, 0));
    }
    R.box(-Xr - 0.05, yU(0) + tv - 0.08, -0.2, Xr + 0.05, yU(0) + tv + 0.14, 0.2, roofEdge);   // ridge
    for (const sx of [-1, 1]) {
      const x = sx * W / 2;
      R.tri(outside, V(sx, 0, 0), V(x, H, -D / 2), V(x, H, D / 2), V(x, H + C.rise, 0));
      R.tri(inside, V(-sx, 0, 0), V(x - sx * T, H, -D / 2), V(x - sx * T, H, D / 2), V(x - sx * T, H + C.rise, 0));
      R.geo(beam, new THREE.BoxGeometry(0.05, 0.16, D), place(x + sx * 0.02, H + 0.05, 0));
    }
    R.quad(flat(0xe9dcc4), V(0, -1, 0), V(-W / 2, H, -D / 2), V(W / 2, H, -D / 2), V(W / 2, H, D / 2), V(-W / 2, H, D / 2));
    for (let x = -W / 2 + 1.2; x < W / 2 - 0.6; x += 1.6) R.box(x - 0.09, H - 0.18, -D / 2, x + 0.09, H, D / 2, beam);   // ceiling joists
    M.build(this.root);
    R.build(this.roofG);
  }

  private colliders() {
    const W = this.w, D = this.d, H = C.H, c = new THREE.Vector3(), h = new THREE.Vector3();
    const put = (lx: number, ly: number, lz: number, hx: number, hy: number, hz: number) => { this.toWorld(lx, lz, c); c.y = this.y0 + ly; return staticBox(c, h.set(hx, hy, hz), this.yaw); };
    for (const [x, y, z, hx, hy, hz] of this.wallBoxes) put(x, y, z, hx, hy, hz);
    put(0, -0.6, 0, W / 2 + 0.08, 0.6, D / 2 + 0.08);   // floor + plinth
    const dw = this.kind === 'stable' ? 2.4 : C.door;
    put(0, -0.64, D / 2 + 0.415, dw / 2 + 0.2, 0.56, 0.335);   // the step
    const k = C.rise / (D / 2), Xr = W / 2 + C.overSide, Ze = D / 2 + C.over, ang = Math.atan(k), len = Ze / Math.cos(ang), t = C.slab;
    for (const sd of [-1, 1]) {
      const cy = H + C.rise - k * Ze / 2 + t / 2 / Math.cos(ang);
      const q = this.q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), sd * ang));
      this.toWorld(0, sd * Ze / 2, c); c.y = this.y0 + cy;
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(c.x, c.y, c.z).setRotation(q));
      this.roofHandles.push(world.createCollider(RAPIER.ColliderDesc.cuboid(Xr, t / 2, len / 2).setFriction(0.5).setCollisionGroups(groups(L.STATIC)), body).handle);
    }
    this.roofHandles.push(put(0, H + 0.05, 0, W / 2, 0.05, D / 2).collider(0).handle);
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - C.T / 2), pts: number[] = [];
      for (const dx of [-C.T / 2, C.T / 2]) for (const [pz, py] of [[-D / 2, H], [D / 2, H], [0, H + C.rise]]) pts.push(x + dx, py, pz);
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(this.x, this.y0, this.z).setRotation(this.q));
      const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
      if (desc) this.roofHandles.push(world.createCollider(desc.setCollisionGroups(groups(L.STATIC)), body).handle);
    }
  }

  /** Every frame: the roof hides while my pig is inside (third person) and the camera stops bumping into it. */
  render(me: Pig | null, fp: boolean) {
    const inside = !!me && !me.out && !fp && this.inside(me.pos, -0.2);
    this.roofG.visible = !inside;
    if (inside !== this.skipOn) {
      this.skipOn = inside;
      for (const h of this.roofHandles) { if (inside) G.camSkip.add(h); else G.camSkip.delete(h); }
    }
  }
}

/** What stands in each cottage (local spots; interiors.ts `furnishHouse`; `loose` = a prop on the floor). */
const LAYOUT: Record<CottageKind, (W: number, D: number) => HouseItem[]> = {
  // the cider house: barrels down the left wall, crates, a tasting table, shelves at the back
  cider: (W, D) => {
    const iL = -W / 2 + C.T, iR = W / 2 - C.T, iB = -D / 2 + C.T, E = Math.PI / 2;
    return [
      { id: 'shelf', x: -1.2, z: iB, yaw: 0, wall: true, tag: 'sh1' },
      { id: 'shelf2', x: 1.2, z: iB, yaw: 0, wall: true },
      { top: 'sh1', prop: 'mug', dx: 0.3 },
      { loose: 'barrel', x: iL + 0.55, z: -1.6, yaw: 0 }, { loose: 'barrel', x: iL + 0.55, z: -0.5, yaw: 0.6 }, { loose: 'barrel', x: iL + 0.55, z: 0.6, yaw: 1.2 },
      { loose: 'crate', x: iR - 0.55, z: -1.9, yaw: 0.2 }, { loose: 'veggieCrate', x: iR - 0.5, z: -0.9, yaw: -0.3 },
      { table: 'tableS', x: 1.4, z: 0.9, yaw: 0, chairs: ['stool', 'stool'] },
      { id: 'trash', x: iR - 0.35, z: D / 2 - 0.6, yaw: 0 },
      { rug: 'Carpet_1', x: 0, z: 0, yaw: E, width: 1.6 },
    ];
  },
  // the cheese maker's cottage: a bed in the corner, a stove + sink, a table, cheeses on the shelves
  cheese: (W, D) => {
    const iL = -W / 2 + C.T, iR = W / 2 - C.T, iB = -D / 2 + C.T, E = Math.PI / 2;
    return [
      { id: 'bed', x: -W / 2 + 1.3, z: iB, yaw: 0, wall: true },
      { id: 'nightstand', x: -W / 2 + 2.7, z: iB, yaw: 0, wall: true, tag: 'ns' },
      { top: 'ns', id: 'deskLamp' },
      { row: ['oven', 'kSink', 'kDrawers'], x: iR, z: -D / 2 + C.T + 0.05, yaw: -E, dir: [0, 1] },
      { id: 'shelf', x: 0.9, z: iB, yaw: 0, wall: true, tag: 'sh' },
      { top: 'sh', prop: 'cheese' },
      { table: 'tableS', x: -0.6, z: 1.0, yaw: 0, chairs: ['chair1', 'chair2'] },
      { loose: 'cheeseWheel', x: iL + 0.5, z: 1.4, yaw: E },
      { loose: 'ham', x: 0.6, z: -1.0, yaw: 0.4 },
      { id: 'plant4', x: iL + 0.35, z: D / 2 - 0.55, yaw: 0 },
      { rug: 'Carpet_Round', x: -0.6, z: 1.0, yaw: 0, width: 1.8 },
    ];
  },
  // the creamery: milk churns, a work table, cheese wheels maturing on the shelves, the sink
  creamery: (W, D) => {
    const iL = -W / 2 + C.T, iR = W / 2 - C.T, iB = -D / 2 + C.T, E = Math.PI / 2;
    return [
      { loose: 'milkChurn', x: iL + 0.45, z: -1.8, yaw: 0 }, { loose: 'milkChurn', x: iL + 0.45, z: -1.0, yaw: 0.5 }, { loose: 'milkChurn', x: iL + 0.45, z: -0.2, yaw: 1 },
      { id: 'shelf', x: 0, z: iB, yaw: 0, wall: true, tag: 'sh' },
      { top: 'sh', prop: 'cheese' },
      { row: ['kSink', 'kCab'], x: iR, z: -D / 2 + C.T + 0.05, yaw: -E, dir: [0, 1] },
      { table: 'tableS', x: 0.5, z: 0.7, yaw: 0, chairs: ['stool', 'stool'] },
      { loose: 'cheeseWheel', x: iR - 0.6, z: 1.3, yaw: 0 },
      { id: 'drawer1', x: iL, z: 1.4, yaw: E, wall: true },
    ];
  },
  // the stable: hay, a stable hand's bunk, a barrel, a crate, a shovel
  stable: (W, D) => {
    const iL = -W / 2 + C.T, iR = W / 2 - C.T, iB = -D / 2 + C.T;
    return [
      { id: 'bunk', x: iR - 1.1, z: iB, yaw: 0, wall: true },
      { loose: 'hay', x: iL + 0.7, z: -1.9, yaw: 0 }, { loose: 'hay', x: iL + 0.7, z: -0.8, yaw: 0.1 }, { loose: 'hay', x: iL + 1.8, z: -1.9, yaw: -0.1 },
      { loose: 'barrel', x: iR - 0.5, z: 0.4, yaw: 0 }, { loose: 'crate', x: iR - 0.5, z: 1.4, yaw: 0.3 },
      { loose: 'shovel', x: -0.4, z: -1.6, yaw: 1.2 },
      { id: 'stool', x: 0.8, z: -0.2, yaw: 0 },
    ];
  },
};
