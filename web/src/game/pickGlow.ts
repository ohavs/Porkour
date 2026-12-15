import * as THREE from 'three';

/**
 * The thing under the crosshair glows a little and pulses (user s50: "on the dresser among many things I can't tell
 * which one RMB takes"). An additive copy of its meshes (shared geometry, one material) rides as a child of the thing;
 * rebuilt only when the target changes.
 */
const MAT = new THREE.MeshBasicMaterial({
  color: 0xfff0a8, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false,
});
const inv = new THREE.Matrix4();

export class PickGlow {
  private on: THREE.Object3D | null = null;
  private group: THREE.Group | null = null;
  set(obj: THREE.Object3D | null) {
    if (obj === this.on) return;
    this.clear();
    if (!obj) return;
    this.on = obj;
    const g = new THREE.Group(); g.name = 'pickGlow';
    obj.updateWorldMatrix(true, true);
    inv.copy(obj.matrixWorld).invert();
    let n = 0;
    obj.traverse((m) => {
      const mesh = m as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || !mesh.visible || n > 24) return;
      if (m.name === 'pickGlow' || m.parent?.name === 'pickGlow') return;
      const c = new THREE.Mesh(mesh.geometry, MAT);
      c.matrixAutoUpdate = false; c.matrix.multiplyMatrices(inv, mesh.matrixWorld);
      c.renderOrder = 7; c.frustumCulled = false; c.raycast = () => {};
      g.add(c); n++;
    });
    if (!n) { this.on = null; return; }
    obj.add(g); this.group = g;
  }
  clear() { this.group?.removeFromParent(); this.group = null; this.on = null; }
  /** Every frame: the soft pulse. */
  update(t: number) { if (this.group) MAT.opacity = 0.12 + 0.1 * (0.5 + 0.5 * Math.sin(t * 7)); }
}
