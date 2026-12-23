import * as THREE from 'three';
import { G } from './ctx';
import type { Game } from './game';

const MAX = 160;
const VERT = `attribute vec4 aColor; attribute float aSize; attribute float aNum; uniform float uPx; varying vec4 vColor; varying float vNum;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * clamp(16.0 / max(-mv.z, 0.1), 0.8, 1.3) * uPx;
  vColor = aColor; vNum = aNum;
}`;
// a fat cartoon arrow pointing down, with a dark outline (drawn in the point sprite, no texture)
const FRAG = `varying vec4 vColor; varying float vNum; uniform sampler2D uNums;
float box(vec2 q, float g) { return (q.y > -0.42 - g && q.y < 0.12 + g && abs(q.x) < 0.42 + g) || (q.y >= 0.12 && abs(q.x) < (0.42 + g * 1.4 - q.y) * 1.4) ? 1.0 : 0.0; }
float tri(vec2 q, float g) { return (q.y > -0.34 - g && q.y < 0.40 + g && abs(q.x) < (0.40 + g * 1.6 - q.y) * 0.62) ? 1.0 : 0.0; }
void main() {
  vec2 q = gl_PointCoord - 0.5;
  bool num = vNum > 0.5;   // a long mission list: a sign with the mission's number
  float inner = num ? box(q, 0.0) : tri(q, 0.0), outer = num ? box(q, 0.06) : tri(q, 0.07);
  if (outer < 0.5 || vColor.a < 0.01) discard;
  vec3 c = inner > 0.5 ? vColor.rgb * (1.05 - q.y * 0.5) : vec3(0.23, 0.14, 0.07);
  if (num) {
    vec2 u = (q + vec2(0.36, 0.42)) / vec2(0.72, 0.60);
    if (u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0) {
      float n = floor(vNum + 0.5), k = texture2D(uNums, vec2((mod(n, 10.0) + u.x) / 10.0, 1.0 - (floor(n / 10.0) + u.y) / 10.0)).r;
      c = mix(c, dot(vColor.rgb, vec3(0.3, 0.59, 0.11)) > 0.22 ? vec3(0.03, 0.012, 0.004) : vec3(1.0, 0.92, 0.78), k);
    }
  }
  gl_FragColor = vec4(c, vColor.a);
}`;

/** 0–99, one cell each (10 × 10). */
let nums: THREE.CanvasTexture | null = null;
function numbers() {
  if (nums) return nums;
  const S = 48, cv = document.createElement('canvas'); cv.width = cv.height = S * 10;
  const c = cv.getContext('2d')!; c.fillStyle = '#000'; c.fillRect(0, 0, S * 10, S * 10);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${S * 0.86}px system-ui, sans-serif`;
  for (let i = 0; i < 100; i++) c.fillText(String(i), (i % 10 + 0.5) * S, (Math.floor(i / 10) + 0.55) * S, S * 0.96);
  nums = new THREE.CanvasTexture(cv); nums.minFilter = THREE.LinearFilter; nums.generateMipmaps = false;
  return nums;
}
const GOLD = new THREE.Color(0xffd166), tmpC = new THREE.Color();
const v1 = new THREE.Vector3();

/**
 * Bobbing arrows over the things worth taking (gold: loot — bigger for valuables; pink: what an open prank is about),
 * seen through walls and fading with distance. One point cloud = one draw call.
 */
export class Markers {
  private pos = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private size = new Float32Array(MAX);
  private num = new Float32Array(MAX);
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  points: THREE.Points;

  constructor(scene: THREE.Scene, private game: Game) {
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('aNum', new THREE.BufferAttribute(this.num, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, uniforms: { uPx: { value: 1 }, uNums: { value: numbers() } } });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false; this.points.renderOrder = 999;
    scene.add(this.points);
  }

  update(cam: THREE.Camera, px: number) {
    const g = this.game, L = g.local, r = g.round;
    this.mat.uniforms.uPx.value = px;
    let n = 0;
    const t = G.time;
    const put = (p: THREE.Vector3, top: number, c: THREE.Color, size: number, range: number, seed: number, fade = 8, num = 0) => {
      if (n >= MAX) return;
      const d = p.distanceTo(cam.position);
      const a = Math.min(1, Math.max(0, (range - d) / fade)) * Math.min(1, Math.max(0, (d - 1.6) / 1.5));
      if (a <= 0.01) return;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y + top + 0.55 + Math.sin(t * 3.2 + seed) * 0.1; this.pos[n * 3 + 2] = p.z;
      this.col[n * 4] = c.r; this.col[n * 4 + 1] = c.g; this.col[n * 4 + 2] = c.b; this.col[n * 4 + 3] = a * 0.95;
      this.size[n] = num ? size * 1.15 : size; this.num[n] = num;
      n++;
    };
    const show = r.phase !== 'end' && g.running && !L.out;
    if (show) {
      // one arrow per open prank, in the colour of its line in the mission list (Bob's pranks side by side over him)
      const mission = new Set<unknown>(), rng = r.trackAt() >= 0 ? 400 : 38;   // (the one I follow: seen from anywhere)
      for (const mk of r.missionMarks()) {
        const off = (mk as { off?: number }).off ?? 0;
        tmpC.set(mk.color);
        if (off) { v1.copy(mk.at); v1.x += (off % 2 ? 1 : -1) * Math.ceil(off / 2) * 0.45; put(v1, mk.top, tmpC, 30, rng, mk.i, 10, mk.num); }
        else put(mk.at, mk.top, tmpC, 32, rng, mk.i, 10, mk.num);   // (s35: mission arrows only within ~35 m; the map + minimap show them all)
      }
      const held = new Set(g.pigs.map((p) => p.held));
      for (const pr of g.farm.props) {
        // (furniture is loot too, but a house full of arrows was noise: only the real valuables get one)
        if (pr.banked || pr.heldBy || pr.value < 25 || mission.has(pr) || held.has(pr) || pr.def.id?.startsWith('f_')) continue;
        const big = pr.value >= 60;
        put(pr.obj.position, pr.half, GOLD, big ? 26 : 20, big ? 11 : 8, pr.obj.position.x, 3);   // (user s35: loot arrows only up close — the map shows the rest)
      }
    }
    this.geo.setDrawRange(0, n);
    for (const k of ['position', 'aColor', 'aSize', 'aNum']) (this.geo.attributes[k] as THREE.BufferAttribute).needsUpdate = true;
    void v1;
  }
}
