/**
 * Data-driven vehicles: land (cars, bikes, buses, trucks, emergency, tractor),
 * water (boats, ferries, yachts, cargo ship, submarine) and air (helicopter,
 * plane, balloon). Adding one = adding a VEHICLE_TYPES entry.
 */
import * as THREE from 'three';

export type VehicleKind = 'car' | 'bike' | 'boat' | 'air';

export interface VehicleType {
  id: string;
  label: string;
  kind: VehicleKind;
  mass: number;
  topSpeed: number;      // m/s
  accel: number;         // m/s² at zero speed
  brake: number;
  reverseSpeed: number;
  steerRate: number;
  color: number;
  halfExtents: [number, number, number];   // collider / body box
  cabin: [number, number, number];         // cabin box size
  wheels?: number;                          // 2 or 4 (default 4)
}

const CAR = (
  id: string, label: string, color: number, mass: number, topSpeed: number, accel: number,
  steerRate: number, half: [number, number, number], cabin: [number, number, number],
): VehicleType => ({
  id, label, kind: 'car', mass, topSpeed, accel, brake: 26, reverseSpeed: 9, steerRate, color, halfExtents: half, cabin,
});

export const VEHICLE_TYPES: Record<string, VehicleType> = {
  /* ---- everyday land ---- */
  sedan: CAR('sedan', 'Sedan', 0xb23a3a, 900, 32, 16, 1.55, [0.95, 0.55, 2.1], [1.7, 0.62, 2.0]),
  sports: CAR('sports', 'Sports car', 0x2f6fb0, 700, 44, 24, 1.9, [0.95, 0.45, 2.1], [1.5, 0.5, 1.7]),
  suv: CAR('suv', 'SUV', 0x2f7a4a, 1400, 26, 12, 1.25, [1.0, 0.7, 2.2], [1.8, 0.8, 2.1]),
  taxi: CAR('taxi', 'Taxi', 0xf2c230, 950, 30, 15, 1.5, [0.95, 0.55, 2.1], [1.7, 0.62, 2.0]),
  van: CAR('van', 'Van', 0xd9dde2, 1800, 24, 10, 1.2, [1.0, 0.95, 2.5], [1.8, 0.8, 2.3]),
  bus: CAR('bus', 'Bus', 0x2f7fd0, 9000, 20, 6, 1.0, [1.25, 1.5, 5.0], [2.2, 0.6, 4.2]),
  truck: CAR('truck', 'Truck', 0x8a6a3a, 7000, 22, 6, 1.0, [1.25, 1.4, 3.6], [2.1, 0.9, 1.6]),
  tanker: CAR('tanker', 'Tanker', 0xbfc3c8, 9000, 20, 5, 0.9, [1.25, 1.4, 3.8], [2.0, 0.9, 1.5]),
  tractor: CAR('tractor', 'Tractor', 0x3f8f3f, 2500, 12, 5, 1.4, [1.0, 0.9, 1.6], [1.1, 0.9, 1.0]),

  /* ---- emergency ---- */
  ambulance: CAR('ambulance', 'Ambulance', 0xf2f2f2, 2000, 26, 11, 1.2, [1.0, 1.0, 2.5], [1.8, 0.8, 2.3]),
  firetruck: CAR('firetruck', 'Fire truck', 0xd02a2a, 8000, 22, 7, 1.0, [1.25, 1.5, 4.0], [2.1, 0.9, 1.6]),
  police: CAR('police', 'Police car', 0x1b3d8f, 1000, 34, 18, 1.6, [0.95, 0.55, 2.1], [1.7, 0.62, 2.0]),

  /* ---- two / three wheelers ---- */
  auto: CAR('auto', 'Auto rickshaw', 0xe0a020, 300, 14, 7, 1.8, [0.7, 0.6, 1.3], [1.3, 0.5, 1.0]),
  bicycle: { id: 'bicycle', label: 'Bicycle', kind: 'bike', mass: 15, topSpeed: 8, accel: 4, brake: 10, reverseSpeed: 3, steerRate: 2.2, color: 0x3aa0c0, halfExtents: [0.3, 0.5, 0.9], cabin: [0.2, 0.2, 0.2], wheels: 2 },
  motorcycle: { id: 'motorcycle', label: 'Motorcycle', kind: 'bike', mass: 180, topSpeed: 28, accel: 14, brake: 22, reverseSpeed: 6, steerRate: 1.8, color: 0x22262c, halfExtents: [0.4, 0.5, 1.1], cabin: [0.4, 0.4, 0.8], wheels: 2 },
  scooter: { id: 'scooter', label: 'Scooter', kind: 'bike', mass: 110, topSpeed: 18, accel: 9, brake: 16, reverseSpeed: 5, steerRate: 1.9, color: 0xe86a8a, halfExtents: [0.35, 0.45, 0.95], cabin: [0.35, 0.35, 0.7], wheels: 2 },

  /* ---- water ---- */
  boat: { id: 'boat', label: 'Boat', kind: 'boat', mass: 800, topSpeed: 18, accel: 8, brake: 12, reverseSpeed: 5, steerRate: 1.2, color: 0xd8dde3, halfExtents: [1.0, 0.5, 2.4], cabin: [1.2, 0.5, 1.4] },
  motorboat: { id: 'motorboat', label: 'Motorboat', kind: 'boat', mass: 600, topSpeed: 26, accel: 14, brake: 14, reverseSpeed: 6, steerRate: 1.4, color: 0xe04a3a, halfExtents: [0.9, 0.45, 2.2], cabin: [1.0, 0.4, 1.2] },
  sailboat: { id: 'sailboat', label: 'Sailboat', kind: 'boat', mass: 1200, topSpeed: 14, accel: 5, brake: 8, reverseSpeed: 3, steerRate: 1.0, color: 0xf0efe6, halfExtents: [1.0, 0.5, 2.6], cabin: [0.9, 0.4, 1.0] },
  ferry: { id: 'ferry', label: 'Ferry', kind: 'boat', mass: 20000, topSpeed: 14, accel: 3, brake: 6, reverseSpeed: 2, steerRate: 0.7, color: 0x2f6fa8, halfExtents: [2.5, 1.5, 7.0], cabin: [4.0, 1.4, 6.0] },
  yacht: { id: 'yacht', label: 'Yacht', kind: 'boat', mass: 8000, topSpeed: 22, accel: 6, brake: 10, reverseSpeed: 3, steerRate: 0.9, color: 0xf5f5f5, halfExtents: [1.8, 1.2, 4.5], cabin: [2.6, 1.0, 3.0] },
  cargo: { id: 'cargo', label: 'Cargo ship', kind: 'boat', mass: 50000, topSpeed: 10, accel: 1.5, brake: 4, reverseSpeed: 1, steerRate: 0.5, color: 0x7a5a3a, halfExtents: [3.5, 2.5, 12.0], cabin: [5.0, 2.2, 8.0] },
  submarine: { id: 'submarine', label: 'Submarine', kind: 'boat', mass: 5000, topSpeed: 12, accel: 3, brake: 6, reverseSpeed: 2, steerRate: 0.8, color: 0x3a4a56, halfExtents: [1.2, 1.0, 3.5], cabin: [1.0, 0.6, 2.0] },

  /* ---- air ---- */
  helicopter: { id: 'helicopter', label: 'Helicopter', kind: 'air', mass: 1500, topSpeed: 34, accel: 12, brake: 14, reverseSpeed: 6, steerRate: 1.6, color: 0x2f4a5f, halfExtents: [1.1, 0.9, 2.2], cabin: [1.4, 1.0, 1.8] },
  plane: { id: 'plane', label: 'Plane', kind: 'air', mass: 4000, topSpeed: 60, accel: 14, brake: 10, reverseSpeed: 4, steerRate: 1.1, color: 0xe8eef4, halfExtents: [1.2, 0.9, 4.0], cabin: [1.2, 0.8, 2.4] },
  balloon: { id: 'balloon', label: 'Hot air balloon', kind: 'air', mass: 400, topSpeed: 7, accel: 2, brake: 4, reverseSpeed: 2, steerRate: 0.8, color: 0xe08a3a, halfExtents: [1.2, 1.2, 1.2], cabin: [1.0, 0.8, 1.0] },
};

export const VEHICLE_IDS = Object.keys(VEHICLE_TYPES);
export const LAND_IDS = VEHICLE_IDS.filter((id) => VEHICLE_TYPES[id].kind !== 'boat' && VEHICLE_TYPES[id].kind !== 'air');
export const WATER_IDS = VEHICLE_IDS.filter((id) => VEHICLE_TYPES[id].kind === 'boat');
export const AIR_IDS = VEHICLE_IDS.filter((id) => VEHICLE_TYPES[id].kind === 'air');

const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10);
const headGeo = new THREE.BoxGeometry(0.42, 0.18, 0.1);
const tailGeo = new THREE.BoxGeometry(0.42, 0.14, 0.1);
const headMat = new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe9b0, emissiveIntensity: 0.5 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0x7a1a1a, emissive: 0xff2a2a, emissiveIntensity: 0.35 });
const wheelMat = new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9, flatShading: true });
const glassMat = new THREE.MeshStandardMaterial({ color: 0x18242f, roughness: 0.15, metalness: 0.6 });

function bodyMat(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.45, metalness: 0.35 });
}

export function makeCarMesh(type: VehicleType, colorOverride?: number): THREE.Group {
  const g = new THREE.Group();
  const mat = bodyMat(colorOverride ?? type.color);
  const [hx, hy, hz] = type.halfExtents;

  if (type.kind === 'bike') {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(hx * 1.1, hy * 0.9, hz * 1.6), mat);
    frame.position.y = 0.72; frame.castShadow = true; g.add(frame);
    [-hz * 0.8, hz * 0.8].forEach((z) => {
      const w = new THREE.Mesh(wheelGeo, wheelMat);
      w.scale.setScalar(0.85);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.42, z);
      w.castShadow = true;
      g.add(w);
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(hx * 2.2, 0.08, 0.08), mat);
    bar.position.set(0, 1.02, hz * 0.55);
    g.add(bar);
    const lamp = new THREE.Mesh(headGeo, headMat);
    lamp.scale.set(0.5, 0.5, 0.5);
    lamp.position.set(0, 0.9, hz * 0.95);
    g.add(lamp);
    return g;
  }

  if (type.kind === 'boat') {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 1.1, hz * 2), mat);
    hull.position.y = hy * 0.5; hull.castShadow = true; g.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(hx * 1.15, hz * 0.7, 4), mat);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, hy * 0.55, hz * 1.15);
    g.add(bow);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0], type.cabin[1], type.cabin[2]), mat);
    cabin.position.set(0, hy * 1.1 + type.cabin[1] / 2, -hz * 0.15);
    cabin.castShadow = true;
    g.add(cabin);
    if (type.id === 'sailboat') {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 4.5, 6), mat);
      mast.position.set(0, hy + 2.4, 0);
      g.add(mast);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 3.2, 1.8), new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
      sail.position.set(0, hy + 2.6, -0.9);
      g.add(sail);
    }
    if (type.id === 'submarine') {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 1.4), mat);
      tower.position.set(0, hy * 1.1 + 0.4, 0);
      g.add(tower);
    }
    return g;
  }

  if (type.kind === 'air') {
    if (type.id === 'balloon') {
      const env = new THREE.Mesh(new THREE.SphereGeometry(hx * 2.2, 16, 12), mat);
      env.position.y = 2.6; env.castShadow = true; g.add(env);
      const basket = new THREE.Mesh(new THREE.BoxGeometry(hx * 1.2, 0.7, hx * 1.2), new THREE.MeshStandardMaterial({ color: 0x6b4a2f, flatShading: true }));
      basket.position.y = 0.4; g.add(basket);
      return g;
    }
    const body = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 1.4, hz * 2), mat);
    body.position.y = hy * 0.9; body.castShadow = true; g.add(body);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0], type.cabin[1], type.cabin[2]), glassMat);
    cabin.position.set(0, hy * 1.5, hz * 0.3);
    g.add(cabin);
    if (type.id === 'helicopter') {
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(hx * 7, 0.08, 0.35), mat);
      rotor.position.y = hy * 1.9 + 0.5;
      g.add(rotor);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, hz * 1.4), mat);
      tail.position.set(0, hy * 1.2, -hz * 1.4);
      g.add(tail);
    } else {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(hx * 6, 0.12, 1.4), mat);
      wing.position.y = hy * 1.0;
      g.add(wing);
      const tailWing = new THREE.Mesh(new THREE.BoxGeometry(hx * 2.2, 0.1, 0.8), mat);
      tailWing.position.set(0, hy * 1.4, -hz * 0.9);
      g.add(tailWing);
    }
    return g;
  }

  /* default: car / bus / truck shape */
  const body = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), mat);
  body.position.y = hy + 0.17;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0], type.cabin[1], type.cabin[2]), mat);
  cabin.position.set(0, hy * 2 + 0.45, -0.25);
  cabin.castShadow = true;
  g.add(cabin);

  const glass = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0] * 0.86, type.cabin[1] * 0.62, 0.06), glassMat);
  glass.position.set(0, hy * 2 + 0.5, 0.78);
  g.add(glass);
  const rear = new THREE.Mesh(new THREE.BoxGeometry(type.cabin[0] * 0.86, type.cabin[1] * 0.5, 0.06), glassMat);
  rear.position.set(0, hy * 2 + 0.5, -1.28);
  g.add(rear);

  const wheelZ = hz * 0.65;
  [[-hx * 0.95, wheelZ], [hx * 0.95, wheelZ], [-hx * 0.95, -wheelZ], [hx * 0.95, -wheelZ]].forEach((p) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(p[0], 0.42, p[1]);
    w.castShadow = true;
    g.add(w);
  });

  [-0.62, 0.62].forEach((x) => {
    const hl = new THREE.Mesh(headGeo, headMat);
    hl.position.set(x, 0.78, hz + 0.02);
    g.add(hl);
    const tl = new THREE.Mesh(tailGeo, tailMat);
    tl.position.set(x, 0.82, -hz - 0.02);
    g.add(tl);
  });

  if (type.id === 'police') {
    const barMat = new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xff2020, emissiveIntensity: 2 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.3), barMat);
    bar.position.set(0, hy * 2 + 0.9, -0.25);
    g.add(bar);
  }
  if (type.id === 'ambulance' || type.id === 'firetruck') {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(hx * 2.02, 0.22, hz * 2.02), new THREE.MeshStandardMaterial({ color: 0xd02a2a, flatShading: true }));
    stripe.position.y = hy + 0.17;
    g.add(stripe);
  }

  return g;
}

export interface Car {
  id: string;
  type: VehicleType;
  mesh: THREE.Group;
  x: number;
  z: number;
  y?: number;
  heading: number;
  speed: number;
  npc: boolean;
  special?: boolean;
  body?: any;
  entry?: any;
  axis?: 'x' | 'z';
  dir?: number;
  road?: number;
  cruise?: number;
}

export const quatFromYaw = (h: number): THREE.Quaternion =>
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h);
