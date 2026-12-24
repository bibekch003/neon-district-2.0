import * as THREE from 'three';
import type { City } from '../world/city';
import { CITY_HALF } from '../data/districts';

interface Ped {
  mesh: THREE.Group;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  phase: number;
  active: boolean;
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pooled pedestrians: walk the sidewalk lines, recycle, simulate only near the player. */
export class Pedestrians {
  peds: Ped[] = [];
  private city: City;
  private rnd = rng(99);
  private activeCount = 0;

  constructor(scene: THREE.Scene, city: City, count = 44) {
    this.city = city;
    const bodyGeo = new THREE.CapsuleGeometry(0.24, 0.9, 3, 6);
    const headGeo = new THREE.SphereGeometry(0.18, 8, 8);
    const palette = [0x18e0ff, 0xff2d6f, 0xffc46b, 0x9b6bff, 0x3ddc84, 0xffffff, 0x7ad7ff];

    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.7 }));
      body.position.y = 1.0;
      const head = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color: 0xe0b48a, roughness: 0.6 }));
      head.position.y = 1.72;
      g.add(body, head);
      const p = city.randomSidewalkPoint(this.rnd);
      g.position.set(p.x, 0, p.z);
      scene.add(g);
      this.peds.push({ mesh: g, x: p.x, z: p.z, dx: p.dx, dz: p.dz, speed: 1.1 + this.rnd() * 0.9, phase: this.rnd() * 6.28, active: false });
    }
  }

  get active(): number {
    return this.activeCount;
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    let active = 0;
    for (const ped of this.peds) {
      const dist = Math.hypot(ped.x - playerPos.x, ped.z - playerPos.z);
      const want = dist < 150;
      if (want !== ped.active) {
        ped.active = want;
        ped.mesh.visible = want;
      }
      if (!want) continue;
      active++;
      ped.x += ped.dx * ped.speed * dt;
      ped.z += ped.dz * ped.speed * dt;
      if (Math.abs(ped.x) > CITY_HALF || Math.abs(ped.z) > CITY_HALF) {
        const p = this.city.randomSidewalkPoint(this.rnd);
        ped.x = p.x;
        ped.z = p.z;
        ped.dx = p.dx;
        ped.dz = p.dz;
      }
      ped.phase += dt * ped.speed * 5;
      ped.mesh.position.set(ped.x, Math.abs(Math.sin(ped.phase)) * 0.06, ped.z);
      ped.mesh.rotation.y = Math.atan2(ped.dx, ped.dz);
    }
    this.activeCount = active;
  }
}
