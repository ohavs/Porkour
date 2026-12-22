import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Synced } from '../core/synced';
import { G, ADMIN } from '../game/ctx';
import { emptyInput, type PigInput, type RemotePose } from '../pig/pig';
import type { Game } from '../game/game';
import type { Online } from './online';
import { Writer, Reader } from './codec';
import { FARM_IDS, farmId } from '../world/farms';

/**
 * Online play, host-authoritative (the model of Human: Fall Flat / Gang Beasts style physics co-op):
 * the host's browser runs the whole simulation; players send their controls (inputs) and receive the world
 * as compact binary snapshots 30×/s — only what changed since the last snapshot that player confirmed having (acked
 * deltas, like Quake 3 / Source): a lost snapshot is just skipped (they ride an unreliable channel when the link is
 * direct), the next one still decodes; keyframes (reliable) on join / after a long gap. Players render the world ~70–120 ms in the past, interpolating between two snapshots (smooth even
 * with jittery networks). Sounds, particles and game events that happen in the host's simulation are recorded and
 * replayed on the players' machines.
 */

/** Something whose state goes over the network. */
export interface NetEnt {
  body?: RAPIER.RigidBody;
  synced?: Synced;
  netState?(n: number[], s: string[]): void;
  /** Player side: state of the older snapshot (n, s); `nb` / `alpha` = the newer one, for fields worth interpolating. */
  netApply?(n: number[], s: string[], nb?: number[], alpha?: number): void;
  /** Player side: the interpolated position (for gameplay-ish reads like the HUD). */
  netPose?(p: THREE.Vector3): void;
}

const T = { SNAP: 1, INPUT: 2, KEYREQ: 3, PING: 5, PONG: 6, MARK: 7 } as const;
/** Wheel-click marks (game/pings.ts): the kind travels as a byte. */
const MARKS = ['spot', 'bob', 'loot', 'thing', 'animal', 'pig'];
/** Which farm's world a snapshot / input belongs to (s40: the farm switches in place — for a moment the host and a
 *  player can be on different worlds; whatever comes from the other one is dropped). */
const worldTag = () => FARM_IDS.indexOf(farmId()) + 1;
export const SNAP_EVERY = 2;          // fixed steps per snapshot (60 Hz sim → 30 Hz snapshots)
/** Bytes waiting to go out to a player past which its snapshots are skipped (it's sent a full one once that drains). */
const BACKLOG = 96 * 1024;
/**
 * Through the server relay (no direct link: a WebSocket = TCP, one lost packet holds back the ones after it): half the
 * snapshots (15 Hz — events still arrive, they ride with the next one), and a shorter queue before skipping, so a
 * stall never piles up seconds of world to catch up on.
 */
const RELAY_EVERY = 2, RELAY_BACKLOG = 24 * 1024;
const HELD = ['jump', 'sprint', 'fart', 'stand', 'wallow', 'grab', 'attack', 'tilt'] as const;
/** The crosshair offset travels as 3 signed bytes of 2 cm (±2.54 m). */
const AIM = 50;
const PRESS = ['jumpP', 'sprintP', 'fartP', 'standP', 'wallowP', 'grabP', 'grabR', 'oinkP', 'attackP', 'attackR', 'pickP', 'pickFailP'] as const;

/** A synced entity's physics body (a field called `body` that isn't one — a mesh — must not count: s20 mines broke online). */
const rb = (e: NetEnt) => (e.body && typeof (e.body as { translation?: unknown }).translation === 'function' ? e.body : undefined);
export function entities(game: Game): NetEnt[] {
  const extra = [game.farm.orchard, game.farm.bees, game.farm.dairy, game.farm.pumpkins, game.farm.winter, game.farm.chain, game.farm.chain?.visions].filter((x) => !!x);   // farm 2's orchard + beehives, farm 3's dairy (same farm on every browser)
  return [...game.pigs, game.farmer!, game.farm.cage, game.round, game.traps, ...game.gates.list, ...game.loos, ...(game.phones ? [game.phones] : []), ...(game.hammock ? [game.hammock] : []), ...(game.porch ? [game.porch] : []), ...(game.lunch ? [game.lunch] : []), ...(game.shower ? [game.shower] : []), ...(game.yard ? [game.yard] : []), ...(game.heist ? [game.heist, game.heist.jeep, game.heist.pickup] : []), game.mines, ...(game.gulag ? [game.gulag] : []), ...(game.lounge ? [game.lounge] : []), game.interiors, ...extra, ...game.farm.critters, ...game.farm.props] as unknown as NetEnt[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const sameN = (a: number[], b: number[]) => { if (a.length !== b.length) return false; for (let k = 0; k < a.length; k++) if (a[k] !== b[k] && !(Number.isNaN(a[k]) && Number.isNaN(b[k]))) return false; return true; };
const sameS = (a: string[], b: string[]) => { if (a.length !== b.length) return false; for (let k = 0; k < a.length; k++) if (a[k] !== b[k]) return false; return true; };
/** Change-mask words for n numbers (one 32-bit word per 32). */
const maskWords = (n: number) => new Array<number>((n + 31) >> 5).fill(0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), qq = new THREE.Quaternion(), s0q = new THREE.Quaternion(), s1q = new THREE.Quaternion();

// ====================================================================== host
interface Remote { inp: PigInput; presses: number; presses2: number; seq: number; pose: RemotePose | null; at: number; car: { v: number[]; at: number } | null }
/** One snapshot's full world as the host sent it (deltas are written against the one a player last acked). */
interface Snap { seq: number; P: Float32Array; Q: Float32Array; n: number[][]; s: string[][]; ev: string }
/** Snapshots kept (≈ 2 s at 30 Hz): a player's ack older than this = a keyframe. */
const HIST = 64;
/** Per player: the newest snapshot it confirmed, the keyframe it was last sent (deltas may build on that one at once). */
interface PeerSync { ack: number; key: number }

export class NetHost {
  private ents: NetEnt[];
  private hist: (Snap | null)[] = new Array(HIST).fill(null);
  private sync = new Map<number, PeerSync>();
  private seq = 0; private steps = 0;
  needKey = new Set<number>();
  private remote = new Map<number, Remote>();   // by peer id
  private rec = { sounds: [] as unknown[], fx: [] as unknown[], ev: [] as unknown[], shakes: [] as unknown[] };
  private evStart = 0;
  private w = new Writer(); private kw = new Writer();
  private n: number[] = []; private s: string[] = [];
  lastSize = 0;
  /** Stats (admin / tests): snapshots sent, bytes queued, snapshots skipped for a backed-up peer, last keyframe size,
   *  snapshots that had events (sounds, particles, game events) to replay. */
  sent = 0; bytes = 0; skipped = 0; keySize = 0; evCount = 0;

  constructor(private game: Game, private on: Online) {
    this.ents = entities(game);
    on.onData = (from, u8) => this.onData(from, u8);
    on.onDirect = (peer) => this.needKey.add(peer);   // switched path (relay ↔ direct): resync that player
    installRecorders();
  }

  /** Controls of the pig in `slot` for this fixed step (null = no player). */
  inputFor(slot: number): PigInput | null {
    for (const [id, r] of this.remote) {
      if (this.on.peers.get(id)?.slot !== slot) continue;
      const inp = { ...r.inp };
      // their controls stopped coming (a connection blip): the pig stands still instead of running on with the last keys
      if (performance.now() - r.at > 500) { inp.mx = inp.mz = 0; HELD.forEach((k) => (inp[k] = false)); }
      PRESS.forEach((k, i) => (inp[k] = !!(r.presses & (1 << i))));
      inp.emote = (r.presses >> 12) & 7; inp.passP = !!(r.presses & (1 << 15));   // (the press word's top bits: an emote, the couch's pass)
      inp.pocketP = !!(r.presses2 & 1); inp.dirP = (r.presses2 >> 1) & 7; inp.useP = !!(r.presses2 & 16);
      r.presses = 0; r.presses2 = 0;
      return inp;
    }
    return null;
  }
  /** The car that player drives on their machine (its pose), or null. */
  carPoseFor(slot: number): { v: number[]; at: number } | null {
    for (const [id, r] of this.remote) if (this.on.peers.get(id)?.slot === slot) return r.car;
    return null;
  }
  /** Where that player says their own pig is (client-side prediction), or null. */
  poseFor(slot: number): RemotePose | null {
    for (const [id, r] of this.remote) if (this.on.peers.get(id)?.slot === slot) return r.pose;
    return null;
  }
  dropPeer(id: number) { this.remote.delete(id); this.needKey.delete(id); this.sync.delete(id); }

  private onData(from: number, u8: Uint8Array) {
    const r = new Reader(u8);
    const type = r.u8r();
    if (type === T.KEYREQ) { this.needKey.add(from); return; }
    if (type === T.PING) { const w = new Writer(); w.u8w(T.PONG).f64(r.f64()); this.on.sendData(from, w.bytes()); return; }
    if (type === T.MARK) {   // a player's wheel-click mark → everyone (a ping event in the next step)
      if (r.u8r() !== worldTag()) return;
      const slot = this.on.peers.get(from)?.slot, k = MARKS[r.u8r()] ?? 'spot', x = r.f32(), y = r.f32(), z = r.f32(), n = r.i16();
      if (slot !== undefined && slot >= 0 && [x, y, z].every(Number.isFinite)) this.game.pingQ.push({ slot, kind: k, text: `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)},${n}` });
      return;
    }
    if (type !== T.INPUT) return;
    if (r.u8r() !== worldTag()) return;   // (sent from the farm before a switch)
    const seq = r.u32();
    let rm = this.remote.get(from);
    if (!rm) { rm = { inp: emptyInput(), presses: 0, presses2: 0, seq: -1, pose: null, at: 0, car: null }; this.remote.set(from, rm); }
    if (seq <= rm.seq) return;
    rm.seq = seq; rm.at = performance.now();
    const inp = rm.inp;
    inp.mx = r.i8() / 127; inp.mz = r.i8() / 127; inp.yaw = r.f32(); inp.pitch = r.f32();
    const held = r.u8r(); HELD.forEach((k, i) => (inp[k] = !!(held & (1 << i))));
    rm.presses |= r.u16();
    inp.ax = r.i8() / AIM; inp.ay = r.i8() / AIM; inp.az = r.i8() / AIM; { const rb = r.u8r(); inp.reach = (rb & 127) / 127; inp.face = (rb & 128) !== 0; }   // (the reach byte's top bit = first person)
    rm.presses2 |= r.u8r();   // more one-step presses (bit 0 = pockets)
    { const ack = r.u32(), ps = this.sync.get(from); if (ps && ack > ps.ack && ack <= this.seq) ps.ack = ack; }   // the newest snapshot it has
    if (r.left >= 52) {   // the car they drive on their machine (world/heist.ts): 13 numbers
      const v = rm.car?.v ?? new Array<number>(13);
      for (let i = 0; i < 13; i++) v[i] = r.f32();
      rm.car = { v, at: G.time }; rm.pose = null;
    } else if (r.left >= 28) {   // their own pig's pose (they move it themselves)
      const pose = rm.pose ?? (rm.pose = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, at: 0 });
      pose.x = r.f32(); pose.y = r.f32(); pose.z = r.f32(); pose.vx = r.f32(); pose.vy = r.f32(); pose.vz = r.f32(); pose.yaw = r.f32();
      pose.at = G.time; rm.car = null;
    } else { rm.pose = null; rm.car = null; }
  }

  beginStep() { G.rec = this.rec; this.evStart = G.events.length; }
  endStep() {
    for (let i = this.evStart; i < G.events.length; i++) {
      const e = G.events[i];
      this.rec.ev.push({ type: e.type, who: e.who ? G.pigs.indexOf(e.who) : -1, why: e.why, text: e.text });
    }
    G.rec = null;
    if (++this.steps % SNAP_EVERY === 0) this.send();
  }

  private send() {
    if (this.on.peers.size < 2) { this.clearRec(); return; }
    const seq = ++this.seq, N = this.ents.length;
    // the world now (arrays that didn't change since the last snapshot are shared with it)
    const prev = this.hist[(seq - 1) % HIST];
    const old = this.hist[seq % HIST];
    const cur: Snap = old && old.P.length === N * 3 ? old : { seq, P: new Float32Array(N * 3), Q: new Float32Array(N * 4), n: [], s: [], ev: '' };
    cur.seq = seq;
    const n = this.n, st = this.s;
    this.ents.forEach((e, i) => {
      n.length = 0; st.length = 0;
      e.netState?.(n, st);
      const body = rb(e);
      if (body) {
        const p = body.translation(), q = body.rotation();
        cur.P[i * 3] = p.x; cur.P[i * 3 + 1] = p.y; cur.P[i * 3 + 2] = p.z;
        cur.Q[i * 4] = q.x; cur.Q[i * 4 + 1] = q.y; cur.Q[i * 4 + 2] = q.z; cur.Q[i * 4 + 3] = q.w;
      } else { cur.P[i * 3] = cur.P[i * 3 + 1] = cur.P[i * 3 + 2] = NaN; cur.Q[i * 4] = cur.Q[i * 4 + 1] = cur.Q[i * 4 + 2] = cur.Q[i * 4 + 3] = NaN; }
      const pn = prev?.n[i], ps = prev?.s[i];
      cur.n[i] = pn && sameN(pn, n) ? pn : n.slice();
      cur.s[i] = ps && sameS(ps, st) ? ps : st.slice();
    });
    cur.ev = this.rec.sounds.length + this.rec.fx.length + this.rec.ev.length + this.rec.shakes.length ? JSON.stringify(this.rec) : '';
    this.clearRec();
    if (cur.ev) this.evCount++;
    this.hist[seq % HIST] = cur;
    // wolves come and go: sent whole every time (there are only a few)
    const ww = this.kw.reset(); this.writeWolves(ww); const wolves = ww.bytes().slice();
    let key: Uint8Array | null = null;
    for (const [id, peer] of this.on.peers) {
      if (id === this.on.myId) continue;
      let ps = this.sync.get(id); if (!ps) { ps = { ack: 0, key: 0 }; this.sync.set(id, ps); }
      if (peer.away && !this.on.direct(id)) { this.needKey.add(id); continue; }   // (its connection dropped: a full snapshot once it's back)
      // their link can't keep up (a slow upload here, a slow connection there): skip rather than queue seconds of lag;
      // the next snapshot still decodes (it builds on the last one they confirmed)
      const direct = this.on.direct(id);
      if (this.on.backlog(id) > (direct ? BACKLOG : RELAY_BACKLOG)) { this.skipped++; continue; }
      const b = Math.max(ps.ack, ps.key), base = b ? this.hist[b % HIST] : null;
      if (this.needKey.has(id) || !base || base.seq !== b || seq - b >= HIST - 2) {
        key ??= this.write(this.w.reset(), cur, null, wolves);
        this.on.sendData(id, key);   // (reliable)
        this.needKey.delete(id); ps.key = seq; ps.ack = 0;
        this.keySize = key.length; this.bytes += key.length;
        continue;
      }
      if (!direct && seq % RELAY_EVERY) continue;
      const delta = this.write(this.w.reset(), cur, base, wolves);
      this.on.sendData(id, delta, false, true);   // (unreliable when direct)
      this.lastSize = delta.length; this.bytes += delta.length;
    }
    this.sent++;
  }
  /** One snapshot: `base` = the one this player has (null = a keyframe), + the events of every snapshot since then. */
  private write(w: Writer, cur: Snap, base: Snap | null, wolves: Uint8Array) {
    w.u8w(T.SNAP).u8w(worldTag()).u32(cur.seq).u32(base ? base.seq : 0).f64(G.time).f32(G.hour).u16(G.day).u8w(Math.min(255, G.grills)).u8w(ADMIN.bob ? 1 : 0);
    const all = maskWords(0);
    for (let i = 0; i < this.ents.length; i++) {
      const n = cur.n[i], st = cur.s[i];
      const hasBody = !Number.isNaN(cur.P[i * 3]);
      if (!base) {
        const m = maskWords(n.length); for (let k = 0; k < n.length; k++) m[k >> 5] |= 1 << (k & 31);
        const bits = (hasBody ? 3 : 0) | (n.length ? 4 : 0) | (st.length ? 8 : 0);
        if (bits) this.writeEnt(w, i, bits, cur, n, st, m, -1);
        continue;
      }
      let bits = 0;
      if (hasBody) {
        const a = cur.P, bp = base.P, o = i * 3;
        if (!(Math.abs(a[o] - bp[o]) < 5e-4 && Math.abs(a[o + 1] - bp[o + 1]) < 5e-4 && Math.abs(a[o + 2] - bp[o + 2]) < 5e-4)) bits |= 1;
        const q = cur.Q, bq = base.Q, r = i * 4;
        if (!(Math.abs(q[r] - bq[r]) < 3e-4 && Math.abs(q[r + 1] - bq[r + 1]) < 3e-4 && Math.abs(q[r + 2] - bq[r + 2]) < 3e-4 && Math.abs(q[r + 3] - bq[r + 3]) < 3e-4)) bits |= 2;
      }
      const bn = base.n[i] ?? all, bs = base.s[i] ?? [];
      // which numbers / strings changed (any count: a mask word per 32 — s26: the furnished buildings' state passed
      // 64 numbers and the old two-word mask scrambled every snapshot after it)
      let nm = all, smask = 0;
      if (n !== bn) {
        nm = maskWords(n.length);
        let any = bn.length !== n.length;
        for (let k = 0; k < n.length; k++) if (bn.length !== n.length || !(Math.abs(n[k] - bn[k]) < 1e-4 || n[k] === bn[k])) { nm[k >> 5] |= 1 << (k & 31); any = true; }
        if (any) bits |= 4;
      }
      if (st !== bs) {
        if (bs.length !== st.length) { smask = st.length ? -1 : 0; bits |= 8; }
        else for (let k = 0; k < st.length; k++) if (bs[k] !== st[k]) smask |= 1 << k;
        if (smask) bits |= 8;
      }
      if (bits) this.writeEnt(w, i, bits, cur, n, st, nm, smask);
    }
    w.u16(0xffff);
    w.bytesRaw(wolves);
    // the events (sounds, particles, game events) of every snapshot the player may have missed since `base`
    const evs: Snap[] = [];
    for (let k = base ? base.seq + 1 : cur.seq; k <= cur.seq; k++) { const h = this.hist[k % HIST]; if (h && h.seq === k && h.ev) evs.push(h); }
    w.u8w(evs.length); for (const h of evs) { w.u32(h.seq); w.str(h.ev); }
    return w.bytes();
  }
  private clearRec() { this.rec.sounds.length = 0; this.rec.fx.length = 0; this.rec.ev.length = 0; this.rec.shakes.length = 0; }

  /** Entity record: index, bits (1 pos, 2 rot, 4 numbers, 8 strings, 16 numbers past the 32nd), then the changed fields. */
  private writeEnt(w: Writer, i: number, bits: number, cur: Snap, n: number[], s: string[], nm: number[], smask: number) {
    w.u16(i).u8w(bits);
    const P = cur.P, Q = cur.Q, o = i * 3, r = i * 4;
    if (bits & 1) w.f32(P[o]).f32(P[o + 1]).f32(P[o + 2]);
    if (bits & 2) { const k = Q[r + 3] < 0 ? -32767 : 32767; w.i16(Q[r] * k).i16(Q[r + 1] * k).i16(Q[r + 2] * k).i16(Q[r + 3] * k); }
    if (bits & 4) {
      // the count, a mask word per 32 numbers, then the changed ones
      w.u16(n.length); for (const m of nm) w.u32(m);
      for (let k = 0; k < n.length; k++) if ((nm[k >> 5] >>> (k & 31)) & 1) w.f32(n[k]);
    }
    if (bits & 8) { w.u8w(s.length).u32(smask); for (let k = 0; k < s.length; k++) if ((smask >>> k) & 1) w.str(s[k]); }
  }
  /** Wolves come and go: always sent whole (there are only a few). */
  private writeWolves(w: Writer) {
    const ws = this.game.wolves.wolves.filter((x) => x.active);
    w.u8w(ws.length);
    const n: number[] = [], s: string[] = [];
    for (const wf of ws) {
      n.length = 0; s.length = 0; wf.netState(n, s);
      const p = wf.body.translation(), q = wf.body.rotation(), k = q.w < 0 ? -32767 : 32767;
      w.u16(wf.netId).f32(p.x).f32(p.y).f32(p.z).i16(q.x * k).i16(q.y * k).i16(q.z * k).i16(q.w * k);
      w.u8w(n.length); for (const x of n) w.f32(x);
      w.u8w(s.length); for (const x of s) w.str(x);
    }
  }
}

// ====================================================================== player (client)
interface WolfState { p: number[]; q: number[]; n: number[]; s: string[] }
interface Frame {
  seq: number; t: number; recv: number; hour: number; day: number; grills: number; bob: boolean;
  p: Float32Array; q: Float32Array; n: number[][]; s: string[][];
  wolves: Map<number, WolfState>; ev: string; fired: boolean;
}

/** Each body's type before the first NetClient on this page made it kinematic: a page that goes back to hosting its own
 *  room (s38, no reload) puts them back. */
const ORIG = new Map<RAPIER.RigidBody, RAPIER.RigidBodyType>();
/** Another farm in this page (s40): the old world's bodies are gone (nothing to restore). */
export function forgetBodies() { ORIG.clear(); }
export function restoreBodies() {
  for (const [b, t] of ORIG) { try { if (b.bodyType() !== t) b.setBodyType(t, true); } catch { /* */ } }
  ORIG.clear();
}

export class NetClient {
  private ents: NetEnt[];
  private frames: Frame[] = [];
  private last: Frame | null = null;
  private waitKey = true;
  /** Decoded snapshots by seq (the bases later deltas build on), the newest one = what I ack. */
  private ring = new Map<number, Frame>();
  ack = 0; private ackSent = 0;
  /** Events (sounds, particles…) by snapshot seq, kept until that snapshot is "now"; the last seq whose events fired. */
  private evs = new Map<number, string>(); private evFired = 0;
  /** Deltas whose base I don't have (it was lost and I hadn't acked it — rare): after a few, ask for a keyframe. */
  private orphans = 0;
  /** Stats (tests): snapshots received / dropped by the fake loss. */
  got = 0; lost = 0; evCount = 0;
  private keyAskedAt = -1e9;
  renderT = 0;
  delay = 0.1; private jitter = 0.01; private gap = SNAP_EVERY / 60;
  private inputSeq = 0; private pending = 0; private pending2 = 0; private lastSend = 0; private lastSig = '';
  rtt = 0;
  started = false;
  onFirstFrame?: () => void;
  private pingT = 0;
  /** When the last snapshot arrived (performance.now): nothing for a while = the host's link is down. */
  lastRecv = performance.now();

  /** Interpolated snapshot position of my own pig (to carry what I hold along with my predicted pig). */
  ownSnap = new THREE.Vector3();

  constructor(private game: Game, private on: Online) {
    this.ents = entities(game);
    // here only my own pig is simulated (prediction): everything else is placed from snapshots
    for (const e of this.ents) {
      const b = rb(e); if (!b || e === (game.local as unknown as NetEnt)) continue;
      if (!ORIG.has(b)) ORIG.set(b, b.bodyType());
      b.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    }
    on.onData = (from, u8) => { if (from === on.hostId) this.onData(u8); };
    on.onDirect = () => {};
    installRecorders();
    this.askKey();
  }

  private askKey() {
    const now = performance.now();
    if (now - this.keyAskedAt < 500) return;
    this.keyAskedAt = now;
    const w = new Writer(); w.u8w(T.KEYREQ); this.on.sendData(this.on.hostId, w.bytes());
  }

  private onData(u8: Uint8Array) {
    const r = new Reader(u8);
    const type = r.u8r();
    if (type === T.PONG) { this.rtt = performance.now() - r.f64(); return; }
    if (type !== T.SNAP) return;
    if (r.u8r() !== worldTag()) return;   // (the host's other farm: before / after a farm switch)
    this.lastRecv = performance.now();
    const seq = r.u32(), baseSeq = r.u32(), key = baseSeq === 0;
    if (!key && ADMIN.netLoss > 0 && Math.random() < ADMIN.netLoss) { this.lost++; return; }   // (tests: packet loss)
    // an older snapshot overtaken by a newer one (the unreliable channel doesn't keep order): nothing new in it
    if (this.last && seq <= this.last.seq) return;
    const prev = key ? null : this.ring.get(baseSeq) ?? null;
    if (!key && (!prev || this.waitKey)) {   // its base never reached me: skip it (the host moves on to my newer acks)
      if (++this.orphans > 15 || this.waitKey) { this.orphans = 0; this.askKey(); }
      return;
    }
    this.orphans = 0; this.got++;
    const N = this.ents.length;
    const f: Frame = {
      seq, t: r.f64(), recv: performance.now(), hour: r.f32(), day: r.u16(), grills: r.u8r(), bob: r.u8r() === 1,
      p: !prev ? new Float32Array(N * 3) : prev.p.slice(), q: !prev ? new Float32Array(N * 4) : prev.q.slice(),
      n: !prev ? this.ents.map(() => []) : prev.n.slice(), s: !prev ? this.ents.map(() => []) : prev.s.slice(),
      wolves: new Map(), ev: '', fired: false,
    };
    if (key) for (let i = 0; i < N; i++) f.q[i * 4 + 3] = 1;
    for (;;) {
      const i = r.u16(); if (i === 0xffff) break;
      const bits = r.u8r();
      if (bits & 1) { f.p[i * 3] = r.f32(); f.p[i * 3 + 1] = r.f32(); f.p[i * 3 + 2] = r.f32(); }
      if (bits & 2) { for (let k = 0; k < 4; k++) f.q[i * 4 + k] = r.i16() / 32767; }
      if (bits & 4) {
        const len = r.u16(), words: number[] = [];
        for (let k = 0; k < (len + 31) >> 5; k++) words.push(r.u32());
        const arr = f.n[i].slice(0, len); while (arr.length < len) arr.push(0);
        for (let k = 0; k < len; k++) if ((words[k >> 5] >>> (k & 31)) & 1) arr[k] = r.f32();
        f.n[i] = arr;
      }
      if (bits & 8) {
        const len = r.u8r(), mask = r.u32(), arr = f.s[i].slice(0, len); while (arr.length < len) arr.push('');
        for (let k = 0; k < len; k++) if ((mask >>> k) & 1) arr[k] = r.str();
        f.s[i] = arr;
      }
    }
    const nw = r.u8r();
    for (let k = 0; k < nw; k++) {
      const id = r.u16();
      const p = [r.f32(), r.f32(), r.f32()], q = [r.i16() / 32767, r.i16() / 32767, r.i16() / 32767, r.i16() / 32767];
      const n: number[] = []; const nn = r.u8r(); for (let j = 0; j < nn; j++) n.push(r.f32());
      const s: string[] = []; const ns = r.u8r(); for (let j = 0; j < ns; j++) s.push(r.str());
      f.wolves.set(id, { p, q, n, s });
    }
    // the events of this snapshot and of any I missed since my last ack (each kept once, fired when its snapshot is "now")
    const ne = r.u8r();
    for (let k = 0; k < ne; k++) { const es = r.u32(), ev = r.str(); if (es > this.evFired && !this.evs.has(es)) this.evs.set(es, ev); }
    const had = this.last;
    if (key) {
      this.waitKey = false;
      for (const k of [...this.evs.keys()]) if (k < seq) this.evs.delete(k);
      this.evFired = Math.max(this.evFired, seq - 1);
      if (!had) this.renderT = f.t - this.delay;
    }
    this.ring.set(seq, f);
    for (const k of this.ring.keys()) if (k < seq - 70) this.ring.delete(k);
    this.ack = seq;
    // network jitter → how far in the past we render
    if (had) {
      const prev = had;
      const dev = Math.abs((f.recv - prev.recv) / 1000 - (f.t - prev.t));
      this.jitter = this.jitter * 0.92 + dev * 0.08;
      this.gap = this.gap * 0.9 + Math.min(0.2, Math.max(0, f.t - prev.t)) * 0.1;   // (30 Hz direct, 15 Hz through the relay)
      this.delay = Math.min(0.3, Math.max(0.06, this.gap * 1.6 + this.jitter * 2.5));
    }
    this.last = f;
    this.frames.push(f);
    if (this.frames.length > 40) this.frames.splice(0, this.frames.length - 40);
    if (!this.started) { this.started = true; this.onFirstFrame?.(); }
  }

  /** Every rendered frame: send controls (latched presses, ~30 Hz or at once on a press). */
  sendInput(inp: PigInput, pose: number[] | null = null) {
    PRESS.forEach((k, i) => { if (inp[k]) this.pending |= 1 << i; });
    if (inp.emote) this.pending = (this.pending & ~(7 << 12)) | ((inp.emote & 7) << 12);
    if (inp.passP) this.pending |= 1 << 15;
    if (inp.pocketP) this.pending2 |= 1;
    if (inp.useP) this.pending2 |= 16;
    if (inp.dirP) this.pending2 = (this.pending2 & ~(7 << 1)) | ((inp.dirP & 7) << 1);
    let held = 0; HELD.forEach((k, i) => { if (inp[k]) held |= 1 << i; });
    const mx = Math.round(inp.mx * 127), mz = Math.round(inp.mz * 127);
    const a = (v: number) => (Number.isFinite(v) ? Math.max(-127, Math.min(127, Math.round(v * AIM))) : 0);
    const ax = a(inp.ax), ay = a(inp.ay), az = a(inp.az), rc = Math.round(Math.min(1, Math.max(0, inp.reach ?? 0)) * 127) | (inp.face ? 128 : 0);
    const sig = `${mx},${mz},${held},${inp.yaw.toFixed(2)},${ax},${ay},${az},${rc}`;
    const now = performance.now();
    const ackNew = this.ack !== this.ackSent;   // (a fresh ack goes out at once: the host's deltas build on it)
    if (!this.pending && !this.pending2 && !pose && !ackNew && sig === this.lastSig && now - this.lastSend < 100) return;
    if (!this.pending && !this.pending2 && now - this.lastSend < (pose ? 33 : 30)) return;
    this.lastSend = now; this.lastSig = sig;
    const w = new Writer();
    w.u8w(T.INPUT).u8w(worldTag()).u32(++this.inputSeq).i8(mx).i8(mz).f32(inp.yaw).f32(inp.pitch).u8w(held).u16(this.pending).i8(ax).i8(ay).i8(az).u8w(rc).u8w(this.pending2).u32(this.ack);
    this.ackSent = this.ack;
    if (pose) for (const x of pose) w.f32(x);
    this.pending = 0; this.pending2 = 0;
    this.on.sendData(this.on.hostId, w.bytes());
    if (now - this.pingT > 2000) { this.pingT = now; const p = new Writer(); p.u8w(T.PING).f64(now); this.on.sendData(this.on.hostId, p.bytes()); }
  }

  /** A wheel-click mark (game/pings.ts) → the host, who shows it to everyone. */
  sendMark(kind: string, text: string) {
    const [x, y, z, n] = text.split(',').map(Number);
    const w = new Writer();
    w.u8w(T.MARK).u8w(worldTag()).u8w(Math.max(0, MARKS.indexOf(kind))).f32(x).f32(y).f32(z).i16(n);
    this.on.sendData(this.on.hostId, w.bytes());
  }

  /** Apply the interpolated world for this rendered frame. Returns the interpolation alpha (or -1: nothing yet). */
  frame(dt: number): number {
    if (!this.frames.length) return -1;
    const last = this.last!;
    const target = last.t + (performance.now() - last.recv) / 1000 - this.delay;
    if (Math.abs(target - this.renderT) > 0.5) this.renderT = target;
    else this.renderT += dt + (target - this.renderT) * Math.min(1, dt * 3);
    // fire events of every snapshot we pass, drop old snapshots
    while (this.frames.length > 1 && this.frames[1].t <= this.renderT) { this.fire(this.frames[0]); this.frames.shift(); }
    const A = this.frames[0], B = this.frames[1] ?? A;
    this.fire(A);
    const alpha = B === A ? 0 : Math.min(1, Math.max(0, (this.renderT - A.t) / (B.t - A.t)));
    G.time = A.t + (B.t - A.t) * alpha;
    let h = A.hour, dh = B.hour - A.hour; if (dh < -12) dh += 24;
    h += dh * alpha; if (h >= 24) h -= 24;
    G.hour = h; G.day = A.day; G.grills = A.grills; ADMIN.bob = A.bob;
    G.mute = true;
    try {
      const me = this.game.local as unknown as NetEnt;
      this.ents.forEach((e, i) => {
        if (e === me) this.ownSnap.lerpVectors(v1.set(A.p[i * 3], A.p[i * 3 + 1], A.p[i * 3 + 2]), v2.set(B.p[i * 3], B.p[i * 3 + 1], B.p[i * 3 + 2]), alpha);
        if (e.synced && (e as { pred?: boolean }).pred) {   // a car I drive here (world/heist.ts): only told where the host has it
          const q = s0q.set(A.q[i * 4], A.q[i * 4 + 1], A.q[i * 4 + 2], A.q[i * 4 + 3]).normalize().slerp(s1q.set(B.q[i * 4], B.q[i * 4 + 1], B.q[i * 4 + 2], B.q[i * 4 + 3]).normalize(), alpha);
          (e as unknown as { netHost(p: THREE.Vector3, q: THREE.Quaternion): void }).netHost(v1.set(A.p[i * 3], A.p[i * 3 + 1], A.p[i * 3 + 2]).lerp(v2.set(B.p[i * 3], B.p[i * 3 + 1], B.p[i * 3 + 2]), alpha), q);
        } else if (e.synced && !(e === me && this.game.local.predicting)) {
          const s = e.synced;
          s.prevP.set(A.p[i * 3], A.p[i * 3 + 1], A.p[i * 3 + 2]); s.currP.set(B.p[i * 3], B.p[i * 3 + 1], B.p[i * 3 + 2]);
          s.prevQ.set(A.q[i * 4], A.q[i * 4 + 1], A.q[i * 4 + 2], A.q[i * 4 + 3]).normalize();
          s.currQ.set(B.q[i * 4], B.q[i * 4 + 1], B.q[i * 4 + 2], B.q[i * 4 + 3]).normalize();
          s.pos(alpha, v1);
          const body = rb(e);
          body?.setTranslation(v1, false);
          if (body && e !== me) body.setRotation(s.rot(alpha, qq), false);
          e.netPose?.(v1);
        }
        e.netApply?.(A.n[i], A.s[i], B.n[i], alpha);
      });
      this.applyWolves(A, B, alpha);
    } finally { G.mute = false; }
    return alpha;
  }

  private applyWolves(A: Frame, B: Frame, alpha: number) {
    const pack = this.game.wolves;
    for (const w of [...pack.wolves]) if (w.active && !A.wolves.has(w.netId)) w.despawn();
    pack.wolves = pack.wolves.filter((w) => w.active); G.wolves = pack.wolves;
    for (const [id, a] of A.wolves) {
      let w = pack.wolves.find((x) => x.netId === id);
      if (!w) { w = pack.spawnAt(new THREE.Vector3(a.p[0], a.p[1], a.p[2]), id); w.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); }
      const b = B.wolves.get(id) ?? a, s = w.synced;
      s.prevP.set(a.p[0], a.p[1], a.p[2]); s.currP.set(b.p[0], b.p[1], b.p[2]);
      s.prevQ.set(a.q[0], a.q[1], a.q[2], a.q[3]).normalize(); s.currQ.set(b.q[0], b.q[1], b.q[2], b.q[3]).normalize();
      s.pos(alpha, v1); w.body.setTranslation(v1, false); w.pos.copy(v1);
      w.netApply(a.n, a.s);
    }
  }

  /** Replay the host's sounds / particles / events once their snapshot is "now". */
  private fire(f: Frame) {
    if (f.fired) return;
    f.fired = true;
    // every stored snapshot's events up to this one, in order (a lost snapshot's came along with a later one)
    if (f.seq <= this.evFired) return;
    const due = [...this.evs.keys()].filter((k) => k <= f.seq).sort((a, b) => a - b);
    this.evFired = f.seq;
    for (const k of due) { const ev = this.evs.get(k)!; this.evs.delete(k); this.fireEv(ev); }
  }
  private fireEv(raw: string) {
    if (!raw) return;
    this.evCount++;
    let e: { sounds: any[]; fx: any[]; ev: any[]; shakes: any[] };
    try { e = JSON.parse(raw); } catch { return; }
    // my own pig's own actions (jump, fart, oink…) already played here when I pressed (predicted): not again
    // (a hit's thump / Bob's flinch: skipped only if my side saw that hit land too, just now)
    const L = this.game.local, mine = L.predicting ? G.pigs.indexOf(L) : -2, hitMine = performance.now() - L.predHitAt < 1500 ? mine + 100 : -3;
    for (const s of e.sounds) {
      const [name, x, y, z, vol, pitch, rand, minGap, bus, ref, by] = s;
      if (by === mine || by === hitMine) continue;
      RAW.play?.(name, { pos: x === null ? undefined : new THREE.Vector3(x, y, z), vol, pitch, rand, minGap, bus: bus ?? undefined, ref: ref ?? undefined });
    }
    for (const [k, x, y, z, b, by] of e.fx) {
      if (by === mine || by === hitMine) continue;
      if (k === 's') RAW.shake?.(x); else (k === 'p' ? RAW.puff : RAW.bits)?.(new THREE.Vector3(x, y, z), b);
    }
    const me = this.on.mySlot();
    for (const [slot, amt, own] of e.shakes) if (slot === me && !(own === 1 && mine >= 0) && !(own === 2 && hitMine >= 0)) RAW.shake?.(amt);
    for (const ev of e.ev) G.events.push({ type: ev.type, who: ev.who >= 0 ? G.pigs[ev.who] : undefined, why: ev.why, text: ev.text });
  }
}

// ====================================================================== side-effect recorders
const RAW: { play?: (n: string, o: any) => void; puff?: (a: THREE.Vector3, b: any) => void; bits?: (a: THREE.Vector3, b: any) => void; shake?: (a: number) => void } = {};
let installed = false;
/**
 * Host: sounds / particles / shakes made by the simulation (fixed steps) are recorded for the players.
 * Player: the same calls made while applying a snapshot are dropped (the host's recording plays instead).
 */
function installRecorders() {
  if (installed) return;
  installed = true;
  const A = G.audio as any, F = G.fx as any;
  RAW.play = A.play.bind(A); RAW.puff = F.puff.bind(F); RAW.bits = F.bits.bind(F); RAW.shake = F.shake.bind(F);
  // muted (a snapshot being applied, my predicted pig's step) — except my own pig's own actions while I predict it
  const quiet = () => G.mute && !(G.by && G.by === G.localPig && G.net === 'client');
  const by = () => (G.by ? G.pigs.indexOf(G.by as never) + (G.bySoft ? 100 : 0) : -1);
  A.play = (name: string, o: any = {}) => {
    if (quiet()) return;
    G.rec?.sounds.push([name, o.pos ? r2(o.pos.x) : null, o.pos ? r2(o.pos.y) : null, o.pos ? r2(o.pos.z) : null,
      o.vol ?? 1, o.pitch ?? 1, o.rand ?? 0.08, o.minGap ?? 0.05, o.bus ?? null, o.ref ?? null, by()]);
    RAW.play!(name, o);
  };
  const fx = (k: 'p' | 'b') => (at: THREE.Vector3, b: any) => {
    if (quiet()) return;
    G.rec?.fx.push([k, r2(at.x), r2(at.y), r2(at.z), b.dir ? { ...b, dir: { x: r2(b.dir.x), y: r2(b.dir.y), z: r2(b.dir.z) } } : b, by()]);
    (k === 'p' ? RAW.puff : RAW.bits)!(at, b);
  };
  F.puff = fx('p'); F.bits = fx('b');
  F.shake = (a: number) => { if (quiet()) return; G.rec?.fx.push(['s', a, 0, 0, null, by()]); RAW.shake!(a); };
}
