/**
 * Pedestrians: simple sidewalk loop walkers with limb animation.
 */
import * as THREE from 'three';
import { CITY } from '../config';

export interface Ped {
  mesh: THREE.Group;
  limbs: { legL: THREE.Mesh; legR: THREE.Mesh; armL: THREE.Mesh; armR: THREE.Mesh };
  corners: { x: number; z: number }[];
  from: { x: number; z: number };
  to: { x: number; z: number };
  t: number;
  speed: number;
  phase: number;
}

const TOP = [0xc45a5a, 0x5a7fc4, 0x63b07a, 0xd9a441, 0x9a6bc4, 0xd7d7d7, 0x4a4f58];
const BOTTOM = [0x2b3038, 0x3a3f47, 0x4a3a2a, 0x2f3f4f];
const SKIN = [0xd7a982, 0xb98a62, 0x8a6242, 0xf0c9a4];

function boxMat(color: number) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9 });
}

export function makeHuman(topColor: number, bottomColor: number, skinColor: number) {
  const g = new THREE.Group();
  const top = boxMat(topColor), bottom = boxMat(bottomColor), skin = boxMat(skinColor);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.32), top);
  torso.position.y = 1.16; g.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.32), skin);
  head.position.y = 1.66; g.add(head);
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.78, 0.26), bottom);
  legL.position.set(-0.15, 0.42, 0); g.add(legL);
  const legR = legL.clone(); legR.position.x = 0.15; g.add(legR);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.22), top);
  armL.position.set(-0.4, 1.14, 0); g.add(armL);
  const armR = armL.clone(); armR.position.x = 0.4; g.add(armR);

  return { group: g, legL, legR, armL, armR };
}

export function createPeds(scene: THREE.Scene, density = 1): Ped[] {
  const peds: Ped[] = [];
  const rnd = (n: number) => Math.floor(Math.random() * n);

  for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
    for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
      const n = Math.max(1, Math.round((1 + rnd(2)) * density));
      for (let k = 0; k < n; k++) {
        const h = makeHuman(TOP[rnd(TOP.length)], BOTTOM[rnd(BOTTOM.length)], SKIN[rnd(SKIN.length)]);
        const cx = bi * CITY.cell, cz = bj * CITY.cell;
        const c = CITY.block / 2 - 1.8;
        const corners = [
          { x: cx - c, z: cz - c }, { x: cx + c, z: cz - c },
          { x: cx + c, z: cz + c }, { x: cx - c, z: cz + c },
        ];
        const start = rnd(4);
        const ped: Ped = {
          mesh: h.group, limbs: h, corners,
          from: corners[start], to: corners[(start + 1) % 4],
          t: Math.random(), speed: 1.1 + Math.random() * 0.9, phase: Math.random() * 6.28,
        };
        ped.mesh.position.set(ped.from.x, 0, ped.from.z);
        ped.mesh.userData.ped = ped;
        scene.add(ped.mesh);
        peds.push(ped);
      }
    }
  }
  return peds;
}

export const PED_LINES = [
  'Nice night for a walk.',
  'Have you seen the lights on Neon Avenue?',
  'Watch the traffic — nobody stops here.',
  'You look new in town.',
  'Busy day. Busy city.',
  'Rent goes up every month, I swear.',
  'Try the phone — there is always work on it.',
  'Did you hear about the towers?',
];

export function updatePeds(peds: Ped[], dt: number, time: number): void {
  for (const ped of peds) {
    const dx = ped.to.x - ped.from.x, dz = ped.to.z - ped.from.z;
    const seg = Math.hypot(dx, dz) || 1;
    ped.t += (ped.speed * dt) / seg;
    if (ped.t >= 1) {
      ped.t = 0;
      ped.from = ped.to;
      const idx = ped.corners.indexOf(ped.to);
      ped.to = ped.corners[(idx + 1) % 4];
    }
    const x = ped.from.x + (ped.to.x - ped.from.x) * ped.t;
    const z = ped.from.z + (ped.to.z - ped.from.z) * ped.t;
    ped.mesh.position.set(x, 0, z);
    ped.mesh.rotation.y = Math.atan2(dx, dz);
    const sw = Math.sin(time * 7 + ped.phase) * 0.5;
    ped.limbs.legL.rotation.x = sw;
    ped.limbs.legR.rotation.x = -sw;
    ped.limbs.armL.rotation.x = -sw * 0.8;
    ped.limbs.armR.rotation.x = sw * 0.8;
  }
}
