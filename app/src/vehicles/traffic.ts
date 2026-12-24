import * as THREE from 'three';
import type { City } from '../world/city';
import { CITY_HALF } from '../data/districts';

interface TrafficCar {
  mesh: THREE.Group;
  x: number;
  z: number;
  dx: number;
  dz: number;
  speed: number;
  targetSpeed: number;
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

/** Pooled, distance-simulated traffic: cars follow lanes, keep spacing, recycle at the edges. */
export class Traffic {
  cars: TrafficCar[] = [];
  private city: City;
  private rnd = rng(7);
  private activeCount = 0;

  constructor(scene: THREE.Scene, city: City, count = 26) {
    this.city = city;
    const bodyGeo = new THREE.BoxGeometry(1.9, 0.9, 4.2);
    const cabinGeo = new THREE.BoxGeometry(1.7, 0.6, 2.0);
    const colors = [0x2a7fff, 0xffc46b, 0x9b6bff, 0x3ddc84, 0xffffff, 0xff2d6f, 0x18e0ff];

    for (let i = 0; i < count; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.4, metalness: 0.5 });
      const body = new THREE.Mesh(bodyGeo, mat);
      const cabin = new THREE.Mesh(cabinGeo, new THREE.MeshStandardMaterial({ color: 0x0c0f17, roughness: 0.4 }));
      cabin.position.set(0, 0.65, -0.2);
      const light = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.1), new THREE.MeshBasicMaterial({ color: 0xfff1c4, toneMapped: false }));
      light.position.set(0, -0.05, 2.12);
      g.add(body, cabin, light);
      const p = city.randomRoadPoint(this.rnd);
      g.position.set(p.x, 0.6, p.z);
      g.rotation.y = Math.atan2(p.dx, p.dz);
      scene.add(g);
      this.cars.push({ mesh: g, x: p.x, z: p.z, dx: p.dx, dz: p.dz, speed: 8, targetSpeed: 8 + this.rnd() * 5, active: false });
    }
  }

  get active(): number {
    return this.activeCount;
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    let active = 0;
    for (const car of this.cars) {
      const dist = Math.hypot(car.x - playerPos.x, car.z - playerPos.z);
      const want = dist < 190;
      if (want !== car.active) {
        car.active = want;
        car.mesh.visible = want;
      }
      if (!want) continue;
      active++;

      // keep spacing from the car ahead
      let blocked = false;
      for (const other of this.cars) {
        if (other === car || !other.active) continue;
        const rx = other.x - car.x;
        const rz = other.z - car.z;
        const along = rx * car.dx + rz * car.dz;
        const side = Math.abs(rx * car.dz - rz * car.dx);
        if (along > 0 && along < 9 && side < 2.2) {
          blocked = true;
          break;
        }
      }
      car.speed += ((blocked ? 0 : car.targetSpeed) - car.speed) * Math.min(1, dt * 2.5);
      car.x += car.dx * car.speed * dt;
      car.z += car.dz * car.speed * dt;

      if (Math.abs(car.x) > CITY_HALF + 30 || Math.abs(car.z) > CITY_HALF + 30) {
        const p = this.city.randomRoadPoint(this.rnd);
        car.x = p.x;
        car.z = p.z;
        car.dx = p.dx;
        car.dz = p.dz;
        car.targetSpeed = 8 + this.rnd() * 5;
      }
      car.mesh.position.set(car.x, 0.6, car.z);
      car.mesh.rotation.y = Math.atan2(car.dx, car.dz);
    }
    this.activeCount = active;
  }
}
