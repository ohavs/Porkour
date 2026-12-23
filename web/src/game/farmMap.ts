import * as THREE from 'three';
import { G } from './ctx';
import { IC, kc } from './icons';
import { POCKETS, pocketThumb } from './pockets';
import { ui } from './uiIcons';
import { t, type Key } from '../i18n';
import { SETTINGS, saveSettings } from './settings';
import type { Game } from './game';
import { canAdmin } from '../net/auth';
import { note } from './missionLab';
import { noteBox } from './labCard';
import { inkOn } from './round';
import { Waypoint, WP_COLOR, flagSvg } from './waypoint';

/**
 * The farm map (user s35: "Tab = a cartoon map with the missions on it, the mission list on the right + a button to
 * show / hide the list on the screen; and a real-render minimap under the timer — then fewer arrows in the world").
 *
 * The picture is the real farm, rendered once from straight above (an orthographic camera, plain daylight, nothing
 * that moves), then given an ink outline + a little extra colour on a 2D canvas = a cartoon map. Both the Tab map and
 * the minimap draw it; what's on it (pigs, Bob, the stash, the cage, mission pins; no loot: user s35, too busy) is drawn live on top.
 */
const N = 1024;
const SRGB = new Uint8Array(256).map((_, i) => { const c = i / 255; return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)); });
const INK = [59, 36, 18];
const MINI = 172, MINI_R = 42;   // minimap: css px, metres from the centre to the edge

/** A map pin in a mission's colour. */
const pinSvg = (c: string, n = 0) => `<svg viewBox="0 0 24 30" width="26" height="32"><path d="M12 29C12 29 3 17.5 3 11a9 9 0 0 1 18 0c0 6.5-9 18-9 18z" fill="${c}" stroke="#3b2412" stroke-width="2" stroke-linejoin="round"/>${n ? `<text x="12" y="15.2" text-anchor="middle" font-family="system-ui,sans-serif" font-style="normal" font-weight="800" font-size="12" fill="${inkOn(c)}">${n}</text>` : '<circle cx="12" cy="11" r="3.6" fill="#fff6e6"/>'}</svg>`;

const svgImg = (svg: string) => {
  const im = new Image();
  im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  return im;
};

interface Pin { x: number; z: number; kind: 'me' | 'pig' | 'bob' | 'stash' | 'cage' | 'mission' | 'wp' | 'thing'; color?: string; num?: number; yaw?: number; label?: string; ic?: 'wolf' | 'bee' }

export class FarmMap {
  img: HTMLCanvasElement | null = null;
  private x0 = 0; private z0 = 0; private size = 1;
  private failed = false;
  // the Tab map
  private el: HTMLElement;
  private stage!: HTMLElement; private pinsEl!: HTMLElement; private side!: HTMLElement;
  isOpen = false;
  private sideKey = '';
  private nextPins = 0;
  // the minimap
  mini: HTMLCanvasElement;
  private mctx: CanvasRenderingContext2D;
  private nextMarks = 0; private marks: { x: number; z: number; color: string; num?: number }[] = [];
  /** My own marker (click the Tab map). */
  wp: Waypoint;
  private icons = { bob: svgImg(IC.bob), stash: svgImg(IC.stash), cage: svgImg(IC.lock), pig: svgImg(IC.pig), wolf: svgImg(IC.wolf), bee: svgImg(IC.bee), flag: svgImg(flagSvg(30)) };

  constructor(private game: Game, private bounds: { x0: number; x1: number; z0: number; z1: number }) {
    const css = document.createElement('style');
    css.textContent = CSS;
    document.head.appendChild(css); this.css = css;
    this.el = document.createElement('div'); this.el.id = 'farmMap'; this.el.className = 'overlay';
    document.body.appendChild(this.el);
    this.wp = new Waypoint(game.gfx.scene, (x, z) => G.terrain.height(x, z));
    this.el.addEventListener('click', (e) => {
      const fm = (e.target as HTMLElement).closest('.fmMap') as HTMLElement | null;
      if (fm) {   // (user s37) click the map = my marker there; click it again (≤ 6 m) = gone
        const r = fm.getBoundingClientRect();
        const x = this.x0 + ((e.clientX - r.left) / r.width) * this.size, z = this.z0 + ((e.clientY - r.top) / r.height) * this.size;
        const w = this.wp.at;
        if (w && Math.hypot(w.x - x, w.z - z) < Math.max(6, this.size * 0.02)) this.wp.clear(); else this.wp.set(x, z);
        this.nextPins = 0;
        return;
      }
      const b = (e.target as HTMLElement).closest('[data-sw]') as HTMLElement | null;
      if (b) {
        const k = b.dataset.sw as 'list' | 'mini';
        if (k === 'list') SETTINGS.hudList = !SETTINGS.hudList; else SETTINGS.minimap = !SETTINGS.minimap;
        saveSettings(); this.sideKey = ''; this.applyHud(); this.renderSide();
        return;
      }
      // admins (s57): a note next to each mission, and the missions card
      const nb = (e.target as HTMLElement).closest<HTMLElement>('[data-note]');
      if (nb) { const id = nb.dataset.note!; if (this.notes.has(id)) this.notes.delete(id); else this.notes.add(id); this.sideKey = ''; this.renderSide(id); return; }
      if ((e.target as HTMLElement).closest('[data-lab]')) { this.game.menu.lab.open(); return; }
      const ln = (e.target as HTMLElement).closest<HTMLElement>('.fmList .m[data-m]');   // (s59) a mission's line = follow only that one (again = all)
      if (ln) { this.game.round.follow(ln.dataset.m!); this.nextMarks = this.nextPins = 0; return; }
      if ((e.target as HTMLElement).closest('[data-close]') || (e.target === this.el && this.downOn === this.el)) this.close();
    });
    this.el.addEventListener('mousedown', (e) => { this.downOn = e.target; });   // (selecting a note's text out of the panel must not close it)
    this.mini = document.createElement('canvas'); this.mini.id = 'miniMap';
    this.mctx = this.mini.getContext('2d')!;
  }

  private notes = new Set<string>(); private downOn: EventTarget | null = null;
  private css: HTMLStyleElement;
  /** Another farm in this page (s40): the map's DOM goes (the new farm's map makes its own). */
  dispose() { this.css.remove(); this.el.remove(); this.mini.remove(); this.wp.dispose(); }

  // ------------------------------------------------------------------ the picture
  /** Render the farm from above once (the first time a round shows the map / minimap). */
  private build() {
    if (this.img || this.failed) return;
    const g = this.game, gfx = g.gfx, r = gfx.renderer, scene = gfx.scene, b = this.bounds;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    this.size = Math.max(b.x1 - b.x0, b.z1 - b.z0) + 24;
    this.x0 = cx - this.size / 2; this.z0 = cz - this.size / 2;
    const half = this.size / 2;
    const cam = new THREE.OrthographicCamera(-half, half, half, -half, 1, 900);
    cam.position.set(cx, 400, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz);   // north (−z) up, +x right
    cam.layers.mask = gfx.camera.layers.mask;
    cam.updateMatrixWorld(true);
    // nothing that moves (or floats over the farm) goes into the picture; plain daylight from above
    const hide: THREE.Object3D[] = [gfx.sky, gfx.clouds, gfx.stars, gfx.moon, gfx.camera, g.markers.points,
      ...g.pigs.map((p) => p.visual.root), ...(g.farmer ? [g.farmer.visual.root] : []), ...g.farm.critters.map((c) => c.visual.root),
      ...g.wolves.wolves.map((w) => w.visual.root), ...g.farm.props.filter((p) => p.mass < 30 || p.value > 0).map((p) => p.obj)].filter(Boolean) as THREE.Object3D[];
    const vis = hide.map((o) => o.visible);
    const lights: [THREE.Light, number][] = [];
    scene.traverse((o) => { if ((o as THREE.Light).isLight) { lights.push([o as THREE.Light, (o as THREE.Light).intensity]); (o as THREE.Light).intensity = 0; } });
    const hemi = new THREE.HemisphereLight(0xfff8ec, 0x8a7a5a, 1.35), sun = new THREE.DirectionalLight(0xfff4e0, 1.5);
    sun.position.set(cx - 60, 200, cz + 90); sun.target.position.set(cx, 0, cz);
    scene.add(hemi, sun, sun.target);
    const fog = scene.fog, bg = scene.background;
    const prevRT = r.getRenderTarget(), prevC = r.getClearColor(new THREE.Color()), prevA = r.getClearAlpha();
    const rt = new THREE.WebGLRenderTarget(N, N, { depthBuffer: true });
    const buf = new Uint8Array(N * N * 4);
    try {
      hide.forEach((o) => { o.visible = false; });
      scene.fog = null; scene.background = null;
      r.setRenderTarget(rt); r.setClearColor(0x6f9a4c, 1); r.clear(); r.render(scene, cam);
      r.readRenderTargetPixels(rt, 0, 0, N, N, buf);
    } catch (e) { console.warn('map', e); this.failed = true; }
    finally {
      hide.forEach((o, i) => { o.visible = vis[i]; });
      for (const [l, k] of lights) l.intensity = k;
      scene.remove(hemi, sun, sun.target); hemi.dispose(); sun.dispose();
      scene.fog = fog; scene.background = bg;
      r.setRenderTarget(prevRT); r.setClearColor(prevC, prevA);
      rt.dispose();
    }
    if (this.failed) return;
    // cartoon: GL rows bottom-up → top-down, linear → sRGB, a touch more colour, ink where the brightness jumps
    const lum = new Float32Array(N * N), rgb = new Uint8ClampedArray(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const s = ((N - 1 - y) * N + x) * 4, d = (y * N + x) * 4;
      let R = SRGB[buf[s]], Gc = SRGB[buf[s + 1]], B = SRGB[buf[s + 2]];
      const m = (R + Gc + B) / 3;
      R = m + (R - m) * 1.12; Gc = m + (Gc - m) * 1.12; B = m + (B - m) * 1.12;
      rgb[d] = R; rgb[d + 1] = Gc; rgb[d + 2] = B; rgb[d + 3] = 255;
      lum[y * N + x] = 0.3 * R + 0.59 * Gc + 0.11 * B;
    }
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
      const i = y * N + x;
      const e = Math.abs(lum[i + 1] - lum[i - 1]) + Math.abs(lum[i + N] - lum[i - N]);
      if (e < 70) continue;
      const k = Math.min(1, (e - 70) / 60) * 0.85, d = i * 4;
      rgb[d] += (INK[0] - rgb[d]) * k; rgb[d + 1] += (INK[1] - rgb[d + 1]) * k; rgb[d + 2] += (INK[2] - rgb[d + 2]) * k;
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = N;
    cv.getContext('2d')!.putImageData(new ImageData(rgb, N, N), 0, 0);
    this.img = cv;
  }
  /** World x / z → 0..1 on the picture. */
  private u(x: number) { return (x - this.x0) / this.size; }
  private v(z: number) { return (z - this.z0) / this.size; }

  /** What's on the map right now. */
  private pins(): Pin[] {
    const g = this.game, L = g.local, out: Pin[] = [];
    const f = g.farm;
    out.push({ x: f.places.stash.x, z: f.places.stash.z, kind: 'stash' });
    out.push({ x: f.cage.center.x, z: f.cage.center.z, kind: 'cage' });
    const now = performance.now();
    if (now >= this.nextMarks) { this.nextMarks = now + 250; this.marks = g.round.missionMarks().map((mk) => ({ x: mk.at.x, z: mk.at.z, color: mk.color, num: mk.num })); }
    const bob = G.farmer, bobOn = !!bob && bob.visual.root.visible && bob.state !== 'off';
    // a mission about Bob = his own icon says it (user s37: no pin on top of him)
    for (const mk of this.marks) if (!bobOn || Math.hypot(mk.x - bob.pos.x, mk.z - bob.pos.z) > 2.5) out.push({ x: mk.x, z: mk.z, kind: 'mission', color: mk.color, num: mk.num });
    if (bobOn) out.push({ x: bob.pos.x, z: bob.pos.z, kind: 'bob' });
    // (user s50) the dangers: wolves at night, the apiary + angry swarms
    for (const w of (G.wolves as { pos: THREE.Vector3; state: string }[])) if (w.state !== 'gone' && w.state !== 'enter') out.push({ x: w.pos.x, z: w.pos.z, kind: 'thing', ic: 'wolf' });
    const bees = f.bees as { hives: { x: number; z: number }[]; swarms: { on: boolean; show: THREE.Vector3 }[] } | undefined;
    if (bees?.hives.length) {
      let x = 0, z = 0; for (const h of bees.hives) { x += h.x; z += h.z; }
      out.push({ x: x / bees.hives.length, z: z / bees.hives.length, kind: 'thing', ic: 'bee' });
      for (const sw of bees.swarms) if (sw.on) out.push({ x: sw.show.x, z: sw.show.z, kind: 'thing', ic: 'bee' });
    }
    if (this.wp.at) out.push({ x: this.wp.at.x, z: this.wp.at.z, kind: 'wp', color: WP_COLOR });
    for (const p of g.pigs) {
      if (p.absent || p === L) continue;
      out.push({ x: p.pos.x, z: p.pos.z, kind: "pig", color: "#" + p.color.toString(16).padStart(6, "0") });
    }
    if (L) out.push({ x: L.pos.x, z: L.pos.z, kind: 'me', yaw: g.cam.yaw });
    return out;
  }

  // ------------------------------------------------------------------ the Tab map
  toggle() { if (this.isOpen) this.close(); else this.open(); }
  open() {
    if (this.game.mode !== 'play' || !this.game.running) return;
    this.build();
    if (!this.img) return;
    this.isOpen = true;
    document.exitPointerLock?.();
    document.getElementById('clickHint')?.classList.remove('show');
    this.el.innerHTML = `<div class="panel fm"><div class="fmMap"><div class="fmStage"></div><div class="fmPins"></div><b class="fmN">N</b></div>` +
      `<div class="fmSide"></div><button class="chip fmX" data-close title="${t('map.close')}">${ui('close', 26)}</button></div>`;
    this.stage = this.el.querySelector('.fmStage')!;
    this.pinsEl = this.el.querySelector('.fmPins')!;
    this.side = this.el.querySelector('.fmSide')!;
    const im = this.img; im.className = 'fmImg'; this.stage.appendChild(im);
    this.sideKey = ''; this.nextPins = 0;
    this.el.classList.add('show');
    this.update();
  }
  close(lock = true) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.remove('show');
    if (lock && this.game.mode === 'play') this.game.input.lock();
  }

  private renderSide(focus = '') {
    if (!this.side) return;
    if (!focus && document.activeElement instanceof HTMLTextAreaElement && this.side.contains(document.activeElement)) return;   // (writing a note)
    const adm = canAdmin();
    const list = document.getElementById('missions');
    const rows = list ? [...list.querySelectorAll('.m')].map((m) => m.outerHTML).join('') : '';
    const sw = (k: string, on: boolean, icon: string, label: string) =>
      `<div class="fmRow">${icon}<span>${label}</span><button class="sw${on ? ' on' : ''}" data-sw="${k}" role="switch" aria-checked="${on}"><i></i></button></div>`;
    // (user s37) under the missions: what's in my pockets — a slot per pocket, the thing's picture, its name under it
    const L = this.game.local, pk = L?.pockets ?? [];
    const slots = Array.from({ length: POCKETS }, (_, i) => {
      const pr = pk[i];
      if (!pr) return `<div class="pk empty"></div>`;
      const nm = pr.label ? t(pr.label as Key) : '', img = pocketThumb(pr);
      return `<div class="pk" title="${nm.replace(/"/g, '&quot;')}">${img ? `<img src="${img}" alt="">` : IC.pocket}<span>${nm}</span>${pr.value > 0 ? `<s>🪙${pr.value}</s>` : ''}</div>`;
    }).join('');
    const pockets = `<h3 class="fmPh">${IC.pocket}${t('map.pockets')} <small>${kc('X')}</small></h3><div class="fmPk">${slots}</div>`;
    const html = `<h3>${t('map.missions')}</h3><div class="fmList">${rows}</div>` + (adm ? `<button class="chip small" data-lab>📝 ${t('lab.title')}</button>` : '') + pockets +
      sw('list', SETTINGS.hudList, IC.paper, t('map.list')) + sw('mini', SETTINGS.minimap, ui('map', 24), t('map.mini'));
    if (html === this.sideKey) return;
    this.sideKey = html;
    const top = this.side.querySelector('.fmList')?.scrollTop ?? 0;
    this.side.innerHTML = html;
    if (adm) for (const r of this.side.querySelectorAll<HTMLElement>('.fmList .m')) {
      const id = r.dataset.m; if (!id) continue;
      const b = document.createElement('button'); b.className = 'nb'; b.dataset.note = id; b.title = t('lab.note'); b.textContent = '📝';
      const mark = () => b.classList.toggle('has', !!note(id)); mark();
      r.appendChild(b);
      if (this.notes.has(id)) { const w = noteBox(id, mark); r.after(w); if (id === focus) w.querySelector('textarea')!.focus(); }
    }
    for (const r of this.side.querySelectorAll<HTMLElement>('.fmList .m:not(.done)')) if (r.dataset.m !== 'quota') r.title = t('map.follow' as Key);
    this.side.querySelector('.fmList')!.scrollTop = top;
  }

  /** Per frame (cheap: pins move 6 times a second). */
  update() {
    const now = performance.now();
    if (this.isOpen) {
      if (this.game.mode !== 'play') { this.close(false); return; }
      if (now >= this.nextPins) {
        this.nextPins = now + 160;
        this.renderSide();
        let h = '';
        for (const p of this.pins()) {
          const l = (this.u(p.x) * 100).toFixed(2), tp = (this.v(p.z) * 100).toFixed(2);
          if (+l < -2 || +l > 102 || +tp < -2 || +tp > 102) continue;
          const at = `style="left:${l}%;top:${tp}%`;
          if (p.kind === 'wp') h += `<i class="pm pw" ${at}">${flagSvg(34)}</i>`;
          else if (p.kind === 'mission') h += `<i class="pm" ${at}">${pinSvg(p.color!, p.num)}</i>`;
          else if (p.kind === 'stash') h += `<i class="pi" ${at}">${IC.stash}</i>`;
          else if (p.kind === 'cage') h += `<i class="pi" ${at}">${IC.lock}</i>`;
          else if (p.kind === 'bob') h += `<i class="pi pb" ${at}">${IC.bob}</i>`;
          else if (p.kind === 'thing') h += `<i class="pi pt" ${at}">${IC[p.ic!]}</i>`;
          else if (p.kind === 'pig') h += `<i class="pp" ${at};background:${p.color}">${IC.pig}</i>`;
          else h += `<i class="pme" ${at};transform:translate(-50%,-50%) rotate(${(Math.PI - (p.yaw ?? 0)).toFixed(3)}rad)"></i>`;
        }
        this.pinsEl.innerHTML = h;
      }
    }
    this.updateMini(now);
  }

  /** The on-screen list + minimap switches (settings) applied to the HUD. */
  applyHud() {
    document.body.classList.toggle('noList', !SETTINGS.hudList);
    this.mini.style.display = SETTINGS.minimap && this.game.mode === 'play' ? '' : 'none';
  }

  // ------------------------------------------------------------------ the minimap
  private updateMini(now: number) {
    const show = SETTINGS.minimap && this.game.mode === 'play' && this.game.running && !this.game.local.out;
    if (this.mini.style.display !== (show ? '' : 'none')) this.mini.style.display = show ? '' : 'none';
    if (!show) return;   // (user s37: it looked low-FPS at 15 redraws a second — every frame now, the mission pins 4×/s)
    this.build();
    const img = this.img; if (!img) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(MINI * dpr);
    if (this.mini.width !== W) { this.mini.width = this.mini.height = W; }
    const c = this.mctx, L = this.game.local, yaw = this.game.cam.yaw;
    const s = W / (2 * MINI_R);   // canvas px per metre
    // heading up: turn the map so the way the camera looks points to the top
    const rot = -Math.PI / 2 - Math.atan2(Math.cos(yaw), Math.sin(yaw));
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, W);
    c.save();
    c.beginPath(); c.arc(W / 2, W / 2, W / 2 - 1, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#6f9a4c'; c.fillRect(0, 0, W, W);
    c.translate(W / 2, W / 2); c.rotate(rot);
    const k = (N / this.size);   // picture px per metre
    c.drawImage(img, (L.pos.x - this.x0) * k - MINI_R * 1.5 * k, (L.pos.z - this.z0) * k - MINI_R * 1.5 * k, MINI_R * 3 * k, MINI_R * 3 * k,
      -MINI_R * 1.5 * s, -MINI_R * 1.5 * s, MINI_R * 3 * s, MINI_R * 3 * s);
    c.restore();
    // pins (screen space: rotate their offset)
    const cr = Math.cos(rot), sr = Math.sin(rot), Rm = W / 2 - 10 * dpr;
    const at = (x: number, z: number, clampEdge: boolean): [number, number] | null => {
      const dx = (x - L.pos.x) * s, dz = (z - L.pos.z) * s;
      let px = dx * cr - dz * sr, py = dx * sr + dz * cr;
      const d = Math.hypot(px, py);
      if (d > Rm) { if (!clampEdge) return null; px *= Rm / d; py *= Rm / d; }
      return [W / 2 + px, W / 2 + py];
    };
    const ink = '#3b2412';
    const order: Pin['kind'][] = ['stash', 'cage', 'mission', 'thing', 'bob', 'pig', 'wp'];
    const pins = this.pins();
    for (const kind of order) for (const p of pins) {
      if (p.kind !== kind) continue;
      const q = at(p.x, p.z, kind === 'mission' || kind === 'stash' || kind === 'wp');
      if (!q) continue;
      const [x, y] = q;
      if (kind === 'wp') { const z = 24 * dpr; if (this.icons.flag.complete) c.drawImage(this.icons.flag, x - z * 0.2, y - z * 1.2, z, z * 1.25); }
      else if (kind === 'mission') {   // a map pin (players are round pig faces: never mixed up — user s35)
        const r = (p.num ? 8 : 6) * dpr; c.fillStyle = p.color!; c.strokeStyle = ink; c.lineWidth = 2 * dpr; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(x, y); c.arc(x, y - r * 1.9, r, Math.PI * 0.78, Math.PI * 2.22); c.closePath(); c.fill(); c.stroke();
        if (p.num) { c.fillStyle = inkOn(p.color!); c.font = `800 ${r * 1.35}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(p.num), x, y - r * 1.82); }
        else { c.fillStyle = '#fff6e6'; c.beginPath(); c.arc(x, y - r * 1.9, r * 0.38, 0, 7); c.fill(); }
      } else if (kind === 'pig') {
        const r = 10 * dpr; c.fillStyle = p.color!; c.strokeStyle = ink; c.lineWidth = 2.2 * dpr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
        if (this.icons.pig.complete) c.drawImage(this.icons.pig, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
      } else if (kind === 'thing') {   // a danger: a red-ringed badge
        const r = 9 * dpr, im = this.icons[p.ic!]; c.fillStyle = '#fff1dc'; c.strokeStyle = '#c23b2e'; c.lineWidth = 2.4 * dpr;
        c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
        if (im.complete) c.drawImage(im, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
      } else {
        const im = kind === 'bob' ? this.icons.bob : kind === 'stash' ? this.icons.stash : this.icons.cage, z = (kind === 'bob' ? 22 : 17) * dpr;
        if (im.complete) c.drawImage(im, x - z / 2, y - z / 2, z, z);
      }
    }
    // me: an arrow in the middle, pointing where my pig faces (relative to the camera = up)
    const fy = rot + Math.atan2(Math.cos(L.yaw), Math.sin(L.yaw));
    c.save(); c.translate(W / 2, W / 2); c.rotate(fy + Math.PI / 2);
    const a = 8 * dpr;
    c.fillStyle = '#fff6e6'; c.strokeStyle = ink; c.lineWidth = 2.2 * dpr; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, -a * 1.2); c.lineTo(a * 0.85, a); c.lineTo(0, a * 0.45); c.lineTo(-a * 0.85, a); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
}

const CSS = `
#farmMap { z-index: 12; }
#farmMap .fm { position: relative; display: flex; gap: 16px; align-items: stretch; padding: 16px; max-height: 94vh; max-width: 96vw; overflow: visible; box-sizing: border-box; }
#farmMap .fmMap { position: relative; width: min(82vh, 62vw); aspect-ratio: 1; flex: none; border-radius: 16px; overflow: hidden;
  border: 4px solid #2a170b; box-shadow: inset 0 0 40px rgba(60,30,5,.55); background: #6f9a4c; }
#farmMap .fmStage, #farmMap .fmPins { position: absolute; inset: 0; }
#farmMap .fmImg { width: 100%; height: 100%; display: block; filter: sepia(.12) saturate(1.1); }
#farmMap .fmStage::after { content: ''; position: absolute; inset: 0; box-shadow: inset 0 0 60px 10px rgba(80,45,10,.45); pointer-events: none; }
#farmMap .fmPins i { position: absolute; transform: translate(-50%, -50%); display: flex; pointer-events: none; }
#farmMap .fmPins .pm { transform: translate(-50%, -100%); filter: drop-shadow(0 2px 0 rgba(0,0,0,.35)); }
#farmMap .fmPins .pw { transform: translate(-20%, -96%); }
#farmMap .fmMap { cursor: crosshair; }
#farmMap .fmPins .pi svg { width: 30px; height: 30px; filter: drop-shadow(0 2px 0 rgba(0,0,0,.35)); }
#farmMap .fmPins .pb svg { width: 38px; height: 38px; }
#farmMap .fmPins .pt { width: 30px; height: 30px; border-radius: 50%; background: #fff1dc; border: 3px solid #c23b2e; align-items: center; justify-content: center; }
#farmMap .fmPins .pt svg { width: 22px; height: 22px; }
#farmMap .fmPins .pp { width: 30px; height: 30px; border-radius: 50%; border: 3px solid #3b2412; align-items: center; justify-content: center; box-sizing: border-box; }
#farmMap .fmPins .pp svg { width: 22px; height: 22px; }
#farmMap .fmPins .pme { width: 0; height: 0; border-left: 11px solid transparent; border-right: 11px solid transparent; border-bottom: 26px solid #fff6e6;
  filter: drop-shadow(0 0 0 #3b2412) drop-shadow(0 0 2px #3b2412) drop-shadow(0 0 1px #3b2412); }
#farmMap .fmN { position: absolute; top: 8px; inset-inline-end: 12px; font-family: Title; font-weight: normal; font-size: 24px; color: #fff6e6; text-shadow: 0 2px 0 #2a170b, 0 0 6px #2a170b; }
#farmMap .fmSide { width: 270px; display: flex; flex-direction: column; gap: 8px; overflow: auto; font-size: 15px; }
#farmMap .fmSide h3 { margin: 0; font-family: Title; font-weight: normal; color: var(--gold); font-size: 26px; text-shadow: 0 3px 0 #2a170b; }
#farmMap .fmList { flex: 1; overflow: auto; padding-inline-end: 4px; }
#farmMap .fmList .m { border-radius: 8px; padding: 1px 4px; cursor: pointer; } #farmMap .fmList .m:hover { background: rgba(255,246,230,.12); } #farmMap .fmList .m.trk { box-shadow: inset 0 0 0 2px var(--gold); color: var(--gold); }
#farmMap .fmList .m { display: flex; gap: 7px; align-items: baseline; margin: 4px 0; }
#farmMap .fmList .m i { font-style: normal; min-width: 16px; flex: none; color: var(--gold); align-self: flex-start; margin-top: 2px; display: flex; }
#farmMap .fmList .m > span { flex: 1; min-width: 0; } #farmMap .fmList .m.done { opacity: .55; text-decoration: line-through; }
#farmMap .fmList .m s { text-decoration: none; color: var(--gold); font-size: 13px; }
#farmMap .fmList .bar { height: 7px; border-radius: 5px; background: rgba(255,246,230,.15); margin: 4px 0 2px; overflow: hidden; }
#farmMap .fmList .bar > div { height: 100%; background: linear-gradient(90deg, var(--gold), #fff3b0); }
#farmMap .fmList .qn { font-size: 12px; color: var(--gold); } #farmMap .fmList .how { display: none; }
#farmMap .fmRow { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 12px; background: rgba(255,246,230,.1); }
#farmMap .fmRow > span { flex: 1; } #farmMap .fmRow > svg { width: 24px; height: 24px; flex: none; }
#farmMap .fmPh { display: flex; align-items: center; gap: 6px; font-size: 22px !important; }
#farmMap .fmPh svg { width: 26px; height: 26px; } #farmMap .fmPh small { margin-inline-start: auto; }
#farmMap .fmPk { display: flex; gap: 8px; }
#farmMap .fmPk .pk { position: relative; flex: 1; min-width: 0; aspect-ratio: 1; border-radius: 12px; background: rgba(255,246,230,.12); box-shadow: inset 0 0 0 2px rgba(255,209,102,.4);
  display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 4px; box-sizing: border-box; }
#farmMap .fmPk .pk.empty { background: rgba(0,0,0,.18); box-shadow: inset 0 0 0 2px rgba(255,246,230,.15); }
#farmMap .fmPk .pk img, #farmMap .fmPk .pk svg { width: 70%; height: 62%; object-fit: contain; }
#farmMap .fmPk .pk span { font-size: 12px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#farmMap .fmPk .pk s { position: absolute; top: 2px; inset-inline-end: 4px; text-decoration: none; font-size: 11px; color: var(--gold); }
#farmMap .fmX { position: absolute; top: -14px; inset-inline-end: -14px; padding: 4px; line-height: 0; }
#missions .mslot { display: flex; justify-content: right; }
#missions .mb { text-shadow: 0 2px 0 rgba(40,20,5,.95), 0 0 5px rgba(40,20,5,.9), 0 0 2px rgba(40,20,5,1); }
#miniMap { display: block; width: ${MINI}px; height: ${MINI}px; margin: 6px 0 4px; border-radius: 50%; pointer-events: none;
  border: 4px solid #2a170b; outline: 3px solid #8a5a30; outline-offset: -7px; box-shadow: 0 4px 0 rgba(0,0,0,.3); box-sizing: border-box; }
body.noList #missions .mb > :not(.goal) { display: none; }
@media (max-width: 760px) { #farmMap .fm { flex-direction: column; } #farmMap .fmMap { width: min(92vw, 58vh); } #farmMap .fmSide { width: auto; max-height: 30vh; } }
`;
