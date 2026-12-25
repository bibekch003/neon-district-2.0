/**
 * Checkpoint missions: glowing cylinders around the city. Drive/walk into one
 * to start a timed run through a chain of checkpoints. Rewards cash.
 */
import * as THREE from 'three';

export interface CheckpointDef {
  id: string;
  name: string;
  kind: 'race' | 'delivery';
  start: { x: number; z: number };
  points: Array<{ x: number; z: number }>;
  time: number;
  reward: number;
}

export const CHECKPOINTS: CheckpointDef[] = [
  { id: 'cp_race1', name: 'Street Race — Harbour Loop', kind: 'race',
    start: { x: 29, z: 29 }, points: [{ x: 145, z: 29 }, { x: 145, z: 145 }, { x: 29, z: 145 }], time: 70, reward: 500 },
  { id: 'cp_deliv1', name: 'Getaway Delivery', kind: 'delivery',
    start: { x: -87, z: 87 }, points: [{ x: -145, z: -87 }, { x: -29, z: -145 }], time: 65, reward: 400 },
  { id: 'cp_race2', name: 'Street Race — Old Town Sprint', kind: 'race',
    start: { x: -29, z: -29 }, points: [{ x: 87, z: -87 }, { x: 145, z: -29 }], time: 55, reward: 450 },
  { id: 'cp_deliv2', name: 'Night Delivery', kind: 'delivery',
    start: { x: 87, z: -87 }, points: [{ x: 87, z: 87 }], time: 50, reward: 350 },
];

export class CheckpointSystem {
  readonly markers: THREE.Mesh[] = [];
  active: { def: CheckpointDef; step: number; timeLeft: number } | null = null;
  onStart: ((d: CheckpointDef) => void) | null = null;
  onComplete: ((d: CheckpointDef) => void) | null = null;
  onFail: ((d: CheckpointDef) => void) | null = null;

  private target: THREE.Mesh | null = null;

  constructor(private readonly scene: THREE.Scene) {
    const geo = new THREE.CylinderGeometry(3, 3, 9, 20, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffd24d, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false,
    });
    const ringGeo = new THREE.TorusGeometry(3.2, 0.16, 8, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd24d });

    for (const def of CHECKPOINTS) {
      const g = new THREE.Group();
      const cyl = new THREE.Mesh(geo, mat);
      cyl.position.y = 4.5;
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.3;
      g.add(cyl, ring);
      g.position.set(def.start.x, 0, def.start.z);
      this.scene.add(g);
      this.markers.push(g as unknown as THREE.Mesh);
    }
  }

  /** Called every frame. `px/pz` = player position. */
  update(dt: number, px: number, pz: number): void {
    if (!this.active) {
      /* entering a start marker begins that mission */
      for (let i = 0; i < CHECKPOINTS.length; i++) {
        const def = CHECKPOINTS[i];
        const m = this.markers[i];
        if (!m.visible) continue;
        if (Math.hypot(px - def.start.x, pz - def.start.z) < 4) {
          this.begin(def);
          m.visible = false;
          return;
        }
      }
      return;
    }

    const a = this.active;
    a.timeLeft -= dt;
    if (a.timeLeft <= 0) {
      const def = a.def;
      this.active = null;
      this.hideTarget();
      const idx = CHECKPOINTS.indexOf(def);
      if (idx >= 0) this.markers[idx].visible = true;
      this.onFail?.(def);
      return;
    }

    const p = a.def.points[a.step];
    if (Math.hypot(px - p.x, pz - p.z) < 4.5) {
      a.step++;
      if (a.step >= a.def.points.length) {
        const def = a.def;
        this.active = null;
        this.hideTarget();
        this.onComplete?.(def);
      } else {
        this.showTarget(a.def.points[a.step].x, a.def.points[a.step].z);
      }
    }
  }

  private begin(def: CheckpointDef): void {
    this.active = { def, step: 0, timeLeft: def.time };
    this.showTarget(def.points[0].x, def.points[0].z);
    this.onStart?.(def);
  }

  private showTarget(x: number, z: number): void {
    if (!this.target) {
      const geo = new THREE.CylinderGeometry(3, 3, 9, 20, 1, true);
      const mat = new THREE.MeshBasicMaterial({ color: 0x5ff0a8, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false });
      this.target = new THREE.Mesh(geo, mat);
      this.target.position.y = 4.5;
      this.scene.add(this.target);
    }
    this.target.visible = true;
    this.target.position.set(x, 4.5, z);
  }

  private hideTarget(): void {
    if (this.target) this.target.visible = false;
  }

  /** Where the current objective is (for the minimap). */
  targetPos(): { x: number; z: number } | null {
    if (!this.active) return null;
    const p = this.active.def.points[this.active.step];
    return p ? { x: p.x, z: p.z } : null;
  }

  /** Nearest start marker that is still available. */
  nearestStart(px: number, pz: number): { x: number; z: number } | null {
    let best: { x: number; z: number } | null = null;
    let bd = Infinity;
    for (let i = 0; i < CHECKPOINTS.length; i++) {
      if (!this.markers[i].visible) continue;
      const d = Math.hypot(px - CHECKPOINTS[i].start.x, pz - CHECKPOINTS[i].start.z);
      if (d < bd) { bd = d; best = CHECKPOINTS[i].start; }
    }
    return best;
  }
}
