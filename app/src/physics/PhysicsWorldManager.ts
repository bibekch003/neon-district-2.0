/**
 * Fixed-timestep physics manager with distance tiers, sleeping and
 * unload/respawn — ported from the NEON DISTRICT 1.x prototype.
 */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderDesc, EventQueue, RigidBody, RigidBodyDesc, World } from '@dimforge/rapier3d-compat';
import { PHYS } from '../config';

export type DistanceTier = 'near' | 'mid' | 'far';

export type DynamicShape =
  | { kind: 'box'; halfExtents: [number, number, number] }
  | { kind: 'ball'; radius: number }
  | { kind: 'capsule'; halfHeight: number; radius: number }
  | { kind: 'cylinder'; halfHeight: number; radius: number };

export interface DynamicSpawn {
  shape: DynamicShape;
  mass?: number;
  friction?: number;
  restitution?: number;
  linearDamping?: number;
  angularDamping?: number;
  ccd?: boolean;
  canSleep?: boolean;
  farBehavior?: 'unload' | 'kinematic';
  /** Collider centre offset (cars sit on their wheels). */
  offsetY?: number;
  /** Lock X/Z rotation so a car cannot flip. */
  lockUpright?: boolean;
  /** Rapier collision groups — (membership << 16) | filter. */
  collisionGroups?: number;
}

export interface DynamicEntry {
  id: string;
  mesh: THREE.Object3D;
  spawn: DynamicSpawn;
  body: RigidBody | null;
  prevPos: THREE.Vector3;
  prevQuat: THREE.Quaternion;
  curPos: THREE.Vector3;
  curQuat: THREE.Quaternion;
  savedPos: THREE.Vector3;
  savedQuat: THREE.Quaternion;
  savedLinvel: THREE.Vector3;
  savedAngvel: THREE.Vector3;
  tier: DistanceTier;
  unloaded: boolean;
  idleTime: number;
  wantsCcd: boolean;
  forcedKinematic: boolean;
}

export class PhysicsWorldManager {
  readonly world: World;
  readonly stats = { bodies: 0, unloaded: 0, sleeping: 0, near: 0, mid: 0, far: 0, stepsLastFrame: 0 };

  private readonly R: typeof RAPIER;
  private readonly entries = new Map<string, DynamicEntry>();
  private accumulator = 0;
  private alpha = 0;
  private eventQueue: EventQueue | null = null;

  constructor(R: typeof RAPIER, gravity = { x: 0, y: -9.81, z: 0 }) {
    this.R = R;
    this.world = new R.World(gravity);
    this.world.timestep = PHYS.fixedDelta;
    this.eventQueue = new R.EventQueue(true);
  }

  addDynamic(
    id: string,
    mesh: THREE.Object3D,
    spawn: DynamicSpawn,
    position: THREE.Vector3,
    quaternion: THREE.Quaternion = new THREE.Quaternion(),
  ): DynamicEntry {
    if (this.entries.has(id)) this.removeDynamic(id);
    const body = this.createBody(spawn, position, quaternion);
    const entry: DynamicEntry = {
      id, mesh, spawn, body,
      prevPos: position.clone(), prevQuat: quaternion.clone(),
      curPos: position.clone(), curQuat: quaternion.clone(),
      savedPos: position.clone(), savedQuat: quaternion.clone(),
      savedLinvel: new THREE.Vector3(), savedAngvel: new THREE.Vector3(),
      tier: 'near', unloaded: false, idleTime: 0,
      wantsCcd: spawn.ccd !== false, forcedKinematic: false,
    };
    mesh.position.copy(position);
    mesh.quaternion.copy(quaternion);
    this.entries.set(id, entry);
    return entry;
  }

  removeDynamic(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    if (e.body) { this.world.removeRigidBody(e.body); e.body = null; }
    this.entries.delete(id);
  }

  get(id: string): DynamicEntry | undefined { return this.entries.get(id); }
  get size(): number { return this.entries.size; }
  forEach(cb: (e: DynamicEntry) => void): void { this.entries.forEach(cb); }

  createBody(spawn: DynamicSpawn, pos: THREE.Vector3, quat: THREE.Quaternion): RigidBody {
    let desc: RigidBodyDesc = this.R.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
      .setLinearDamping(spawn.linearDamping ?? 0.05)
      .setAngularDamping(spawn.angularDamping ?? 0.1)
      .setCcdEnabled(!!spawn.ccd)
      .setCanSleep(spawn.canSleep !== false);
    if (spawn.lockUpright) desc = desc.enabledRotations(false, true, false);
    const body = this.world.createRigidBody(desc);
    const cd = this.makeColliderDesc(spawn);
    if (cd) this.world.createCollider(cd, body);
    return body;
  }

  private makeColliderDesc(spawn: DynamicSpawn): ColliderDesc {
    const R = this.R;
    const s = spawn.shape;
    let cd: ColliderDesc;
    switch (s.kind) {
      case 'box': cd = R.ColliderDesc.cuboid(s.halfExtents[0], s.halfExtents[1], s.halfExtents[2]); break;
      case 'ball': cd = R.ColliderDesc.ball(s.radius); break;
      case 'capsule': cd = R.ColliderDesc.capsule(s.halfHeight, s.radius); break;
      case 'cylinder': cd = R.ColliderDesc.cylinder(s.halfHeight, s.radius); break;
    }
    if (spawn.mass !== undefined) cd.setMass(spawn.mass);
    cd.setFriction(spawn.friction ?? 0.8);
    cd.setRestitution(spawn.restitution ?? 0.1);
    if (spawn.offsetY) cd.setTranslation(0, spawn.offsetY, 0);
    if (spawn.collisionGroups !== undefined) cd.setCollisionGroups(spawn.collisionGroups);
    return cd;
  }

  /** Fixed-timestep accumulator. Returns the interpolation alpha for this frame. */
  step(frameDelta: number, playerPos: THREE.Vector3): number {
    const dt = Math.min(Math.max(frameDelta, 0), PHYS.maxFrameDelta);
    this.accumulator += dt;
    this.updateTiers(playerPos);

    let steps = 0;
    while (this.accumulator >= PHYS.fixedDelta && steps < PHYS.maxSubSteps) {
      this.entries.forEach((e) => {
        if (!e.body) return;
        e.prevPos.copy(e.curPos);
        e.prevQuat.copy(e.curQuat);
      });
      this.world.timestep = PHYS.fixedDelta;
      this.world.step(this.eventQueue ?? undefined);
      this.entries.forEach((e) => {
        const b = e.body;
        if (!b) return;
        const t = b.translation(), r = b.rotation();
        e.curPos.set(t.x, t.y, t.z);
        e.curQuat.set(r.x, r.y, r.z, r.w);
      });
      this.accumulator -= PHYS.fixedDelta;
      steps++;
    }
    if (steps === PHYS.maxSubSteps) this.accumulator = 0;
    this.stats.stepsLastFrame = steps;
    this.alpha = this.accumulator / PHYS.fixedDelta;
    return this.alpha;
  }

  get interpolationAlpha(): number { return this.alpha; }

  syncMeshes(): void {
    const a = this.alpha;
    const snapSq = PHYS.teleportSnapDistance * PHYS.teleportSnapDistance;
    this.entries.forEach((e) => {
      if (!e.body) return;
      if (e.prevPos.distanceToSquared(e.curPos) > snapSq) {
        e.mesh.position.copy(e.curPos);
        e.mesh.quaternion.copy(e.curQuat);
        return;
      }
      e.mesh.position.lerpVectors(e.prevPos, e.curPos, a);
      e.mesh.quaternion.slerpQuaternions(e.prevQuat, e.curQuat, a);
    });
  }

  private updateTiers(playerPos: THREE.Vector3): void {
    const nearSq = PHYS.nearRadius * PHYS.nearRadius;
    const midSq = PHYS.midRadius * PHYS.midRadius;
    let near = 0, mid = 0, far = 0, sleeping = 0, unloaded = 0;

    this.entries.forEach((e) => {
      const dx = e.curPos.x - playerPos.x;
      const dy = e.curPos.y - playerPos.y;
      const dz = e.curPos.z - playerPos.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      const tier: DistanceTier = d2 < nearSq ? 'near' : d2 < midSq ? 'mid' : 'far';
      if (tier !== e.tier) this.applyTier(e, tier);
      if (e.tier === 'near') near++; else if (e.tier === 'mid') mid++; else far++;
      if (e.unloaded) unloaded++;
      else if (e.body && e.body.isSleeping()) sleeping++;
    });

    this.stats.near = near; this.stats.mid = mid; this.stats.far = far;
    this.stats.sleeping = sleeping; this.stats.unloaded = unloaded;
    this.stats.bodies = this.entries.size;
  }

  private applyTier(e: DynamicEntry, tier: DistanceTier): void {
    e.tier = tier;
    if (tier === 'far') {
      if (e.spawn.farBehavior === 'kinematic') {
        if (e.body && !e.forcedKinematic) {
          e.body.enableCcd(false);
          e.body.setBodyType(this.R.RigidBodyType.KinematicPositionBased, true);
          e.forcedKinematic = true;
        }
      } else this.unloadBody(e);
      return;
    }
    if (e.unloaded) this.respawnBody(e);
    if (e.body && e.forcedKinematic) {
      e.body.setBodyType(this.R.RigidBodyType.Dynamic, true);
      e.forcedKinematic = false;
    }
    if (tier === 'near') {
      if (e.body) { e.body.enableCcd(e.wantsCcd); if (e.body.isSleeping()) e.body.wakeUp(); }
      e.idleTime = 0;
      return;
    }
    if (e.body) e.body.enableCcd(false);
    this.updateSleeping(e);
  }

  private updateSleeping(e: DynamicEntry): void {
    const b = e.body;
    if (!b || e.spawn.canSleep === false || b.isSleeping()) return;
    const lv = b.linvel(), av = b.angvel();
    const linSq = lv.x * lv.x + lv.y * lv.y + lv.z * lv.z;
    const angSq = av.x * av.x + av.y * av.y + av.z * av.z;
    if (linSq < PHYS.sleepLinearThreshold ** 2 && angSq < PHYS.sleepAngularThreshold ** 2) {
      e.idleTime += PHYS.fixedDelta;
      if (e.idleTime >= PHYS.sleepDwellTime) { b.sleep(); e.idleTime = 0; }
    } else e.idleTime = 0;
  }

  private unloadBody(e: DynamicEntry): void {
    const b = e.body;
    if (!b || e.unloaded) return;
    const t = b.translation(), r = b.rotation(), lv = b.linvel(), av = b.angvel();
    e.savedPos.set(t.x, t.y, t.z);
    e.savedQuat.set(r.x, r.y, r.z, r.w);
    e.savedLinvel.set(lv.x, lv.y, lv.z);
    e.savedAngvel.set(av.x, av.y, av.z);
    this.world.removeRigidBody(b);
    e.body = null;
    e.unloaded = true;
    e.curPos.copy(e.savedPos); e.curQuat.copy(e.savedQuat);
    e.prevPos.copy(e.savedPos); e.prevQuat.copy(e.savedQuat);
    e.mesh.position.copy(e.savedPos);
    e.mesh.quaternion.copy(e.savedQuat);
  }

  private respawnBody(e: DynamicEntry): void {
    if (!e.unloaded) return;
    const body = this.createBody(e.spawn, e.savedPos, e.savedQuat);
    body.setLinvel({ x: e.savedLinvel.x, y: e.savedLinvel.y, z: e.savedLinvel.z }, true);
    body.setAngvel({ x: e.savedAngvel.x, y: e.savedAngvel.y, z: e.savedAngvel.z }, true);
    e.body = body;
    e.unloaded = false;
    e.idleTime = 0;
    e.prevPos.copy(e.savedPos); e.prevQuat.copy(e.savedQuat);
    e.curPos.copy(e.savedPos); e.curQuat.copy(e.savedQuat);
  }

  dispose(): void {
    this.entries.forEach((e) => { if (e.body) this.world.removeRigidBody(e.body); });
    this.entries.clear();
    this.eventQueue?.free();
    this.eventQueue = null;
    this.world.free();
  }
}
