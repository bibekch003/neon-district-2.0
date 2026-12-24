/**
 * Data-driven vehicles. Adding a new car type = adding an entry to VEHICLE_TYPES
 * and (optionally) a model — the driving code does not change.
 */
import * as THREE from 'three';

export interface VehicleType {
  id: string;
  label: string;
  mass: number;
  topSpeed: number;      // m/s
  accel: number;         // m/s² at zero speed
  brake: number;
  reverseSpeed: number;
  steerRate: number;
  color: number;
  halfExtents: [number, number, number];   // collider box
  cabin: [number, number, number];         // cabin box size
}

export const VEHICLE_TYPES: Record<string, VehicleType> = {
  sedan: {
    id: 'sedan', label: 'Sedan', mass: 900, topSpeed: 32, accel: 16, brake: 28, reverseSpeed: 10,
    steerRate: 1.55, color: 0xb23a3a, halfExtents: [0.95, 0.55, 2.1], cabin: [1.7, 0.62, 2.0],
  },
  sports: {
    id: 'sports', label: 'Sports', mass: 700, topSpeed: 44, accel: 24, brake: 34, reverseSpeed: 10,
    steerRate: 1.9, color: 0x2f6fb0, halfExtents: [0.95, 0.45, 2.1], cabin: [1.5, 0.5, 1.7],
  },
  suv: {
    id: 'suv', label: 'SUV', mass: 1400, topSpeed: 26, accel: 12, brake: 24, reverseSpeed: 8,
    steerRate: 1.25, color: 0x2f7a4a, halfExtents: [1.0, 0.7, 2.2], cabin: [1.8, 0.8, 2.1],
  },
};

export const VEHICLE_IDS = Object.keys(VEHICLE_TYPES);

const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10);
const headGeo = new THREE.BoxGeometry(0.42, 0.18, 0.1);
const tailGeo = new THREE.BoxGeometry(0.42, 0.14, 0.1);
const headMat = new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe9b0, emissiveIntensity: 0.5 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0x7a1a1a, emissive: 0xff2a2a, emissiveIntensity: 0.35 });
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9, flatShading: true });

export function makeCarMesh(type: VehicleType, colorOverride?: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorOverride ?? type.color, flatShading: true, roughness: 0.45, metalness: 0.35,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(type.halfExtents[0] * 2, type.halfExtents[1] * 2, type.halfExtents[2] * 2), bodyMat);
  body.position.y = type.halfExtents[1] + 0.17;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0], type.cabin[1], type.cabin[2]), bodyMat);
  cabin.position.set(0, type.halfExtents[1] * 2 + 0.45, -0.25);
  cabin.castShadow = true;
  g.add(cabin);

  // windscreen + rear glass (dark glass, slight sheen)
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.15, metalness: 0.6 });
  const glass = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0] * 0.86, type.cabin[1] * 0.62, 0.06), glassMat);
  glass.position.set(0, type.halfExtents[1] * 2 + 0.5, 0.78);
  g.add(glass);
  const rear = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0] * 0.86, type.cabin[1] * 0.5, 0.06), glassMat);
  rear.position.set(0, type.halfExtents[1] * 2 + 0.5, -1.28);
  g.add(rear);

  [[-0.95, 1.35], [0.95, 1.35], [-0.95, -1.4], [0.95, -1.4]].forEach((p) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(p[0], 0.42, p[1]);
    w.castShadow = true;
    g.add(w);
  });

  [-0.62, 0.62].forEach((x) => {
    const hl = new THREE.Mesh(headGeo, headMat);
    hl.position.set(x, 0.78, 2.08);
    g.add(hl);
    const tl = new THREE.Mesh(tailGeo, tailMat);
    tl.position.set(x, 0.82, -2.08);
    g.add(tl);
  });

  return g;
}

export interface Car {
  id: string;
  type: VehicleType;
  mesh: THREE.Group;
  x: number;
  z: number;
  heading: number;
  speed: number;
  npc: boolean;
  special?: boolean;
  body?: any;        // Rapier RigidBody (managed)
  entry?: any;       // PhysicsWorldManager entry
  // traffic
  axis?: 'x' | 'z';
  dir?: number;
  road?: number;
  cruise?: number;
}

export const quatFromYaw = (h: number): THREE.Quaternion =>
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h);
