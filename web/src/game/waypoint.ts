import * as THREE from 'three';
import { t } from '../i18n';

/**
 * The player's own map marker (user s37: "mark a destination on the map, shown clearly in the game itself, a bit like
 * Fortnite; it goes away when you get there"). Click the Tab map = set it there (click it again = clear it). In the
 * world: a tall light beam + a ring on the ground, and a screen marker with the distance that sticks to the screen
 * edge when the spot is off screen. Local to this browser (teammates don't see it).
 */
export const WP_COLOR = '#3fd0ff';
/** My marker = a flag (mission pins are drop pins in their colours: never mixed up). */
export const flagSvg = (w = 30) => `<svg viewBox="0 0 24 30" width="${w}" height="${Math.round(w * 1.25)}"><path d="M5 28.5V3" stroke="#3b2412" stroke-width="4.4" stroke-linecap="round"/><path d="M5 28.5V3" stroke="#fff6e6" stroke-width="2" stroke-linecap="round"/>` +
  `<path d="M6 3.5h14.5l-3.6 5 3.6 5H6z" fill="${WP_COLOR}" stroke="#3b2412" stroke-width="2" stroke-linejoin="round"/><circle cx="5" cy="28.5" r="1.9" fill="#3b2412"/></svg>`;
const NEAR = 4;   // metres: reached = gone

const beamMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide,
  uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(WP_COLOR) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float uT; uniform vec3 uC; varying vec2 vUv;' +
    'void main(){ float a = pow(1.0 - vUv.y, 1.6) * (0.55 + 0.15 * sin(uT * 3.0 + vUv.y * 30.0));' +
    ' float e = 1.0 - abs(vUv.x * 2.0 - 1.0); gl_FragColor = vec4(uC * 1.6, a * (0.35 + 0.65 * e)); }',
});

export class Waypoint {
  at: THREE.Vector3 | null = null;
  private g = new THREE.Group();
  private mat = beamMat();
  private ring: THREE.Mesh;
  private el: HTMLElement;
  private v = new THREE.Vector3();
  private time = 0;

  constructor(scene: THREE.Scene, private height: (x: number, z: number) => number) {
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 70, 16, 1, true), this.mat);
    beam.position.y = 35; beam.renderOrder = 7; beam.frustumCulled = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 40),
      new THREE.MeshBasicMaterial({ color: WP_COLOR, transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.08; this.ring.renderOrder = 7;
    this.g.add(beam, this.ring); this.g.visible = false;
    scene.add(this.g);
    this.el = document.createElement('div'); this.el.id = 'wpMark';
    this.el.innerHTML = `${flagSvg(30)}<b></b>`;
    document.body.appendChild(this.el);
    const css = document.createElement('style');
    css.textContent = `#wpMark { position: fixed; left: 0; top: 0; z-index: 3; display: none; flex-direction: column; align-items: center; pointer-events: none;
  filter: drop-shadow(0 2px 0 rgba(0,0,0,.4)); will-change: transform; }
#wpMark b { font: 700 14px system-ui, sans-serif; color: #fff6e6; background: rgba(40,22,8,.75); border-radius: 8px; padding: 0 7px; margin-top: 1px; unicode-bidi: plaintext; }
#wpMark.edge svg { animation: wpPulse .9s ease-in-out infinite; } @keyframes wpPulse { 50% { transform: scale(1.18); } }`;
    document.head.appendChild(css); this.css = css;
  }
  private css: HTMLStyleElement;
  dispose() { this.el.remove(); this.css.remove(); }

  set(x: number, z: number) {
    this.at = new THREE.Vector3(x, this.height(x, z), z);
    this.g.position.copy(this.at); this.g.visible = true;
  }
  clear() { this.at = null; this.g.visible = false; this.el.style.display = 'none'; }

  /** Per frame, after the camera moved. `me` = my pig's position (null = not playing: hide). */
  update(cam: THREE.Camera, me: THREE.Vector3 | null, dt: number) {
    if (!this.at || !me) { this.el.style.display = 'none'; this.g.visible = false; return; }
    const d = Math.hypot(me.x - this.at.x, me.z - this.at.z);
    if (d < NEAR) { this.clear(); return; }
    this.g.visible = true;
    this.time += dt; this.mat.uniforms.uT.value = this.time;
    const s = 1 + 0.12 * Math.sin(this.time * 4); this.ring.scale.set(s, s, s);
    // the screen marker: over the spot (2 m up); off screen / behind = stuck to the edge, pointing the way
    const W = innerWidth, H = innerHeight, m = 40;
    const v = this.v.copy(this.at); v.y += 2;
    v.project(cam);
    let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
    const behind = v.z > 1;
    let edge = behind || x < m || x > W - m || y < m || y > H - m;
    if (behind) { x = W - x; y = H - y; if (Math.abs(x - W / 2) < 1 && Math.abs(y - H / 2) < 1) x += 1; }
    if (edge) {   // push it out from the centre onto the screen's border
      const cx = W / 2, cy = H / 2, dx = x - cx, dy = y - cy;
      const k = Math.min((W / 2 - m) / Math.max(1e-3, Math.abs(dx)), (H / 2 - m) / Math.max(1e-3, Math.abs(dy)));
      if (behind || k < 1) { x = cx + dx * k; y = cy + dy * k; } else edge = false;
    }
    this.el.style.display = 'flex';
    this.el.classList.toggle('edge', edge);
    this.el.style.transform = `translate(${(x - 6).toFixed(1)}px, ${(y - 37).toFixed(1)}px)`;
    const b = this.el.lastElementChild as HTMLElement, txt = t('map.dist', { n: Math.round(d) });
    if (b.textContent !== txt) b.textContent = txt;
  }
}
