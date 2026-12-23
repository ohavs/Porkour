import * as THREE from 'three';
import { RAPIER, world, owners, groups, L, ignorePair } from '../core/physics';
import { G } from '../game/ctx';
import { toonMat } from '../render/toon';
import { rigidSkin } from '../render/batch';
import { HANDS, type Socket } from './hands';
import { SEATS } from './seats';
import { Prop, PROPS, type PropDef } from './props';
import type { Pig } from '../pig/pig';
import type { BobJob } from '../farmer/farmer';
import type { Farmhouse } from './farmhouse';

/**
 * The yard's everyday things you can play with (s41, user: "interaction with many more things — one of the main
 * problems"). Every farm's mailbox, Bob's laundry line, the scarecrows, a water bucket by the well, the picnic
 * benches and the bell by his front door — each one does something, and Bob reacts to it:
 * - **Door bell** (the farmhouse stoop): RMB at the rope = it rings → Bob comes to the door to see who's there; nobody
 *   in sight = "kids!" (prank `dingDong`). Ring again soon after and he comes out already angry (searches round).
 * - **Mailbox** (by the road gate): RMB = one of his 2 letters (loot) and the red flag goes up; a punch / headbutt
 *   flips the flag up too. A flag up = he walks all the way over to get his mail (a lure); letters gone = furious,
 *   he searches there (`mailLure`).
 * - **Laundry line**: every piece hangs from it (props docked on the line, swaying): take them, drop them in the pond
 *   (`laundryPond`), throw the bed sheet at Bob = it lands over his head, blind, he staggers about like a ghost
 *   (`sheetBob`, he drops a pig he carries). He hangs his laundry back up when he sees it gone.
 * - **Scarecrow**: a punch / headbutt / ram / a thrown thing knocks it over (the crow flies off cawing)
 *   (`scarecrowDown`); he stands it up again when he sees it.
 * - **Water bucket** by the well: full of water; tip it (R) over Bob or throw it at him = soaked (`bucketBob`); over a
 *   muddy pig = washed. Back on its spot by the well (or dunked in water) it fills up again.
 * - **Picnic benches**: RMB = sit.
 * Host logic, one synced entity (built in game.ts from the spots the decor kit recorded: `FarmBuild.yard`).
 */
export const YARD = {
  /** Bell: Bob hears it this far (m), rings this often at most (s), a second ring within … s of his last answer = wise. */
  bellHear: 70, bellCd: 6, wiseFor: 45, doorLook: 3.2, doorSee: 10,
  /** Mailbox: letters per round, Bob comes this many s after the flag goes up, then not again for … s. */
  letters: 2, mailDelay: 1.2, mailCd: 12, mailLook: 2.4,
  /** Laundry: he notices it from (m) once ≥ … pieces are off the line; rehanging takes … s. */
  laundrySee: 24, laundryMissing: 2, laundryFix: 4,
  /** The sheet left on the ground while its mission is open: back on the line after … s (… s with no pig near). */
  sheetBack: 30, sheetAlone: 12,
  /** Scarecrow: knocked over by a hit this hard (headbutt k ≈ 0.6); a thrown thing this fast (m/s); Bob sees it ≤ … m. */
  crowHit: 0.5, crowThrow: 5, crowSee: 28, crowFixAfter: 5, crowFix: 4,
  /** The bucket refills this fast on its spot by the well (per s). */
  refill: 0.6,
};

const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const mats = new Map<number, THREE.MeshToonMaterial>();
const M = (c: number) => { let m = mats.get(c); if (!m) { m = toonMat(c); mats.set(c, m); } return m; };
type V = [number, number, number];
function add(g: THREE.BufferGeometry, c: number | THREE.Material, p: V, parent: THREE.Object3D, r?: V, s?: V) {
  const o = new THREE.Mesh(g, typeof c === 'number' ? M(c) : c);
  o.position.set(...p); if (r) o.rotation.set(...r); if (s) o.scale.set(...s);
  o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
}
const FLAG_DOWN = -Math.PI / 2 - 0.35;
const WOOD = 0x9a6a3c, DARK = 0x6e4524, BRASS = 0xe0b040;

// ====================================================================== props
/** A letter: a cream envelope with a red stamp (pocket-sized loot). */
function makeLetter() {
  const g = new THREE.Group();
  add(new THREE.BoxGeometry(0.24, 0.015, 0.16), 0xf6ecd2, [0, 0.0075, 0], g);
  add(new THREE.BoxGeometry(0.05, 0.017, 0.04), 0xd8402e, [0.08, 0.0085, -0.045], g);
  add(new THREE.BoxGeometry(0.17, 0.017, 0.012), 0xc9b48a, [-0.02, 0.0085, 0.02], g, [0, 0.45, 0]);
  add(new THREE.BoxGeometry(0.17, 0.017, 0.012), 0xc9b48a, [-0.02, 0.0085, 0.02], g, [0, -0.45, 0]);
  return g;
}
/** Laundry: hangs in the x-y plane, its top edge at y = +h/2 (the line). */
function makeCloth(kind: 'shirt' | 'overalls' | 'sheet' | 'sock', col: number) {
  const g = new THREE.Group(), m = toonMat(col, { side: THREE.DoubleSide });
  if (kind === 'sheet') {
    add(new THREE.BoxGeometry(1.3, 1.05, 0.025), m, [0, 0, 0], g);
    for (const y of [-0.38, 0.3]) add(new THREE.BoxGeometry(1.31, 0.07, 0.027), 0xff8fb8, [0, y, 0], g);
  } else if (kind === 'sock') {
    add(new THREE.BoxGeometry(0.1, 0.26, 0.035), m, [0, 0.02, 0], g);
    add(new THREE.BoxGeometry(0.16, 0.08, 0.035), m, [0.03, -0.11, 0], g);
    add(new THREE.BoxGeometry(0.102, 0.05, 0.037), 0xffffff, [0, 0.12, 0], g);
  } else if (kind === 'shirt') {
    add(new THREE.BoxGeometry(0.56, 0.55, 0.035), m, [0, 0, 0], g);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.24, 0.13, 0.035), m, [s * 0.36, 0.17, 0], g, [0, 0, s * -0.5]);
    add(new THREE.BoxGeometry(0.16, 0.06, 0.037), 0xffffff, [0, 0.25, 0], g);
  } else {   // Bob's spare overalls
    add(new THREE.BoxGeometry(0.62, 0.42, 0.035), m, [0, 0.25, 0], g);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.27, 0.58, 0.035), m, [s * 0.17, -0.24, 0], g);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.06, 0.038), BRASS, [s * 0.2, 0.4, 0], g);
  }
  return g;
}
/** A wooden bucket (staves, two iron hoops, a rope handle) with water inside (`water` shows while it's not empty). */
function makeBucket() {
  const g = new THREE.Group();
  add(new THREE.CylinderGeometry(0.21, 0.17, 0.38, 14, 1, true), toonMat(0xa06a38, { side: THREE.DoubleSide }), [0, 0.19, 0], g);
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 14), 0x7a4e28, [0, 0.015, 0], g);
  for (const y of [0.07, 0.31]) add(new THREE.TorusGeometry(0.18 + y * 0.1, 0.012, 6, 20), 0x4a4a50, [0, y, 0], g, [Math.PI / 2, 0, 0]);
  add(new THREE.TorusGeometry(0.21, 0.012, 6, 16, Math.PI), 0xc9a36a, [0, 0.38, 0], g);
  const w = add(new THREE.CylinderGeometry(0.195, 0.195, 0.02, 14), toonMat(0x5fb6e6), [0, 0.33, 0], g);
  w.name = 'lid';   // Prop.setLeft shows / hides the mesh called 'lid': here it's the water
  return g;
}
type ClothKind = 'shirt' | 'overalls' | 'sheet' | 'sock';
const CLOTHES: { id: string; kind: ClothKind; col: number; x: number; z: number; mass: number }[] = [
  { id: 'redShirt', kind: 'shirt', col: 0xd8403a, x: -2.9, z: -0.28, mass: 0.4 },
  { id: 'overalls', kind: 'overalls', col: 0x3f6fb5, x: -1.9, z: -0.28, mass: 0.7 },
  { id: 'sock', kind: 'sock', col: 0xff7fb5, x: -0.95, z: -0.28, mass: 0.1 },
  { id: 'sock2', kind: 'sock', col: 0xffe066, x: -0.7, z: -0.28, mass: 0.1 },
  { id: 'sheet', kind: 'sheet', col: 0xf6f1e6, x: 0.5, z: 0.28, mass: 0.8 },
  { id: 'blueShirt', kind: 'shirt', col: 0x6fb3e0, x: 2.1, z: 0.28, mass: 0.4 },
  { id: 'whiteShirt', kind: 'shirt', col: 0xf2f2f2, x: 3.0, z: -0.28, mass: 0.4 },
];
export const LAUNDRY_IDS = CLOTHES.map((c) => c.id);
const def = (id: string, d: PropDef) => { d.id = id; PROPS[id] = d; return d; };
def('letter', { make: makeLetter, mass: 0.05, sound: 'thud', label: 'item.letter', value: 15, friction: 0.9 });
for (const c of CLOTHES) def(c.id, { make: () => makeCloth(c.kind, c.col), mass: c.mass, sound: 'thud', label: c.kind === 'sheet' ? 'item.sheet' : c.kind === 'sock' ? 'item.sock' : c.kind === 'overalls' ? 'item.overalls' : 'item.shirt', bounce: 0.02, friction: 0.9 });
def('waterBucket', { make: makeBucket, mass: 3.5, shape: 'cyl', sound: 'wood', label: 'item.waterBucket', servings: 1,
  pour: { stuff: 'water', rate: 0.9, spout: [0, 0.19, 0.2], color: 0x9fd8ff, size: 0.07, sound: 'pour' } });

/** What the decor kit records (positions only: the yard builds the pieces). */
export interface YardSpots {
  mailbox?: { x: number; z: number; yaw: number };
  laundry?: { x0: number; x1: number; z: number };
  scarecrows: { x: number; z: number; yaw: number }[];
  picnics: { x: number; z: number; yaw: number }[];
}

interface Crow { x: number; z: number; y: number; yaw: number; up: boolean; fallYaw: number; downAt: number; tilt: number;
  g: THREE.Group; bird: THREE.Group; body: RAPIER.RigidBody; birdT: number; markPos: THREE.Vector3 }
interface Cloth { pr: Prop; sock: Socket; hang: THREE.Vector3; i: number; at?: THREE.Vector3; heap?: THREE.Group; flat?: THREE.Object3D[] }

/** Bob as the yard sees him (farmer.ts). */
interface BobLike {
  pos: THREE.Vector3; state: string; now: number;
  looksAt(pt: THREE.Vector3, range?: number): boolean;
  doorAnswered?(at: THREE.Vector3, wise: boolean): void;
  searchAround?(at: THREE.Vector3, n?: number): void;
  resume?(): void;
  hearBell?(j: BobJob, door: THREE.Vector3): boolean;
}

export class Yard {
  kind = 'yard' as const;
  // ---- the bell by the front door
  bell: { g: THREE.Group; swing: THREE.Group; rope: THREE.Vector3; door: THREE.Vector3; look: THREE.Vector3 } | null = null;
  rings = 0; private ringT = -99; private answeredT = -99; private bellWanted = false; private shownRings = 0; private swingT = 9;
  /** Online player: when I rang it myself (my side played the bell at once: not again when the host's ring comes in). */
  private myRingT = -99;
  // ---- the mailbox
  mail: { base: THREE.Vector3; yaw: number; front: THREE.Vector3; lid: THREE.Group; flag: THREE.Group; door: THREE.Vector3 } | null = null;
  flag = false; letters = YARD.letters; lidOpen = false;
  private flagT = 0; private lidT = 0; private mailNext = 0; private letterPool: Prop[] = []; private lidA = 0; private flagA = -Math.PI / 2; private flagV = 0;
  // ---- laundry, scarecrows, the bucket
  cloths: Cloth[] = []; line: { a: THREE.Vector3; b: THREE.Vector3; mid: THREE.Vector3 } | null = null;
  crows: Crow[] = [];
  bucket: Prop | null = null; private bucketSock: Socket | null = null; private bobWater = 0; private bobWaterT = 0;

  constructor(private scene: THREE.Scene, spots: YardSpots | undefined, props: Prop[], house: Farmhouse | null,
    well: { x: number; z: number } | null, stash: THREE.Vector3, private inWater: (x: number, z: number) => boolean) {
    const y = (x: number, z: number) => G.terrain.height(x, z);
    if (house) this.buildBell(house);
    if (spots?.mailbox) this.buildMailbox(spots.mailbox.x, y(spots.mailbox.x, spots.mailbox.z), spots.mailbox.z, spots.mailbox.yaw, props);
    if (spots?.laundry) this.buildLaundry(spots.laundry.x0, spots.laundry.x1, spots.laundry.z, props);
    for (const s of spots?.scarecrows ?? []) this.buildScarecrow(s.x, y(s.x, s.z), s.z, s.yaw);
    for (const p of spots?.picnics ?? []) {   // two places on each bench, facing the table
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      for (const side of [-1, 1]) for (const along of [-0.5, 0.5]) {
        const lx = along, lz = side * 0.7, wx = p.x + lx * c + lz * s, wz = p.z - lx * s + lz * c;
        SEATS.fixed(new THREE.Vector3(wx, y(p.x, p.z) + 0.49, wz), p.yaw + (side > 0 ? Math.PI : 0), 0.49);
      }
    }
    if (well) this.buildBucket(well, stash, props);
    // (online players: the hoof on the rope + the bell at once, on their side)
    if (this.bell) G.uses.push({ near: (p: Pig) => this.canRing(p), icon: () => 'bell', at: (_p: Pig, o: THREE.Vector3) => o.copy(this.bell!.rope), fx: () => { this.ringT = this.myRingT = G.time; this.swingT = 0; this.bellSound(); } });
    if (this.mail) G.uses.push({ near: (p: Pig) => this.canFlag(p), icon: () => 'flag', at: (_p: Pig, o: THREE.Vector3) => o.copy(this.mail!.door), fx: () => { this.flagT = G.time; this.flagSound(); } });
    G.hittables.push({ hit: (x, yy, z, reach, dir, k) => this.hit(x, yy, z, reach, dir, k) });
    G.jobs.push({ spot: (bob: BobLike) => this.jobFor(bob) });
    this.reset();
  }

  // ================================================================== build
  private buildBell(h: Farmhouse) {
    // a brass bell on a bracket off the stoop's right post, its rope hanging down to pig height
    const sz1 = h.d / 2 + 1.5, px = 1.5, pz = sz1 - 0.16;
    const g = new THREE.Group(); h.root.add(g);
    add(new THREE.BoxGeometry(0.5, 0.07, 0.07), DARK, [px + 0.25, 2.0, pz], g);
    add(new THREE.BoxGeometry(0.06, 0.3, 0.06), DARK, [px + 0.06, 1.88, pz], g, [0, 0, 0.6]);
    const swing = new THREE.Group(); swing.position.set(px + 0.42, 1.96, pz); g.add(swing);
    add(new THREE.CylinderGeometry(0.06, 0.15, 0.22, 16, 1, true), toonMat(BRASS, { side: THREE.DoubleSide }), [0, -0.11, 0], swing);
    add(new THREE.SphereGeometry(0.06, 12, 8), BRASS, [0, -0.01, 0], swing);
    add(new THREE.TorusGeometry(0.15, 0.015, 6, 18), BRASS, [0, -0.22, 0], swing, [Math.PI / 2, 0, 0]);
    add(new THREE.SphereGeometry(0.035, 8, 6), 0x5a4a3a, [0, -0.2, 0], swing);
    add(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 5), 0xd9c08a, [0, -0.62, 0], swing);
    add(new THREE.SphereGeometry(0.04, 8, 6), 0xd8402e, [0, -1.06, 0], swing);
    const rope = h.toWorld(px + 0.42, pz, new THREE.Vector3()); rope.y = h.y0 + 0.9;
    const look = h.toWorld(0, h.d / 2 + 7, new THREE.Vector3()); look.y = h.y0 + 1;
    this.bell = { g, swing, rope, door: h.door.clone(), look };
  }

  private buildMailbox(x: number, y: number, z: number, yaw: number, props: Prop[]) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; this.scene.add(g);
    add(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), DARK, [0, 0.55, 0], g);
    add(new THREE.CapsuleGeometry(0.17, 0.32, 6, 12), 0xd8402e, [0, 1.2, 0], g, [Math.PI / 2, 0, 0]);
    add(new THREE.BoxGeometry(0.36, 0.03, 0.5), 0xb8322a, [0, 1.06, 0], g);
    const lid = new THREE.Group(); lid.position.set(0, 1.04, 0.33); g.add(lid);   // hinged at the bottom of the front
    add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 16), 0xb8322a, [0, 0.16, 0], lid, [Math.PI / 2, 0, 0]);
    add(new THREE.BoxGeometry(0.06, 0.03, 0.04), BRASS, [0, 0.28, 0.02], lid);
    const flag = new THREE.Group(); flag.position.set(0.19, 1.14, -0.12); g.add(flag);   // up = straight up, down = along the box
    add(new THREE.BoxGeometry(0.035, 0.5, 0.035), 0x2b2b2b, [0, 0.25, 0], flag);
    add(new THREE.BoxGeometry(0.025, 0.2, 0.28), 0xffd23a, [0, 0.42, 0.14], flag);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y + 0.75, z));
    const c = world.createCollider(RAPIER.ColliderDesc.cylinder(0.75, 0.2).setCollisionGroups(groups(L.STATIC)), body);
    owners.set(c.handle, { kind: 'mailbox', onRam: (by: Pig) => this.raiseFlag(by, true), onImpact: (pr: Prop) => { if (pr.synced.preVel.length() > 4) this.raiseFlag(null, true); } });
    const front = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const door = new THREE.Vector3(x, y + 1.2, z).addScaledVector(front, 0.38);
    this.mail = { base: new THREE.Vector3(x, y, z), yaw, front, lid, flag, door };
    for (let i = 0; i < YARD.letters; i++) {
      const pr = new Prop(this.scene, PROPS.letter, new THREE.Vector3(x, -60 - i, z), yaw); pr.pooled = true; pr.bank(); props.push(pr); this.letterPool.push(pr);
    }
    // RMB at its door: a letter straight into the hooves (s59, user: the flag went up by itself with it → it was "always
    // up" and raising it did nothing — now only a pig / a knock raises it)
    HANDS.dispenser({ at: door, r: 0.3, icon: 'mail',
      ready: (p) => this.letters > 0 && !p.held && !p.out,
      peek: () => this.letterPool.find((k) => k.banked && !(G.pigs as Pig[]).some((pg) => pg.pockets.includes(k))) ?? null,
      take: (p, at) => {
        const pr = this.letterPool.find((k) => k.banked && !(G.pigs as Pig[]).some((pg) => pg.pockets.includes(k)));
        if (!pr || this.letters <= 0) return null;
        this.letters--; pr.unbank(at, this.mail!.yaw);
        this.lidT = G.time + 2.5; this.mailTrap(p);
        G.audio.play('clunk', { pos: at, vol: 0.5, pitch: 1.6 });
        return pr;
      } });
  }

  private buildLaundry(x0: number, x1: number, z: number, props: Prop[]) {
    const y0 = G.terrain.height((x0 + x1) / 2, z);
    const g = new THREE.Group(); g.position.set((x0 + x1) / 2, y0, z); this.scene.add(g);
    const half = (x1 - x0) / 2;
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.07, 0.08, 2.1, 8), DARK, [s * half, 1.05, 0], g);
      add(new THREE.BoxGeometry(0.07, 0.07, 0.7), DARK, [s * half, 2.0, 0], g);
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(g.position.x + s * half, y0 + 1, z));
      world.createCollider(RAPIER.ColliderDesc.cuboid(0.1, 1, 0.1).setCollisionGroups(groups(L.STATIC)), body);
    }
    for (const dz of [-0.28, 0.28]) add(new THREE.CylinderGeometry(0.008, 0.008, x1 - x0, 4), 0xeeeeee, [0, 1.97, dz], g, [0, 0, Math.PI / 2]);
    rigidSkin(g);
    const mid = new THREE.Vector3((x0 + x1) / 2, y0 + 1.2, z);
    this.line = { a: new THREE.Vector3(x0, y0 + 1.97, z), b: new THREE.Vector3(x1, y0 + 1.97, z), mid };
    CLOTHES.forEach((c, i) => {
      const hang = new THREE.Vector3(mid.x + c.x, y0 + 1.97, z + c.z);
      const pr = new Prop(this.scene, PROPS[c.id], v1.copy(hang).setY(hang.y - 1.2), 0);
      props.push(pr);
      const sock = HANDS.socket({ p: v1.copy(hang).setY(hang.y - pr.half), q: new THREE.Quaternion(), on: null, r: 0.35, dock: true, icon: 'shirt',
        accepts: (it) => it === pr });
      this.cloths.push({ pr, sock, hang, i });
    });
  }

  private buildScarecrow(x: number, y: number, z: number, yaw: number) {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; this.scene.add(g);
    add(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 8), DARK, [0, 1.2, 0], g);
    add(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), DARK, [0, 1.75, 0], g, [0, 0, Math.PI / 2]);
    add(new THREE.CylinderGeometry(0.28, 0.34, 0.75, 12), 0xc0392b, [0, 1.55, 0], g);
    for (let i = 0; i < 2; i++) add(new THREE.BoxGeometry(0.62, 0.035, 0.6), 0x2b2b2b, [0, 1.3 + i * 0.34, 0], g, [0, i * 0.8, 0]);
    for (const s of [-1, 1]) {
      add(new THREE.CylinderGeometry(0.1, 0.12, 0.6, 10), 0xc0392b, [s * 0.5, 1.75, 0], g, [0, 0, Math.PI / 2]);
      for (let k = 0; k < 4; k++) add(new THREE.ConeGeometry(0.04, 0.22, 5), 0xf0cb6c, [s * (0.85 + k * 0.01), 1.75 + (k - 1.5) * 0.04, (k - 1.5) * 0.04], g, [0, 0, s * (Math.PI / 2 + (k - 1.5) * 0.3)]);
    }
    add(new THREE.SphereGeometry(0.28, 16, 12), 0xe08a2e, [0, 2.15, 0], g, undefined, [1, 0.85, 1]);
    for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.05, 0.08, 3), 0x2b1d10, [s * 0.1, 2.2, 0.25], g, [Math.PI / 2, 0, 0]);
    add(new THREE.BoxGeometry(0.2, 0.04, 0.03), 0x2b1d10, [0, 2.05, 0.26], g);
    add(new THREE.CylinderGeometry(0.42, 0.44, 0.03, 24), 0xf0cb6c, [0, 2.42, 0], g, [0.15, 0, 0.1]);
    add(new THREE.CylinderGeometry(0.2, 0.22, 0.2, 16), 0xf0cb6c, [0, 2.53, 0], g, [0.15, 0, 0.1]);
    // the crow (not scared of it at all) — flies off when it goes over
    const bird = new THREE.Group(); bird.position.set(0.72, 1.92, 0); g.add(bird);
    add(new THREE.SphereGeometry(0.12, 12, 10), 0x1f1f2a, [0, 0, 0], bird, undefined, [1, 0.9, 1.3]);
    add(new THREE.SphereGeometry(0.08, 10, 8), 0x1f1f2a, [0, 0.1, 0.1], bird);
    add(new THREE.ConeGeometry(0.03, 0.09, 6), 0xffb02e, [0, 0.09, 0.2], bird, [Math.PI / 2, 0, 0]);
    rigidSkin(g);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y + 1.2, z));
    const c = world.createCollider(RAPIER.ColliderDesc.cylinder(1.2, 0.18).setCollisionGroups(groups(L.STATIC)), body);
    const cr: Crow = { x, z, y, yaw, up: true, fallYaw: 0, downAt: -10, tilt: 0, g, bird, body, birdT: 0, markPos: new THREE.Vector3(x, y + 2.9, z) };
    owners.set(c.handle, { kind: 'scarecrow', onRam: (by: Pig, dir: THREE.Vector3) => this.topple(cr, dir, by),
      onImpact: (pr: Prop) => { if (pr.synced.preVel.length() > YARD.crowThrow && pr.mass > 0.2) this.topple(cr, pr.synced.preVel, null); } });
    this.crows.push(cr);
  }

  private buildBucket(well: { x: number; z: number }, stash: THREE.Vector3, props: Prop[]) {
    const d = v1.set(stash.x - well.x, 0, stash.z - well.z); if (d.lengthSq() < 0.01) d.set(1, 0, 0); d.normalize();
    const x = well.x + d.x * 1.9, z = well.z + d.z * 1.9, y = G.terrain.height(x, z);
    const pr = new Prop(this.scene, PROPS.waterBucket, new THREE.Vector3(x, y, z), Math.atan2(d.x, d.z));
    props.push(pr); this.bucket = pr;
    this.bucketSock = HANDS.socket({ p: new THREE.Vector3(x, y + pr.half + 0.01, z), q: new THREE.Quaternion(), on: null, r: 0.5, dock: true, anyYaw: true, icon: 'well',
      accepts: (it) => it === pr });
    // Bob as something to pour on (a stream over him from about his waist up)
    // (user s55: "soaking him with the bucket is very hard") a wide target from his knees up — a pig on four legs holds
    // it low — and a splash is enough
    HANDS.receiver({ r: 1.35, icon: 'bob', dose: (s) => (s === 'water' ? 3 : 0),
      at: (o) => { const b = G.farmer as BobLike | null; return b ? o.set(b.pos.x, b.pos.y + 0.3, b.pos.z) : o.set(0, -999, 0); },
      accepts: (s) => s === 'water',
      fill: (_s, amt, by) => { this.bobWater += amt; this.bobWaterT = G.time; if (this.bobWater > 0.08) { this.bobWater = 0; (G.farmer as { doused?(by: Pig | null): boolean } | null)?.doused?.(by); } } });
  }

  // ================================================================== queries
  /** The bell rope / mailbox / laundry / bucket / scarecrow spots (arrows, admin teleports). */
  get bellMark() { return this.bell ? v2.copy(this.bell.rope).setY(this.bell.rope.y + 1.6) : null; }
  get mailMark() { return this.mail ? v2.copy(this.mail.base).setY(this.mail.base.y + 1.9) : null; }
  /** A letter's gone from the box. */
  get mailTaken() { return this.letters < YARD.letters; }
  get lineMark() { return this.line ? v2.copy(this.line.mid).setY(this.line.mid.y + 1.4) : null; }
  get downCrow() { return this.crows.find((c) => !c.up) ?? null; }
  private free(p: Pig) { return !p.out && !p.cage && !p.heldBy && p.mode === 'normal' && !p.gulag; }
  private canRing(p: Pig) {
    const b = this.bell; if (!b || p.held || !this.free(p) || G.time - this.ringT < 1.2) return false;
    return Math.hypot(p.pos.x - b.rope.x, p.pos.z - b.rope.z) < 1.25 && Math.abs(p.pos.y - (b.rope.y - 0.9)) < 1.6;
  }
  /** F at the mailbox: the flag goes up (again = it rattles and calls Bob once more). */
  private canFlag(p: Pig) {
    const m = this.mail; if (!m || G.time - this.flagT < 0.8 || !this.free(p)) return false;
    if (p.held && (p.held as Prop).def?.id !== 'letter') return false;   // (a letter in the hooves is fine: that's when you raise it)
    return Math.hypot(p.pos.x - m.base.x, p.pos.z - m.base.z) < 1.5;
  }
  private bob() { return G.farmer as (BobLike & { comeTo?(j: BobJob): boolean; sheetUntil?: number; wetUntil?: number; visual?: { headPos(o: THREE.Vector3): THREE.Vector3; root: THREE.Object3D; rig: { hat: THREE.Object3D } } }) | null; }

  // ================================================================== host
  ring(by: Pig | null) {
    if (!this.bell || G.time - this.ringT < 1.2) return;
    this.rings++; this.ringT = G.time;
    if (by) { by.touch(this.bell.rope); by.mine(() => this.bellSound()); } else this.bellSound();
    G.events.push({ type: 'bellRung', who: by ?? undefined });
    this.bellWanted = true;
    // (s42 audit: only a Bob in his plain routine came — busy / asleep = a dead bell most of the round) he comes now from
    // anything that can wait, and wakes up in his bed for it; else the jobs poll tries for 8 s as before
    const bob = this.bob();
    if (bob?.hearBell && G.net !== 'client') { const j = this.bellJob(bob); if (j && bob.hearBell(j, this.bell.door)) this.bellWanted = false; }
  }
  private bellSound() {
    const at = v1.copy(this.bell!.rope).setY(this.bell!.rope.y + 1);
    G.audio.play('ding', { pos: at, vol: 1, pitch: 0.9, ref: 9 });
    G.audio.play('bong', { pos: at, vol: 0.5, pitch: 2.1, minGap: 0, ref: 9 });
  }
  raiseFlag(by: Pig | null, rattle: boolean) {
    if (!this.mail || G.net === 'client') return;
    if (rattle) { G.audio.play('metal', { pos: this.mail.door, vol: 0.7, pitch: 1.3, minGap: 0.2 }); G.noise(this.mail.door, 8); }
    const was = this.flag;
    if (was && G.time - this.flagT < 0.8) return;
    this.flag = true; this.flagT = G.time;
    if (by && !rattle) by.mine(() => this.flagSound()); else if (!was) this.flagSound();
    this.mailNext = G.time + YARD.mailDelay;   // he comes for it now (again, if he was called away)
    if (by) G.events.push({ type: 'flagUp', who: by });
    this.mailTrap(by);
  }
  private flagSound() {
    G.audio.play('clunk', { pos: this.mail!.door, vol: 0.9, pitch: 1.7 });
    G.audio.play('ding', { pos: this.mail!.door, vol: 0.8, pitch: 1.35, ref: 6 });
  }
  /** His letters taken + the flag up (whichever came last) = the trap is set: that's the mission, done on the spot. */
  private mailTrap(by: Pig | null) {
    if (this.flag && this.letters < YARD.letters) G.events.push({ type: 'mailTrap', who: by ?? undefined });
  }
  /** The bed sheet lay flat in the grass where nobody found it again (user s59): left lying while "throw it at Bob" is
   *  open, lost or stashed, it's back on the line. */
  private sheetIdle = 0;
  private sheetHome(dt: number) {
    const c = this.cloths.find((k) => k.pr.def.id === 'sheet'); if (!c) return;
    const pr = c.pr, bob = this.bob();
    if (c.pr.dockedIn === c.sock || pr.heldBy || !G.missionOpen('sheetBob') || (bob?.sheetUntil ?? 0) > G.time - 1 || (G.pigs as Pig[]).some((p) => p.pockets.includes(pr))) { this.sheetIdle = 0; return; }
    const t = pr.body.translation(), lost = pr.banked || t.y < G.terrain.height(t.x, t.z) - 2 || this.inWater(t.x, t.z);
    const near = (G.pigs as Pig[]).some((p) => !p.absent && !p.out && Math.hypot(p.pos.x - t.x, p.pos.z - t.z) < 7);
    this.sheetIdle += dt * (lost ? YARD.sheetBack / 3 : near ? 1 : YARD.sheetBack / YARD.sheetAlone);
    if (this.sheetIdle < YARD.sheetBack) return;
    this.sheetIdle = 0;
    if (pr.banked) pr.unbank(c.hang);
    HANDS.dock(c.sock, pr);
    G.audio.play('whoosh', { pos: this.line!.mid, vol: 0.6, pitch: 1.3 });
    G.fx.puff(v1.copy(c.hang).setY(c.hang.y - 0.6), { count: 8, color: 0xffffff, speed: 1, up: 0.5, life: 0.7, size: 0.4, alpha: 0.6 });
  }
  topple(c: Crow, dir: THREE.Vector3, by: Pig | null) {
    if (G.net === 'client' || !c.up) return;
    c.up = false; c.downAt = G.time;
    c.fallYaw = Math.hypot(dir.x, dir.z) > 0.01 ? Math.atan2(dir.x, dir.z) : c.yaw;
    c.body.setEnabled(false);
    G.audio.play('wood', { pos: v1.set(c.x, c.y + 1, c.z), vol: 1, pitch: 0.8 });
    G.audio.play('squawk', { pos: v1.set(c.x, c.y + 2, c.z), vol: 0.9, pitch: 0.8 });
    G.noise(v1.set(c.x, c.y + 1, c.z), 12);
    G.events.push({ type: 'scarecrowDown', who: by ?? undefined });
  }
  standUp(c: Crow) { c.up = true; c.body.setEnabled(true); G.audio.play('wood', { pos: v1.set(c.x, c.y + 1, c.z), vol: 0.6, pitch: 1.2 }); }
  /** Punches / headbutts / whacks: the scarecrow goes over, the mailbox flag flips up. */
  private hit(x: number, y: number, z: number, reach: number, dir: THREE.Vector3, k: number) {
    for (const c of this.crows) {
      if (!c.up || Math.hypot(x - c.x, z - c.z) > 0.55 + reach * 0.5 || y < c.y - 0.3 || y > c.y + 2.7) continue;
      if (k >= YARD.crowHit) this.topple(c, dir, null);
      else G.audio.play('wood', { pos: v1.set(c.x, y, c.z), vol: 0.5, pitch: 1.3 });
      return true;
    }
    const m = this.mail;
    if (m && Math.hypot(x - m.base.x, z - m.base.z) < 0.45 + reach * 0.5 && y > m.base.y + 0.5 && y < m.base.y + 1.7) { this.raiseFlag(null, true); return true; }
    return false;
  }
  /** Host, every fixed step. */
  step(dt: number) {
    const now = G.time;
    for (const p of G.pigs as Pig[]) if (p.input.useP) {   // (canRing: empty hooves; canFlag: a letter in them is fine)
      if (this.canRing(p)) this.ring(p);
      else if (this.canFlag(p)) { p.touch(this.mail!.door); this.raiseFlag(p, false); this.lidT = now + 1.5; }
    }
    this.lidOpen = now < this.lidT;
    this.sheetHome(dt);
    // laundry on the line sways in the breeze (it rides there, kinematic, until a hoof takes it off)
    const bobB = (G.farmer as { body?: RAPIER.RigidBody } | null)?.body;
    for (const c of this.cloths) {
      // (s42 audit: Bob walked into the washing on the line and stood stuck there — farm 3's nap path) on the line =
      // he brushes through it; once it's off the line it's a thing again (the sheet thrown at him has to land)
      if (bobB) ignorePair(bobB, c.pr.body, c.pr.dockedIn === c.sock);
      if (c.pr.dockedIn !== c.sock) continue;
      const a = Math.sin(now * 1.9 + c.i * 0.7) * 0.22 + 0.12;
      q1.setFromAxisAngle(X, a);
      v1.set(0, -c.pr.half, 0).applyQuaternion(q1).add(c.hang);
      c.pr.body.setNextKinematicTranslation(v1); c.pr.body.setNextKinematicRotation(q1);
    }
    // the bucket fills again on its spot by the well, or dunked in water
    const bk = this.bucket;
    if (bk && !bk.banked && bk.left < 1) {
      const t = bk.body.translation();
      const dunk = this.inWater(t.x, t.z) && t.y < G.terrain.height(t.x, t.z) + 0.45;
      if (bk.dockedIn === this.bucketSock || dunk) {
        const was = bk.left; bk.setLeft(dunk ? 1 : Math.min(1, bk.left + YARD.refill * dt));
        if (was < 1 && bk.left >= 1) G.audio.play(dunk ? 'splash' : 'fill', { pos: v1.set(t.x, t.y, t.z), vol: 0.6 });
      }
    }
    // a stream from the bucket over a muddy pig washes it
    if (bk && bk.heldBy && bk.left > 0.01 && HANDS.flow(bk) > 0) {
      const sp = HANDS.spout(bk, v2);
      for (const p of G.pigs as Pig[]) if (p !== bk.heldBy && p.muddyUntil > now && Math.hypot(p.pos.x - sp.x, p.pos.z - sp.z) < 0.8 && sp.y > p.pos.y) {
        p.muddyUntil = now; G.events.push({ type: 'showered', who: p });
      }
    }
    if (now - this.bobWaterT > 1.5) this.bobWater = 0;
    // the flag's up: he drops what can wait and hurries over (s59: he only came between chores, on foot, and turned back
    // half-way after 35 s — "it takes him an hour")
    if (this.flag && now > this.mailNext && now > this.mailTry) {
      this.mailTry = now + 0.4;
      const bob = this.bob(); if (bob?.comeTo?.(this.mailJob(bob))) this.mailNext = now + YARD.mailCd;
    }
  }
  /** Bob's jobs here: answer the door, fetch his mail, rehang the laundry, stand the scarecrow up. */
  private jobFor(bob: BobLike): BobJob | null {
    const now = G.time;
    if (this.bell && this.bellWanted) {
      this.bellWanted = false;
      if (now - this.ringT < 8 && bob.pos.distanceTo(this.bell.door) < YARD.bellHear) return this.bellJob(bob);
    }
    if (this.line) {
      const fixable = this.cloths.filter((c) => c.pr.dockedIn !== c.sock && !c.pr.heldBy && !c.pr.banked);
      const missing = this.cloths.filter((c) => c.pr.dockedIn !== c.sock).length;
      if (fixable.length && missing >= YARD.laundryMissing && bob.looksAt(this.line.mid, YARD.laundrySee)) {
        const at = this.line.mid.clone().setY(G.terrain.height(this.line.mid.x, this.line.mid.z)).add(v1.set(0, 0, 1.3));
        return { at, look: this.line.mid.clone(), dur: YARD.laundryFix, activity: 'bob.laundry',
          still: () => this.cloths.some((c) => c.pr.dockedIn !== c.sock && !c.pr.heldBy && !c.pr.banked),
          done: () => this.rehang() };
      }
    }
    for (const c of this.crows) {
      if (c.up || now - c.downAt < YARD.crowFixAfter || !bob.looksAt(v1.set(c.x, c.y + 0.5, c.z), YARD.crowSee)) continue;
      const at = new THREE.Vector3(c.x - Math.sin(c.fallYaw) * 1.2, c.y, c.z - Math.cos(c.fallYaw) * 1.2);
      return { at, look: new THREE.Vector3(c.x, c.y + 0.5, c.z), dur: YARD.crowFix, activity: 'bob.scarecrow', still: () => !c.up, done: () => this.standUp(c) };
    }
    return null;
  }
  private mailTry = 0;
  /** His mail: over to the box in a hurry, a look inside. */
  private mailJob(bob: BobLike): BobJob {
    const m = this.mail!;
    let gone = false;
    return { at: m.base.clone().addScaledVector(m.front, 0.95), look: m.door.clone(), dur: YARD.mailLook, activity: 'bob.mail', hurry: true,
      still: () => this.flag,
      done: () => { gone = this.mailChecked(); },
      then: () => { if (gone) bob.searchAround?.(m.base.clone(), 3); else bob.resume?.(); } };
  }
  /** Answering the door: to the stoop, a look round, then whoever he sees (or a grumble: ding-dong-ditched). */
  private bellJob(bob: BobLike): BobJob | null {
    const b = this.bell; if (!b) return null;
    const wise = G.time - this.answeredT < YARD.wiseFor;
    return { at: b.door.clone(), look: b.look.clone(), dur: YARD.doorLook, activity: 'bob.door', hurry: true,
      still: () => true,
      done: () => { this.answeredT = G.time; },
      then: () => bob.doorAnswered?.(b.door, wise) };
  }
  /** He opened the mailbox: his letters are gone (true) = furious, he looks round; else he takes them in. */
  private mailChecked() {
    const m = this.mail!;
    this.flag = false; this.lidT = G.time + 2;
    G.audio.play('clunk', { pos: m.door, vol: 0.6, pitch: 1.4 });
    if (this.letters < YARD.letters) { G.events.push({ type: 'mailGone' }); return true; }
    // (s42: the flag knocked up by accident while "take his mail" is open — he leaves them in, the mission stays doable)
    if (!G.missionOpen('mailLure')) this.letters = 0;
    return false;
  }
  /** Everything he can reach back on the line (it pops onto its peg). */
  rehang() {
    for (const c of this.cloths) {
      if (c.pr.dockedIn === c.sock || c.pr.heldBy || c.pr.banked) continue;
      HANDS.dock(c.sock, c.pr);
    }
    G.audio.play('whoosh', { pos: this.line!.mid, vol: 0.5, pitch: 1.3 });
  }
  /** Admin / tests: Bob's chores here right now. */
  adminBell(by: Pig | null) { this.ring(by); const f = G.farmer as { jobNow?(j: BobJob): void } | null; const j = this.jobFor(G.farmer as BobLike); if (j && f?.jobNow) f.jobNow(j); }

  /** New round (host): letters back, flag down, laundry on the line, the bucket full by the well, scarecrows up. */
  reset() {
    this.flag = false; this.letters = YARD.letters; this.lidT = 0; this.mailNext = 0; this.flagT = -9; this.sheetIdle = 0; this.bellWanted = false; this.answeredT = -99;
    if (G.net === 'client') return;
    for (const c of this.cloths) { if (c.pr.heldBy?.release) c.pr.heldBy.release(false); if (c.pr.banked) continue; HANDS.dock(c.sock, c.pr); }
    if (this.bucket && this.bucketSock && !this.bucket.banked) { this.bucket.setLeft(1); HANDS.dock(this.bucketSock, this.bucket); }
    for (const c of this.crows) if (!c.up) c.up = true, c.body.setEnabled(true);
  }

  // ================================================================== network
  netState(n: number[]) {
    let bits = (this.flag ? 1 : 0) | (this.lidOpen ? 2 : 0);
    this.crows.forEach((c, i) => { if (!c.up) bits |= 4 << i; });
    n.push(bits, this.letters, this.rings);
    for (const c of this.crows) n.push(Math.round(c.fallYaw * 100) / 100);
  }
  netApply(n: number[]) {
    if (n.length < 3) return;
    this.flag = (n[0] & 1) !== 0; this.lidOpen = (n[0] & 2) !== 0; this.letters = n[1]; this.rings = n[2];
    this.crows.forEach((c, i) => {
      const up = (n[0] & (4 << i)) === 0;
      if (up !== c.up) { c.up = up; c.body.setEnabled(up); if (!up) c.downAt = G.time; }
      c.fallYaw = n[3 + i] ?? c.fallYaw;
    });
  }

  // ================================================================== render (every browser)
  private sheetMesh: THREE.Group | null = null; private dripT = 0;
  render(dt: number) {
    const b = this.bell;
    if (b) {
      if (this.rings !== this.shownRings) { this.shownRings = this.rings; if (G.time - this.myRingT > 3) { this.swingT = 0; if (G.net === 'client' && !G.mute) this.bellSound(); } }
      this.swingT += dt;
      b.swing.rotation.x = this.swingT < 1.6 ? Math.sin(this.swingT * 13) * 0.6 * (1 - this.swingT / 1.6) : 0;
    }
    const m = this.mail;
    if (m) {
      this.lidA += ((this.lidOpen ? 1.45 : 0) - this.lidA) * Math.min(1, dt * 10);
      this.flagV += (((this.flag ? 0 : FLAG_DOWN) - this.flagA) * 260 - this.flagV * 11) * Math.min(dt, 0.03);   // springs up and wobbles
      this.flagA += this.flagV * Math.min(dt, 0.03);
      m.lid.rotation.x = this.lidA; m.flag.rotation.x = this.flagA;
    }
    for (const c of this.cloths) this.heap(c, dt);
    for (const c of this.crows) {
      c.tilt += ((c.up ? 0 : 1.42) - c.tilt) * Math.min(1, dt * (c.up ? 4 : 7));
      // tip over about the foot, toward the fall direction
      q1.setFromAxisAngle(UP, c.fallYaw); q2.setFromAxisAngle(X, c.tilt);
      c.g.quaternion.copy(q1).multiply(q2).multiply(q1.invert()).multiply(q2.setFromAxisAngle(UP, c.yaw));
      // the crow: off and away when it goes over, back on its arm a while after it's up again
      c.birdT = c.up ? Math.max(0, c.birdT - dt * 0.5) : Math.min(1, c.birdT + dt * 0.6);
      const k = c.birdT;
      c.bird.position.set(0.72 + k * 4, 1.92 + k * k * 9, k * 2);
      c.bird.rotation.y = c.up && k < 0.01 ? (Math.sin(G.time * 0.7) > 0.6 ? 1.2 : 0) : -0.6;
      c.bird.rotation.z = k > 0 ? Math.sin(G.time * 30) * 0.4 : 0;
      c.bird.visible = k < 0.98;
    }
    // a sheet over Bob's head (he looks like a ghost), water dripping off him
    const bob = this.bob();
    if (bob?.visual) {
      const sheet = (bob.sheetUntil ?? 0) > bob.now && bob.visual.root.visible;
      if (sheet && !this.sheetMesh) this.sheetMesh = this.buildGhost();
      if (this.sheetMesh) bob.visual.rig.hat.scale.setScalar(sheet ? 0.001 : 1);   // his straw hat is under the sheet
      if (this.sheetMesh) {
        this.sheetMesh.visible = sheet;
        if (sheet) {
          bob.visual.headPos(this.sheetMesh.position);
          this.sheetMesh.quaternion.copy(bob.visual.root.quaternion);
          this.sheetMesh.rotation.z += Math.sin(G.time * 9) * 0.06;
        }
      }
      if ((bob.wetUntil ?? 0) > bob.now && bob.visual.root.visible && G.time > this.dripT) {
        this.dripT = G.time + 0.12;
        bob.visual.headPos(v1); v1.x += (Math.random() - 0.5) * 0.6; v1.z += (Math.random() - 0.5) * 0.6; v1.y -= Math.random() * 1.2;
        G.fx.bits(v1, { count: 1, color: 0x9fd8ff, spread: 0.05, speed: 0.2, up: -0.5, grav: 9, life: 0.5, size: 0.05, grow: 0, alpha: 1 });
      }
    }
  }
  /** A piece lying on the ground = a crumpled heap you can see over the grass (flat it was 2 cm thick: gone). */
  private heap(c: Cloth, dt: number) {
    const o = c.pr.obj, was = (c.at ??= o.position.clone()), sp = was.distanceTo(o.position) / Math.max(dt, 0.001);
    was.copy(o.position);
    const lying = o.visible && !c.pr.heldBy && o.position.distanceTo(v1.copy(c.hang).setY(c.hang.y - c.pr.half)) > 0.4 && o.position.y - G.terrain.height(o.position.x, o.position.z) < 1.4 && sp < 2;
    if (lying && !c.heap) {
      const r = Math.max(c.pr.size.x, c.pr.size.y) * 0.4, g = c.heap = new THREE.Group();
      for (const [k, col, dy] of [[1, CLOTHES[c.i].col, 0], [0.72, CLOTHES[c.i].id === 'sheet' ? 0xff8fb8 : CLOTHES[c.i].col, 0.16], [0.52, CLOTHES[c.i].col, 0.27]] as const) {
        const geo = new THREE.SphereGeometry(r * k, 18, 10), p = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {   // folds
          const a = Math.atan2(p.getZ(i), p.getX(i)), w = 1 + Math.sin(a * 5 + dy * 20) * 0.13 + Math.sin(a * 9 + 1) * 0.05;
          p.setXYZ(i, p.getX(i) * w, p.getY(i) * 0.55 + dy * r * 1.5, p.getZ(i) * w * 0.85);
        }
        geo.computeVertexNormals(); add(geo, col, [0, 0, 0], g);
      }
      c.flat = o.children.slice(); o.add(g);
    }
    if (!c.heap) return;
    if (c.heap.visible !== lying || c.flat![0]?.visible === lying) { c.heap.visible = lying; for (const m of c.flat!) m.visible = !lying; }
    if (lying) { c.heap.quaternion.copy(o.quaternion).invert(); c.heap.position.set(0, 0, 0); }
  }
  /** Bob in the bed sheet: a draped cone with two eye holes. */
  private buildGhost() {
    // local y 0 = his head pivot; the dome is centred on his (big) head, the drape falls to his belly with a wavy hem
    const g = new THREE.Group(), pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 0.5; pts.push(new THREE.Vector2(Math.sin(a) * 0.44, 0.17 + Math.cos(a) * 0.44)); }
    for (let i = 1; i <= 10; i++) { const k = i / 10; pts.push(new THREE.Vector2(0.44 + k * k * 0.26, 0.17 - k * 0.95)); }
    const m = toonMat(0xf6f1e6, { side: THREE.DoubleSide });
    const lathe = new THREE.LatheGeometry(pts, 24), pa = lathe.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {   // a wavy hem: the cloth folds a little more toward the bottom
      const y = pa.getY(i), k = Math.max(0, (0.17 - y) / 0.95), ang = Math.atan2(pa.getZ(i), pa.getX(i)), w = 1 + Math.sin(ang * 7) * 0.07 * k;
      pa.setX(i, pa.getX(i) * w); pa.setZ(i, pa.getZ(i) * w); pa.setY(i, y + Math.sin(ang * 7 + 1) * 0.05 * k * k);
    }
    lathe.computeVertexNormals();
    add(lathe, m, [0, 0, 0], g);
    for (const s of [-1, 1]) add(new THREE.CircleGeometry(0.065, 12), 0x1a1a1a, [s * 0.13, 0.24, 0.415], g, [0, s * 0.3, 0]);
    add(new THREE.TorusGeometry(0.6, 0.025, 6, 28), 0xff8fb8, [0, -0.52, 0], g, [Math.PI / 2, 0, 0]);   // the sheet's pink stripe
    this.scene.add(g);
    return g;
  }
}
