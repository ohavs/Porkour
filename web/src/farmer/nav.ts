import * as THREE from 'three';
import { RAPIER, world, L, WALKABLE } from '../core/physics';
import type { Terrain, Rect } from '../world/terrain';

/**
 * Walkability grid for the farmer (0.5 m cells, baked from the static colliders), A* (8-way, no corner cutting)
 * + line-of-sight smoothing.
 */
export class Nav {
  readonly cell = 0.5;
  x0: number; z0: number; w: number; h: number;
  blocked: Uint8Array;
  /** Cells in a river / stream with no bridge deck over them: walkable, but Bob would rather cross on a bridge. */
  wet: Uint8Array;
  /** Cells inside soft cover (bushes, corn, wheat): walkable, but Bob goes round them unless that's where he's going. */
  soft: Uint8Array;
  private g: Float32Array; private f: Float32Array; private from: Int32Array; private stamp: Uint32Array; private closed: Uint32Array;
  private gen = 1;

  constructor(area: Rect, private terrain: Terrain, radius = 0.48) {
    this.x0 = area.x0; this.z0 = area.z0;
    this.w = Math.ceil((area.x1 - area.x0) / this.cell); this.h = Math.ceil((area.z1 - area.z0) / this.cell);
    const n = this.w * this.h;
    this.blocked = new Uint8Array(n);
    this.wet = new Uint8Array(n);
    this.soft = new Uint8Array(n);
    this.g = new Float32Array(n); this.f = new Float32Array(n); this.from = new Int32Array(n);
    this.stamp = new Uint32Array(n); this.closed = new Uint32Array(n);
    this.rasterize(radius);
  }

  /**
   * Bake: sample every static collider (boxes, cylinders, building trimeshes) every 0.2 m; a sample between
   * 0.35 and 2.05 m above the ground blocks every cell whose centre is within `radius` of it. Pure JS, ~50 ms.
   */
  private rasterize(R: number) {
    const ground = this.terrain.collider, cs = this.cell, W = this.w, H = this.h, R2 = R * R;
    const q = new THREE.Quaternion(), t = new THREE.Vector3(), p = new THREE.Vector3();
    const mark = (x: number, y: number, z: number) => {
      const rel = y - this.terrain.height(x, z);
      if (rel < 0.35 || rel > 2.05) return;
      const ci = Math.floor((x - this.x0) / cs), cj = Math.floor((z - this.z0) / cs);
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const dx = this.x0 + (i + 0.5) * cs - x, dz = this.z0 + (j + 0.5) * cs - z;
        if (dx * dx + dz * dz <= R2) this.blocked[j * W + i] = 1;
      }
    };
    const local = (lx: number, ly: number, lz: number) => { p.set(lx, ly, lz).applyQuaternion(q).add(t); mark(p.x, p.y, p.z); };
    const decks: RAPIER.Collider[] = [];
    const steps = (len: number) => Math.max(1, Math.ceil(len / 0.2));
    world.forEachCollider((c) => {
      if (c.handle === ground.handle || !c.parent()?.isFixed() || !c.isEnabled()) return;
      if (WALKABLE.has(c.handle)) { decks.push(c); return; }
      if (((c.collisionGroups() >>> 16) & L.STATIC) === 0) return;
      const ct = c.translation(), cr = c.rotation();
      t.set(ct.x, ct.y, ct.z); q.set(cr.x, cr.y, cr.z, cr.w);
      const type = c.shapeType();
      if (type === RAPIER.ShapeType.Cuboid) {
        const he = c.halfExtents();
        const nx = steps(he.x * 2), ny = steps(he.y * 2), nz = steps(he.z * 2);
        for (let a = 0; a <= nx; a++) for (let b = 0; b <= ny; b++) for (let d = 0; d <= nz; d++) {
          if (a > 0 && a < nx && d > 0 && d < nz && b > 0 && b < ny) continue;   // the shell is enough
          local(-he.x + (2 * he.x * a) / nx, -he.y + (2 * he.y * b) / ny, -he.z + (2 * he.z * d) / nz);
        }
      } else if (type === RAPIER.ShapeType.Cylinder || type === RAPIER.ShapeType.Ball || type === RAPIER.ShapeType.Capsule) {
        const r = c.radius(), hh = type === RAPIER.ShapeType.Ball ? 0 : c.halfHeight();
        const ny = steps(hh * 2), na = Math.max(8, Math.ceil((Math.PI * 2 * r) / 0.2));
        for (let b = 0; b <= ny; b++) {
          const y = -hh + (ny ? (2 * hh * b) / ny : 0);
          for (let a = 0; a < na; a++) local(Math.cos((a / na) * 6.283) * r, y, Math.sin((a / na) * 6.283) * r);
        }
      } else if (type === RAPIER.ShapeType.TriMesh) {
        const v = c.vertices(), idx = c.indices();
        if (!idx) return;
        const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
        for (let k = 0; k < idx.length; k += 3) {
          A.fromArray(v, idx[k] * 3).applyQuaternion(q).add(t);
          B.fromArray(v, idx[k + 1] * 3).applyQuaternion(q).add(t);
          C.fromArray(v, idx[k + 2] * 3).applyQuaternion(q).add(t);
          // (relative to the ground under it: buildings on the hills stand well above 3 m — s25 fix, their walls were missing)
          const ymin = Math.min(A.y, B.y, C.y), ymax = Math.max(A.y, B.y, C.y), gh = this.terrain.height((A.x + B.x + C.x) / 3, (A.z + B.z + C.z) / 3);
          if (ymax < gh - 1 || ymin > gh + 3) continue;
          const n = steps(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)));
          for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) {
            const u = a / n, w = b / n, z = 1 - u - w;
            mark(A.x * u + B.x * w + C.x * z, A.y * u + B.y * w + C.y * z, A.z * u + B.z * w + C.z * z);
          }
        }
      }
    });
    // water you'd wade through (rivers, streams, marsh) — minus where a bridge / boardwalk / stone stands over it
    const T = this.terrain, e = 0.3;
    if (T.waters.length) {
      const deck = new Uint8Array(W * H);
      const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
      const put = (x: number, z: number) => { const k = this.idx(x, z); if (k >= 0) deck[k] = 1; };
      for (const c of decks) {
        const ct = c.translation();
        if (c.shapeType() === RAPIER.ShapeType.TriMesh) {
          const v = c.vertices(), idx = c.indices(); if (!idx) continue;
          for (let k = 0; k < idx.length; k += 3) {
            A.fromArray(v, idx[k] * 3); B.fromArray(v, idx[k + 1] * 3); C.fromArray(v, idx[k + 2] * 3);
            const n = steps(Math.max(A.distanceTo(B), B.distanceTo(C), C.distanceTo(A)));
            for (let a = 0; a <= n; a++) for (let b = 0; b <= n - a; b++) { const u = a / n, w = b / n, z = 1 - u - w; put(ct.x + A.x * u + B.x * w + C.x * z, ct.z + A.z * u + B.z * w + C.z * z); }
          }
        } else {
          const r = c.radius?.() ?? 0.5;
          for (let dz = -r; dz <= r; dz += 0.25) for (let dx = -r; dx <= r; dx += 0.25) if (dx * dx + dz * dz <= r * r) put(ct.x + dx, ct.z + dz);
        }
      }
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const k = j * W + i;
        if (!deck[k] && T.waterAt(this.x0 + (i + 0.5) * cs, this.z0 + (j + 0.5) * cs) > 0.12) this.wet[k] = 1;
      }
    }
    // ground too steep to walk (terrace walls, the sides of ramps, steep hills)
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = this.x0 + (i + 0.5) * cs, z = this.z0 + (j + 0.5) * cs;
      const gx = (T.height(x + e, z) - T.height(x - e, z)) / (2 * e), gz = (T.height(x, z + e) - T.height(x, z - e)) / (2 * e);
      if (gx * gx + gz * gz > 0.95 * 0.95) this.blocked[j * W + i] = 1;
    }
  }

  /**
   * Soft cover (world/cover.ts) into the grid: bushes / fields cost more (he walks round them, still searches in them),
   * maze walls block. Call once the farm's cover is in.
   */
  addCover(cover: { at(p: THREE.Vector3, pad?: number): { wall?: boolean; kind: string } | null }) {
    const cs = this.cell, p = new THREE.Vector3();
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) {
      const x = this.x0 + (i + 0.5) * cs, z = this.z0 + (j + 0.5) * cs;
      p.set(x, this.terrain.height(x, z) + 0.3, z);
      const c = cover.at(p, 0.15);
      if (!c || c.kind === 'hay') continue;
      if (c.wall) this.blocked[j * this.w + i] = 1; else this.soft[j * this.w + i] = 1;
    }
  }

  idx(x: number, z: number) {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return -1;
    return j * this.w + i;
  }
  /** Mark a (rotated) box as blocked: big furniture nav can't see (dynamic props), so paths go round it. */
  blockBox(cx: number, cz: number, hx: number, hz: number, yaw: number) {
    const c = Math.cos(yaw), sn = Math.sin(yaw), R = Math.hypot(hx, hz), set: number[] = [];
    for (let z = cz - R; z <= cz + R; z += this.cell * 0.5) for (let x = cx - R; x <= cx + R; x += this.cell * 0.5) {
      const dx = x - cx, dz = z - cz, lx = dx * c - dz * sn, lz = dx * sn + dz * c;
      if (Math.abs(lx) > hx || Math.abs(lz) > hz) continue;
      const k = this.idx(x, z); if (k >= 0 && !this.blocked[k]) { this.blocked[k] = 1; set.push(k); }
    }
    return set;   // (the cells it newly blocked: a caller can undo them)
  }
  /** Free cells reachable (4-way) from (x, z) inside the square of half-size r round (cx, cz). */
  reachIn(x: number, z: number, cx: number, cz: number, r: number) {
    const seen = new Set<number>(), s0 = this.idx(x, z);
    if (s0 < 0 || this.blocked[s0]) return seen;
    const i0 = Math.floor((cx - r - this.x0) / this.cell), i1 = Math.floor((cx + r - this.x0) / this.cell);
    const j0 = Math.floor((cz - r - this.z0) / this.cell), j1 = Math.floor((cz + r - this.z0) / this.cell);
    const q = [s0]; seen.add(s0);
    while (q.length) {
      const k = q.pop()!, i = k % this.w, j = (k / this.w) | 0;
      for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (a < i0 || a > i1 || b < j0 || b > j1 || a < 0 || b < 0 || a >= this.w || b >= this.h) continue;
        const n = b * this.w + a; if (this.blocked[n] || seen.has(n)) continue;
        seen.add(n); q.push(n);
      }
    }
    return seen;
  }
  free(x: number, z: number) { const k = this.idx(x, z); return k >= 0 && !this.blocked[k]; }
  center(k: number, out = new THREE.Vector3()) {
    const i = k % this.w, j = (k / this.w) | 0;
    const x = this.x0 + (i + 0.5) * this.cell, z = this.z0 + (j + 0.5) * this.cell;
    return out.set(x, this.terrain.height(x, z), z);
  }

  /** Closest walkable cell centre to a point (spiral search), or null. */
  nearestFree(x: number, z: number, maxR = 8, grid?: Uint8Array): THREE.Vector3 | null {
    const B = grid ?? this.blocked;
    { const k = this.idx(x, z); if (k >= 0 && !B[k]) return this.center(k); }
    const ci = Math.floor((x - this.x0) / this.cell), cj = Math.floor((z - this.z0) / this.cell);
    const R = Math.ceil(maxR / this.cell);
    let best = -1, bd = Infinity;
    for (let r = 1; r <= R; r++) {
      for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= this.w || j >= this.h || B[j * this.w + i]) continue;
        const d = di * di + dj * dj;
        if (d < bd) { bd = d; best = j * this.w + i; }
      }
      if (best >= 0) return this.center(best);
    }
    return null;
  }

  /** Straight walkable line between two points (samples every quarter cell). */
  los(ax: number, az: number, bx: number, bz: number, grid?: Uint8Array) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (this.cell * 0.5));
    if (grid) {   // a car's grid: only its own cells block
      for (let s = 0; s <= n; s++) { const t = n ? s / n : 0, k = this.idx(ax + (bx - ax) * t, az + (bz - az) * t); if (k < 0 || grid[k]) return false; }
      return true;
    }
    const k0 = this.idx(ax, az), dry = k0 < 0 || !this.wet[k0], open = k0 < 0 || !this.soft[k0];   // (already in the water / a bush: on is fine)
    for (let s = 0; s <= n; s++) {
      const t = n ? s / n : 0;
      const k = this.idx(ax + (bx - ax) * t, az + (bz - az) * t);
      if (k < 0 || this.blocked[k] || (dry && this.wet[k]) || (open && this.soft[k])) return false;
    }
    return true;
  }

  /**
   * A grid for something wider than Bob (a car): blocked + wet cells grown by `r` m (soft cover is fine: a jeep drives
   * through a bush). Use it with `los` / `path` / `nearestFree` (their `grid` argument).
   */
  grow(r: number, slope = 0): Uint8Array {
    const W = this.w, H = this.h, R = Math.ceil(r / this.cell), R2 = (r / this.cell) ** 2, out = new Uint8Array(W * H);
    const off: number[][] = [];
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) if (di * di + dj * dj <= R2) off.push([di, dj]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i;
      if (!this.blocked[k] && !this.wet[k]) continue;
      for (const [di, dj] of off) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < W && b < H) out[b * W + a] = 1; }
    }
    // ground too steep for wheels (a terrace wall, a hillside): > ~24°
    if (slope > 0) {
      const T = this.terrain, cs = this.cell;
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const x = this.x0 + (i + 0.5) * cs, z = this.z0 + (j + 0.5) * cs;
        const gx = T.height(x + 0.5, z) - T.height(x - 0.5, z), gz = T.height(x, z + 0.5) - T.height(x, z - 0.5);
        if (Math.hypot(gx, gz) > slope) for (const [di, dj] of off) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < W && b < H) out[b * W + a] = 1; }
      }
    }
    // the grid's own edge (the outer fence's line) blocks too
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (i < R || j < R || i >= W - R || j >= H - R) out[j * W + i] = 1;
    return out;
  }
  /** Cells reachable from (x, z) on a grid (flood fill): 1 = reachable. */
  reach(x: number, z: number, grid: Uint8Array): Uint8Array {
    const W = this.w, H = this.h, out = new Uint8Array(W * H), k0 = this.idx(x, z);
    if (k0 < 0 || grid[k0]) return out;
    const q = new Int32Array(W * H); let a = 0, b = 0; q[b++] = k0; out[k0] = 1;
    while (a < b) {
      const k = q[a++], i = k % W, j = (k / W) | 0;
      if (i > 0 && !out[k - 1] && !grid[k - 1]) { out[k - 1] = 1; q[b++] = k - 1; }
      if (i < W - 1 && !out[k + 1] && !grid[k + 1]) { out[k + 1] = 1; q[b++] = k + 1; }
      if (j > 0 && !out[k - W] && !grid[k - W]) { out[k - W] = 1; q[b++] = k - W; }
      if (j < H - 1 && !out[k + W] && !grid[k + W]) { out[k + W] = 1; q[b++] = k + W; }
    }
    return out;
  }

  /** A* path from → to (both snapped to walkable cells). Returns smoothed waypoints (excluding the start) or null. */
  path(from: THREE.Vector3, to: THREE.Vector3, maxIter = 60000, grid?: Uint8Array, cost?: Uint8Array): THREE.Vector3[] | null {
    const B = grid ?? this.blocked, wet = grid ? null : this.wet, soft = grid ? null : this.soft;
    const a = this.nearestFree(from.x, from.z, 3, grid), b = this.nearestFree(to.x, to.z, 6, grid);
    if (!a || !b) return null;
    const s = this.idx(a.x, a.z), e = this.idx(b.x, b.z);
    if (s === e) return [b];
    const gen = ++this.gen, W = this.w, H = this.h;
    const ei = e % W, ej = (e / W) | 0;
    const hfn = (k: number) => {
      const dx = Math.abs((k % W) - ei), dz = Math.abs(((k / W) | 0) - ej);
      return (dx + dz + (Math.SQRT2 - 2) * Math.min(dx, dz));
    };
    const heap: number[] = [];
    const push = (k: number) => {
      heap.push(k); let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (this.f[heap[p]] <= this.f[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last; let i = 0;
        for (;;) {
          const l = i * 2 + 1, r = l + 1; let m = i;
          if (l < heap.length && this.f[heap[l]] < this.f[heap[m]]) m = l;
          if (r < heap.length && this.f[heap[r]] < this.f[heap[m]]) m = r;
          if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
        }
      }
      return top;
    };
    this.stamp[s] = gen; this.g[s] = 0; this.f[s] = hfn(s); this.from[s] = -1; push(s);
    let found = false, it = 0;
    while (heap.length && it++ < maxIter) {
      const k = pop();
      if (this.closed[k] === gen) continue;
      this.closed[k] = gen;
      if (k === e) { found = true; break; }
      const i = k % W, j = (k / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue;
        const nk = nj * W + ni;
        if (B[nk] || this.closed[nk] === gen) continue;
        if (di && dj && (B[j * W + ni] || B[nj * W + i])) continue;
        const ng = this.g[k] + (di && dj ? Math.SQRT2 : 1) * (cost ? cost[nk] || 1 : wet?.[nk] ? 6 : soft?.[nk] ? 4 : 1);   // wading: only if no bridge is near; bushes: round them
        if (this.stamp[nk] === gen && ng >= this.g[nk]) continue;
        this.stamp[nk] = gen; this.g[nk] = ng; this.f[nk] = ng + hfn(nk) * 1.05; this.from[nk] = k; push(nk);
      }
    }
    if (!found) return null;
    const cells: number[] = [];
    for (let k = e; k !== -1; k = this.from[k]) cells.push(k);
    cells.reverse();
    // string pulling: keep only the corners we cannot see past
    const pts = cells.map((k) => this.center(k));
    pts[0].copy(a);
    const out: THREE.Vector3[] = [];
    let anchor = pts[0], i = 0;
    while (i < pts.length - 1) {
      let j = i + 1;
      while (j + 1 < pts.length && this.los(anchor.x, anchor.z, pts[j + 1].x, pts[j + 1].z, grid)) j++;
      out.push(pts[j]); anchor = pts[j]; i = j;
    }
    return out;
  }
}

/**
 * Steering round obstacles for anything that walks / flies straight at a goal (the dog, the bull, bee swarms): the
 * goal itself while there's a clear line to it, else the next waypoint of a path on the nav grid (re-planned every
 * 0.7 s or when the goal moves > 1.5 m).
 */
export class NavFollow {
  private path: THREE.Vector3[] | null = null; private i = 0; private t = 0; private to = new THREE.Vector3();
  goal(nav: Pick<Nav, 'los' | 'path'> | null | undefined, now: number, p: { x: number; y: number; z: number }, T: THREE.Vector3, iters = 8000): THREE.Vector3 {
    if (!nav || Math.hypot(T.x - p.x, T.z - p.z) < 1.5 || nav.los(p.x, p.z, T.x, T.z)) { this.path = null; return T; }
    if (!this.path || now > this.t || Math.hypot(this.to.x - T.x, this.to.z - T.z) > 1.5) {
      this.path = nav.path(new THREE.Vector3(p.x, p.y, p.z), T, iters); this.i = 0; this.t = now + 0.7; this.to.copy(T);
    }
    const P = this.path;
    if (!P?.length) return T;
    while (this.i < P.length - 1 && Math.hypot(P[this.i].x - p.x, P[this.i].z - p.z) < 0.9) this.i++;
    return P[this.i];
  }
  clear() { this.path = null; }
}
