import * as THREE from 'three';
import { G } from '../game/ctx';

/**
 * A wooden countdown sign floating over a place Bob visits at set times (user s35 / s50): the outhouse, the hammock.
 * `set(at, kind)`: at = G.time it reaches 0 (0 = hidden), kind 0 = "he's coming in …", 1 = "he's in there for …",
 * 2 = "due, any moment now" (⏳, no number).
 * Drawn on a small canvas only when the text changes.
 */
export class TimerSign {
  spr: THREE.Sprite;
  at = 0; kind = 0;
  private txt = '';
  constructor(parent: THREE.Object3D, pos: THREE.Vector3, private icons: [string, string]) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 112;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    this.spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    this.spr.scale.set(1.5, 0.66, 1); this.spr.renderOrder = 6; this.spr.position.copy(pos); this.spr.visible = false;
    parent.add(this.spr);
  }
  set(at: number, kind: number) { this.at = at; this.kind = kind; }
  render(hide = false) {
    const wait = this.kind === 2, left = Math.ceil(this.at - G.time), show = !hide && this.at > 0 && (wait || (left > 0 && left < 600));
    this.spr.visible = show;
    if (!show) return;
    const txt = wait ? `${this.icons[0]} ⏳` : `${this.kind ? this.icons[1] : this.icons[0]} ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (txt === this.txt) return;
    this.txt = txt;
    const tex = (this.spr.material as THREE.SpriteMaterial).map as THREE.CanvasTexture, c = tex.image as HTMLCanvasElement, g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = this.kind === 1 ? '#7a3d12' : '#5a3518'; g.strokeStyle = '#2a160a'; g.lineWidth = 8;
    g.beginPath(); g.roundRect(6, 6, c.width - 12, c.height - 12, 28); g.fill(); g.stroke();
    g.fillStyle = '#ffd166'; g.font = 'bold 60px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, c.width / 2, c.height / 2 + 3);
    tex.needsUpdate = true;
  }
}
