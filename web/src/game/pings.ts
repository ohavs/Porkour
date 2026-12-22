import * as THREE from 'three';
import { t } from '../i18n';
import { G } from './ctx';
import { IC } from './icons';

/**
 * Pings (user s55: "a mark on a mouse-wheel click — look somewhere, click, it's marked; you can mark things too,
 * just like Fortnite"). The wheel button (MMB) marks where my crosshair is: a spot on the ground, or a thing (loot,
 * Bob, an animal, a pig) — a thing's mark rides on it. Everyone in the room sees it, in the pinger's colour, with an
 * icon for what it is and the distance; it sticks to the screen edge when it's off screen. One mark per pig (a new one
 * replaces it), gone after a while or when I walk up to a spot. Online: the player's click goes to the host
 * (sync.ts `T.MARK`), the host replays it to everyone as a game event (`ping`).
 */
export type PingKind = 'spot' | 'bob' | 'loot' | 'thing' | 'animal' | 'pig';
const ICON: Record<PingKind, string> = { spot: '', bob: IC.bob, loot: IC.coin, thing: IC.grab, animal: IC.feet, pig: IC.pig };
const LIFE = { spot: 9, thing: 12 };

interface Ping {
  who: number; color: string; kind: PingKind; at: THREE.Vector3; follow: (() => THREE.Vector3 | null) | null;
  until: number; el: HTMLElement; g: THREE.Group; ring: THREE.Mesh; born: number; far?: boolean;
}

const ringGeo = new THREE.RingGeometry(0.55, 0.8, 32), beamGeo = new THREE.CylinderGeometry(0.12, 0.12, 14, 10, 1, true);

export class Pings {
  private list: Ping[] = [];
  private v = new THREE.Vector3();
  private css: HTMLStyleElement;
  constructor(private scene: THREE.Scene) {
    this.css = document.createElement('style');
    this.css.textContent = `.pingMk { position: fixed; left: 0; top: 0; z-index: 3; display: none; flex-direction: column; align-items: center; pointer-events: none;
  filter: drop-shadow(0 2px 0 rgba(0,0,0,.45)); will-change: transform; }
.pingMk .pd { width: 34px; height: 34px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); border: 3px solid #3b2412; background: var(--pc);
  display: flex; align-items: center; justify-content: center; }
.pingMk .pd > * { transform: rotate(45deg); width: 22px; height: 22px; }
.pingMk .pd > i { width: 10px; height: 10px; border-radius: 50%; background: #fff6e6; border: 2px solid #3b2412; }
.pingMk b { font: 700 13px system-ui, sans-serif; color: #fff6e6; background: rgba(40,22,8,.75); border-radius: 8px; padding: 0 6px; margin-top: 4px; unicode-bidi: plaintext; }
.pingMk.pop .pd { animation: pingPop .45s ease-out; } @keyframes pingPop { 0% { transform: rotate(-45deg) scale(1.9); } 100% { transform: rotate(-45deg) scale(1); } }
.pingMk.edge .pd { animation: pingPulse .9s ease-in-out infinite; } @keyframes pingPulse { 50% { transform: rotate(-45deg) scale(1.15); } }`;
    document.head.appendChild(this.css);
  }

  /** Show a ping (every browser, from the `ping` event). `follow` = the thing it marks (it rides on it). */
  add(who: number, color: string, kind: PingKind, at: THREE.Vector3, follow: Ping['follow'], me: boolean) {
    this.remove(who);
    const el = document.createElement('div'); el.className = 'pingMk pop';
    el.style.setProperty('--pc', color);
    el.innerHTML = `<div class="pd">${ICON[kind] || '<i></i>'}</div><b></b>`;
    document.body.appendChild(el);
    const g = new THREE.Group();
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, fog: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; ring.renderOrder = 7;
    const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    beam.position.y = 7; beam.renderOrder = 7;
    g.add(ring, beam); g.position.copy(at); this.scene.add(g);
    if (follow) ring.visible = false;   // (a thing: the marker rides on it, no ground ring)
    this.list.push({ who, color, kind, at: at.clone(), follow, until: G.time + (follow ? LIFE.thing : LIFE.spot), el, g, ring, born: G.time });
    G.audio.play('ding', { vol: me ? 0.35 : 0.5, pitch: 1.7 + who * 0.08 });
  }
  private remove(who: number) {
    const i = this.list.findIndex((p) => p.who === who);
    if (i < 0) return;
    this.drop(this.list[i]); this.list.splice(i, 1);
  }
  private drop(p: Ping) {
    p.el.remove(); this.scene.remove(p.g);
    for (const m of p.g.children as THREE.Mesh[]) (m.material as THREE.Material).dispose();
  }
  clear() { for (const p of this.list) this.drop(p); this.list = []; }
  dispose() { this.clear(); this.css.remove(); }

  /** Per frame after the camera moved; `me` = my pig (null = not playing: hide them all). */
  update(cam: THREE.Camera, me: THREE.Vector3 | null, myIndex: number) {
    const W = innerWidth, H = innerHeight, m = 40;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      const f = p.follow, fp = f ? f() : null;
      if (fp) p.at.copy(fp);
      const d = me ? Math.hypot(me.x - p.at.x, me.z - p.at.z) : 0;
      // gone: its time is up, or (a spot I marked myself, away from me) I got there; a thing that left the world (banked, eaten…)
      if (d > 7) p.far = true;
      const gone = G.time > p.until || G.time < p.born - 1 || (!f && p.who === myIndex && p.far && d < 3)
        || (!!f && !fp);
      if (gone) { this.drop(p); this.list.splice(i, 1); continue; }
      p.g.position.copy(p.at); p.g.visible = !!me;
      const s = 1 + 0.15 * Math.sin((G.time - p.born) * 5); p.ring.scale.set(s, s, s);
      if (!me) { p.el.style.display = 'none'; continue; }
      const v = this.v.copy(p.at); v.y += f ? 1.6 : 1.2;
      v.project(cam);
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      const behind = v.z > 1;
      let edge = behind || x < m || x > W - m || y < m || y > H - m;
      if (behind) { x = W - x; y = H - y; if (Math.abs(x - W / 2) < 1 && Math.abs(y - H / 2) < 1) x += 1; }
      if (edge) {
        const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy;
        const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(dx)), (H / 2 - m) / Math.max(1e-3, Math.abs(dy)));
        if (behind || k < 1) { x = cx + dx * k; y = cy + dy * k; } else edge = false;
      }
      p.el.style.display = 'flex';
      p.el.classList.toggle('edge', edge);
      if (G.time - p.born > 0.5) p.el.classList.remove('pop');
      p.el.style.transform = `translate(${(x - 17).toFixed(1)}px, ${(y - 48).toFixed(1)}px)`;
      const b = p.el.lastElementChild as HTMLElement, txt = t('map.dist', { n: Math.round(d) });
      if (b.textContent !== txt) b.textContent = txt;
    }
  }
}
