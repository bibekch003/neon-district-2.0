import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { VehicleDef } from '../data/vehicles';

export interface DriveInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  brake: boolean;
}

/**
 * One physics-driven car.
 *
 * The model is an arcade raycast-free car on a Rapier rigid body: engine force
 * along the heading, lateral grip that cancels sideways slide, a speed-scaled
 * yaw rate for steering, rolling drag and brakes. Rotation is locked to the
 * vertical axis so the car never flips, and the same model drives every
 * vehicle — a new car is just a new entry in data/vehicles.ts.
 */
export class Vehicle {
  def: VehicleDef;
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  mesh: THREE.Group;
  wheels: THREE.Mesh[] = [];
  fuel = 100;
  condition = 100;
  speed = 0;
  private lastSpeed = 0;
  private wheelSpin = 0;

  constructor(scene: THREE.Scene, world: RAPIER.World, def: VehicleDef, x: number, z: number, yaw: number, colorOverride?: number) {
    this.def = def;
    const rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, def.height / 2 + def.wheelRadius + 0.05, z)
        .setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w })
        .setLinearDamping(0.05)
        .setAngularDamping(2.5)
        .setCanSleep(false),
    );
    this.body.setEnabledRotations(false, true, false, true);
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(def.width / 2, def.height / 2, def.length / 2).setMass(def.mass).setFriction(0.05),
      this.body,
    );

    this.mesh = this.buildMesh(def, colorOverride);
    scene.add(this.mesh);
    this.syncMesh();
  }

  private buildMesh(def: VehicleDef, colorOverride?: number): THREE.Group {
    const g = new THREE.Group();
    const paint = new THREE.MeshStandardMaterial({ color: colorOverride ?? def.color, roughness: 0.35, metalness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0d1018, roughness: 0.6, metalness: 0.3 });
    const glow = new THREE.MeshBasicMaterial({ color: def.accent, toneMapped: false });
    const head = new THREE.MeshBasicMaterial({ color: 0xfff3d0, toneMapped: false });

    const body = new THREE.Mesh(new THREE.BoxGeometry(def.width, def.height * 0.55, def.length), paint);
    body.castShadow = true;
    g.add(body);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.86, def.height * 0.5, def.length * 0.46), dark);
    cabin.position.set(0, def.height * 0.5, -def.length * 0.05);
    cabin.castShadow = true;
    g.add(cabin);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(def.width * 0.92, 0.08, 0.08), glow);
    strip.position.set(0, -def.height * 0.1, def.length / 2 + 0.01);
    g.add(strip);

    for (const sx of [-1, 1]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), head);
      lamp.position.set(sx * def.width * 0.32, -def.height * 0.05, def.length / 2 + 0.02);
      g.add(lamp);
    }

    const wheelGeo = new THREE.CylinderGeometry(def.wheelRadius, def.wheelRadius, 0.24, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161d, roughness: 0.9 });
    const wheelPositions: [number, number][] = [
      [def.width / 2 - 0.1, def.length / 2 - 0.75],
      [-(def.width / 2 - 0.1), def.length / 2 - 0.75],
      [def.width / 2 - 0.1, -(def.length / 2 - 0.75)],
      [-(def.width / 2 - 0.1), -(def.length / 2 - 0.75)],
    ];
    for (const [wx, wz] of wheelPositions) {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.position.set(wx, -def.height / 2 - 0.02, wz);
      g.add(wheel);
      this.wheels.push(wheel);
    }
    return g;
  }

  /** Apply driver input for this physics step. */
  drive(dt: number, input: DriveInput): void {
    const def = this.def;
    const fwd = this.forward();
    const right = new THREE.Vector3(fwd.z, 0, -fwd.x); // up × forward
    const vel = this.body.linvel();
    const forwardSpeed = vel.x * fwd.x + vel.z * fwd.z;
    const lateralSpeed = vel.x * right.x + vel.z * right.z;
    const mass = def.mass;

    // Engine
    let force = 0;
    if (this.fuel > 0 && input.throttle !== 0) {
      const limit = def.maxSpeed;
      if ((input.throttle > 0 && forwardSpeed < limit) || (input.throttle < 0 && forwardSpeed > -limit * 0.5)) {
        force = input.throttle * def.engineForce;
      }
      this.fuel = Math.max(0, this.fuel - dt * 0.35 * Math.abs(input.throttle));
    }
    if (force !== 0) {
      this.body.addForce({ x: fwd.x * force, y: 0, z: fwd.z * force }, true);
    }

    // Brakes: strong opposite force on the velocity vector
    if (input.brake) {
      const brakeF = def.brakeForce;
      const vmag = Math.hypot(vel.x, vel.z) || 1;
      this.body.addForce({ x: (-vel.x / vmag) * brakeF, y: 0, z: (-vel.z / vmag) * brakeF }, true);
    }

    // Lateral grip cancels sideways slide — the higher the grip, the tighter the car
    const gripForce = Math.max(-def.grip * mass * 6, Math.min(def.grip * mass * 6, -lateralSpeed * mass * 5 * def.grip));
    this.body.addForce({ x: right.x * gripForce, y: 0, z: right.z * gripForce }, true);

    // Rolling drag
    this.body.addForce({ x: -vel.x * mass * 0.25, y: 0, z: -vel.z * mass * 0.25 }, true);

    // Steering: yaw rate scaled by speed
    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 6);
    const yawRate = -input.steer * 1.9 * speedFactor * Math.sign(forwardSpeed || 1);
    const av = this.body.angvel();
    this.body.setAngvel({ x: av.x * 0.5, y: yawRate, z: av.z * 0.5 }, true);

    // Wheel visuals
    for (let i = 0; i < 2; i++) this.wheels[i].rotation.y = -input.steer * 0.45;
  }

  /** Update the visual mesh and derived stats; call once per frame. */
  update(dt: number): void {
    this.syncMesh();
    const v = this.body.linvel();
    this.speed = Math.hypot(v.x, v.z);
    const drop = this.lastSpeed - this.speed;
    if (drop > 6) this.condition = Math.max(0, this.condition - drop * 0.8);
    this.lastSpeed = this.speed;
    this.wheelSpin += this.speed * dt * 4;
    for (const w of this.wheels) w.rotation.x = this.wheelSpin;
  }

  private syncMesh(): void {
    const t = this.body.translation();
    const r = this.body.rotation();
    this.mesh.position.set(t.x, t.y, t.z);
    this.mesh.quaternion.set(r.x, r.y, r.z, r.w);
  }

  position(): THREE.Vector3 {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  forward(): THREE.Vector3 {
    const r = this.body.rotation();
    return new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w));
  }

  /** Driver climbs out: return a safe standing position beside the car. */
  exitPoint(): THREE.Vector3 {
    const p = this.position();
    const f = this.forward();
    return new THREE.Vector3(p.x + f.z * (this.def.width / 2 + 1), p.y + 0.9, p.z - f.x * (this.def.width / 2 + 1));
  }

  repair(): void {
    this.condition = 100;
    this.fuel = 100;
  }

  dispose(scene: THREE.Scene, world: RAPIER.World): void {
    scene.remove(this.mesh);
    world.removeRigidBody(this.body);
  }
}
