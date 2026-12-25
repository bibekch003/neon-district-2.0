/**
 * Wanted level + police chase.
 * Stars go up when the player shoots, hits pedestrians or steals a car.
 * Police cars spawn around the player, chase, flash red/blue and ram.
 * Staying out of sight for 15 s clears the stars.
 */
import * as THREE from 'three';
import { makeCarMesh, VEHICLE_TYPES } from '../vehicles/vehicles';

export interface PoliceCar {
  mesh: THREE.Group;
  hp: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  lightA: THREE.Mesh;
  lightB: THREE.Mesh;
}

const LOSE_SIGHT_SECONDS = 15;
const SIGHT_RANGE = 140;

export class PoliceSystem {
  wanted = 0;
  readonly cars: PoliceCar[] = [];
  onRam: ((damage: number) => void) | null = null;
  private lostTimer = 0;

  constructor(private readonly scene: THREE.Scene) {}

  addWanted(n: number): void {
    this.wanted = Math.min(5, this.wanted + n);
    this.lostTimer = 0;
  }

  clearWanted(): void {
    this.wanted = 0;
    this.lostTimer = 0;
    for (const c of this.cars) this.scene.remove(c.mesh);
    this.cars.length = 0;
  }

  private spawn(px: number, pz: number): void {
    const type = VEHICLE_TYPES.police;
    const mesh = makeCarMesh(type);
    const ang = Math.random() * Math.PI * 2;
    const dist = 55 + Math.random() * 35;
    const x = px + Math.sin(ang) * dist;
    const z = pz + Math.cos(ang) * dist;

    const lightMatA = new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff2020, emissiveIntensity: 2 });
    const lightMatB = new THREE.MeshStandardMaterial({ color: 0x2050ff, emissive: 0x2050ff, emissiveIntensity: 2 });
    const lightA = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.22), lightMatA);
    const lightB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.22), lightMatB);
    lightA.position.set(-0.3, type.halfExtents[1] * 2 + 0.95, -0.25);
    lightB.position.set(0.3, type.halfExtents[1] * 2 + 0.95, -0.25);
    mesh.add(lightA, lightB);

    mesh.position.set(x, 0, z);
    mesh.userData.police = null;   // filled below
    this.scene.add(mesh);
    const pc: PoliceCar = { mesh, hp: 100, x, z, heading: ang + Math.PI, speed: 0, lightA, lightB };
    mesh.userData.police = pc;
    this.cars.push(pc);
  }

  update(dt: number, px: number, pz: number, time: number): void {
    if (this.wanted <= 0) return;

    /* keep up to `wanted` police cars on the road */
    const want = Math.min(3, this.wanted);
    while (this.cars.length < want) this.spawn(px, pz);

    /* destroyed police cars are removed */
    for (let i = this.cars.length - 1; i >= 0; i--) {
      if (this.cars[i].hp <= 0) {
        this.scene.remove(this.cars[i].mesh);
        this.cars.splice(i, 1);
      }
    }

    let closest = Infinity;
    for (const c of this.cars) {
      const dx = px - c.x, dz = pz - c.z;
      const dist = Math.hypot(dx, dz);
      closest = Math.min(closest, dist);

      /* steer toward the player */
      const targetHeading = Math.atan2(dx, dz);
      let diff = targetHeading - c.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.heading += Math.max(-1.6 * dt, Math.min(1.6 * dt, diff));

      c.speed += ((16 + this.wanted * 1.6) - c.speed) * Math.min(1, dt * 1.5);
      c.x += Math.sin(c.heading) * c.speed * dt;
      c.z += Math.cos(c.heading) * c.speed * dt;
      c.mesh.position.set(c.x, 0, c.z);
      c.mesh.rotation.y = c.heading;

      /* flashing lights */
      const flash = Math.sin(time * 14) > 0;
      (c.lightA.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 3 : 0.2;
      (c.lightB.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 0.2 : 3;

      /* ram */
      if (dist < 4.5) {
        this.onRam?.(18 * dt);
        c.speed *= 0.6;
      }
    }

    /* lose them: no police within sight range for 15 s */
    if (closest > SIGHT_RANGE) {
      this.lostTimer += dt;
      if (this.lostTimer >= LOSE_SIGHT_SECONDS) this.clearWanted();
    } else {
      this.lostTimer = 0;
    }
  }

  positions(): Array<{ x: number; z: number }> {
    return this.cars.map((c) => ({ x: c.x, z: c.z }));
  }
}
