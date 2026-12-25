/**
 * Weapons: pistol + rifle. Hitscan with a visible tracer and a muzzle flash.
 * Hit detection itself lives in main.ts (raycast against peds / cars / police).
 */
import * as THREE from 'three';

export type WeaponId = 'pistol' | 'rifle';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  rate: number;      // seconds between shots
  range: number;
  auto: boolean;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pistol: { id: 'pistol', name: 'Pistol', damage: 26, rate: 0.3, range: 70, auto: false },
  rifle: { id: 'rifle', name: 'Rifle', damage: 16, rate: 0.09, range: 110, auto: true },
};

export class WeaponSystem {
  current: WeaponId = 'pistol';
  private cooldown = 0;
  private tracers: Array<{ line: THREE.Line; life: number }> = [];
  private flash: THREE.Mesh;

  constructor(private readonly scene: THREE.Scene) {
    this.flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.95 }),
    );
    this.flash.visible = false;
    scene.add(this.flash);
  }

  get def(): WeaponDef { return WEAPONS[this.current]; }

  select(id: WeaponId): void { this.current = id; }

  update(dt: number): void {
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      (t.line.material as THREE.LineBasicMaterial).opacity = Math.max(0, t.life / 0.12);
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
    if (this.flash.visible && this.cooldown < this.def.rate - 0.05) this.flash.visible = false;
  }

  canFire(): boolean { return this.cooldown <= 0; }

  /** Draw a tracer from the muzzle to the hit point (or max range). */
  fire(from: THREE.Vector3, to: THREE.Vector3): void {
    this.cooldown = this.def.rate;
    const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
    const mat = new THREE.LineBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.9 });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    this.scene.add(line);
    this.tracers.push({ line, life: 0.12 });

    this.flash.position.copy(from);
    this.flash.visible = true;
  }
}
