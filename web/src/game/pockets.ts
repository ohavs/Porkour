import * as THREE from 'three';
import type { Prop } from '../world/props';
import { G } from './ctx';

/**
 * Pockets (user s29: "loot pockets — pick up and keep cigarettes and other things"). A pig keeps up to `POCKETS` small
 * things out of sight: X (pad: D-pad → when there's nobody to pass to) puts what the hooves hold in, X with empty hooves
 * takes the last one out again. Pocketed things are hidden like banked ones (Bob can't see what you carry); loot in a
 * pocket banks itself once you're in the stash; Bob grabbing you / the grill / the gulag spills them on the ground.
 * The logic lives in pig.ts (host); this file = the rules + the HUD thumbnails.
 */
export const POCKETS = 3;
/** In some pig's pocket (banked = hidden, but not gone: a restock must not pull it out). */
export const inPocket = (pr: Prop) => (G.pigs as { pockets: Prop[] }[]).some((p) => p.pockets.includes(pr));
/** Small enough to pocket: a light, small, loose prop (no furniture, no wheelbarrow, no shop gadget, nothing in a socket). */
export function pocketable(h: unknown): h is Prop {
  const p = h as Prop;
  if (!p || p.kind !== 'prop' || p.banked || p.pooled || p.dockedIn || p.pushAt || p.def.coop || p.helper) return false;
  if (p.mass > 3 || Math.max(p.size.x, p.size.y, p.size.z) > 0.62) return false;
  return !p.noGrab?.();
}

// ---------------------------------------------------------------- thumbnails (the HUD shows what's in each pocket)
const SIZE = 64;
let renderer: THREE.WebGLRenderer | null = null;
let rt: THREE.WebGLRenderTarget | null = null;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
scene.add(new THREE.HemisphereLight(0xfff3dc, 0x6b5a48, 2.2));
{ const d = new THREE.DirectionalLight(0xffffff, 2.4); d.position.set(1.5, 3, 2); scene.add(d); }
const cache = new Map<string, string>();
const buf = new Uint8Array(SIZE * SIZE * 4);
const toSrgb = (v: number) => { const c = v / 255; return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); };
const SRGB = new Uint8Array(256).map((_, i) => toSrgb(i));

export function initPocketThumbs(r: THREE.WebGLRenderer) { renderer = r; }

/** A small picture of the thing (cached per kind), '' when it can't be drawn (no renderer yet). */
export function pocketThumb(pr: Prop): string {
  const key = pr.def.id ?? pr.label ?? pr.def.model ?? 'x';
  const hit = cache.get(key); if (hit !== undefined) return hit;
  if (!renderer) return '';
  let url = '';
  const obj = pr.obj, parent = obj.parent, vis = obj.visible;
  const p0 = obj.position.clone(), q0 = obj.quaternion.clone();
  const r = renderer;
  const prevRT = r.getRenderTarget(), prevC = r.getClearColor(new THREE.Color()), prevA = r.getClearAlpha();
  try {
    rt ??= new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true });
    scene.add(obj); obj.position.set(0, 0, 0); obj.quaternion.setFromEuler(new THREE.Euler(0.25, -0.6, 0)); obj.visible = true;
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), len = Math.max(0.05, box.getSize(new THREE.Vector3()).length());
    cam.position.copy(c).add(new THREE.Vector3(0, 0.25, 1).normalize().multiplyScalar((len * 0.5) / Math.tan((cam.fov * Math.PI) / 360) * 1.05));
    cam.lookAt(c);
    const masks: [THREE.Object3D, number][] = [];   // (far crumbs are switched off on layer 0 by Gfx: on for the picture)
    obj.traverse((o) => { masks.push([o, o.layers.mask]); o.layers.mask = 1; });
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam);
    for (const [o, m] of masks) o.layers.mask = m;
    r.readRenderTargetPixels(rt, 0, 0, SIZE, SIZE, buf);
    const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
    const g = cv.getContext('2d')!, img = g.createImageData(SIZE, SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {   // (the GL rows come bottom-up; linear → sRGB)
      const s = ((SIZE - 1 - y) * SIZE + x) * 4, d = (y * SIZE + x) * 4;
      img.data[d] = SRGB[buf[s]]; img.data[d + 1] = SRGB[buf[s + 1]]; img.data[d + 2] = SRGB[buf[s + 2]]; img.data[d + 3] = buf[s + 3];
    }
    g.putImageData(img, 0, 0);
    url = cv.toDataURL('image/png');
  } catch { url = ''; }
  finally {
    r.setRenderTarget(prevRT); r.setClearColor(prevC, prevA);
    if (parent) parent.add(obj); else scene.remove(obj);
    obj.position.copy(p0); obj.quaternion.copy(q0); obj.visible = vis; obj.updateMatrixWorld(true);
  }
  cache.set(key, url);
  return url;
}
