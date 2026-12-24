import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { Input } from '../core/input';

const CAPSULE_RADIUS = 0.34;
const CAPSULE_HALF = 0.55;

export class Player {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  controller: RAPIER.KinematicCharacterController;
  mesh: THREE.Group;
  yaw = 0;
  pitch = 0;
  firstPerson = false;
  grounded = false;
  crouching = false;
  private vy = 0;
  private camera: THREE.PerspectiveCamera;
  private walkPhase = 0;

  constructor(scene: THREE.Scene, world: RAPIER.World, camera: THREE.PerspectiveCamera, spawn: { x: number; y: number; z: number }) {
    this.camera = camera;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_RADIUS), this.body);
    this.controller = world.createCharacterController(0.05);
    this.controller.enableAutostep(0.4, 0.2, true);
    this.controller.enableSnapToGround(0.4);
    this.controller.setApplyImpulsesToDynamicBodies(true);
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((35 * Math.PI) / 180);

    this.mesh = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2f3b52, roughness: 0.7 });
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 8), bodyMat);
    torso.position.y = 1.05;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 10), new THREE.MeshStandardMaterial({ color: 0xe0b48a, roughness: 0.6 }));
    head.position.y = 1.72;
    const jacket = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.32, 0.36), new THREE.MeshStandardMaterial({ color: 0x18e0ff, emissive: 0x0a5b66, emissiveIntensity: 0.6 }));
    jacket.position.y = 1.28;
    torso.castShadow = true;
    head.castShadow = true;
    this.mesh.add(torso, head, jacket);
    scene.add(this.mesh);
    this.syncMesh();
  }

  get position(): THREE.Vector3 {
    const t = this.body.translation();
    return new THREE.Vector3(t.x, t.y, t.z);
  }

  teleport(x: number, y: number, z: number, yaw?: number): void {
    this.body.setTranslation({ x, y, z }, true);
    this.vy = 0;
    if (yaw !== undefined) this.yaw = yaw;
    this.syncMesh();
  }

  private syncMesh(): void {
    const p = this.body.translation();
    this.mesh.position.set(p.x, p.y - CAPSULE_HALF - CAPSULE_RADIUS, p.z);
    this.mesh.rotation.y = this.yaw;
  }

  /** Called every frame while on foot. */
  update(dt: number, input: Input, sensitivity: number): void {
    const mouse = input.takeMouse();
    if (input.mouse.locked) {
      this.yaw -= mouse.dx * sensitivity;
      this.pitch = Math.max(-0.9, Math.min(0.9, this.pitch - mouse.dy * sensitivity));
    }

    // camera-relative movement
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const dir = new THREE.Vector3();
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) dir.add(fwd);
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) dir.sub(fwd);
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) dir.add(right);
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) dir.sub(right);
    if (dir.lengthSq() > 0) dir.normalize();

    this.crouching = input.isDown('KeyC') || input.isDown('ControlLeft');
    const sprinting = input.isDown('ShiftLeft') && !this.crouching && dir.lengthSq() > 0;
    const speed = this.crouching ? 2.4 : sprinting ? 8.2 : 4.3;

    if (input.wasPressed('Space') && this.grounded) this.vy = 5.4;
    if (input.wasPressed('KeyV')) this.firstPerson = !this.firstPerson;

    this.vy -= 9.81 * dt;
    if (this.grounded && this.vy < 0) this.vy = 0;

    const desired = { x: dir.x * speed * dt, y: this.vy * dt, z: dir.z * speed * dt };
    this.controller.computeColliderMovement(this.collider, desired);
    const moved = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();

    const t = this.body.translation();
    this.body.setNextKinematicTranslation({ x: t.x + moved.x, y: t.y + moved.y, z: t.z + moved.z });

    // walk bob for the mesh
    if (dir.lengthSq() > 0 && this.grounded) this.walkPhase += dt * (sprinting ? 14 : 9);
    this.syncMesh();
    this.mesh.position.y += Math.sin(this.walkPhase) * 0.03;

    this.updateCamera();
  }

  updateCamera(): void {
    const p = this.position;
    const eye = new THREE.Vector3(p.x, p.y + 1.15, p.z);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    if (this.firstPerson) {
      this.camera.position.set(eye.x, p.y + 0.72, eye.z);
      const look = new THREE.Vector3(eye.x + fwd.x * 10, p.y + 0.72 + Math.tan(this.pitch) * 10, eye.z + fwd.z * 10);
      this.camera.lookAt(look);
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    const dist = 6.2;
    const camPos = new THREE.Vector3(
      eye.x - fwd.x * dist * Math.cos(this.pitch),
      eye.y + 2.2 + Math.sin(this.pitch) * 4.5,
      eye.z - fwd.z * dist * Math.cos(this.pitch),
    );
    if (camPos.y < 0.6) camPos.y = 0.6;
    this.camera.position.lerp(camPos, 0.35);
    this.camera.lookAt(eye.x + fwd.x * 1.5, eye.y + 0.3, eye.z + fwd.z * 1.5);
  }
}
