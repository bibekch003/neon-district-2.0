/**
 * Procedural city: ground, blocks, buildings, trees and street lamps.
 * (Ported from NEON DISTRICT 1.x — same layout, same look.)
 */
import * as THREE from 'three';
import { CITY } from '../config';

export interface Building { x0: number; x1: number; z0: number; z1: number; cx: number; cz: number; h: number; }

export interface CityWorld {
  buildings: Building[];
  roadCenters: number[];
  radius: number;
  buildingMats: THREE.MeshStandardMaterial[];
  lampBulbMat: THREE.MeshStandardMaterial;
  root: THREE.Group;
}

function makeWindowTextures(): { base: THREE.CanvasTexture; glow: THREE.CanvasTexture } {
  const base = document.createElement('canvas'); base.width = 64; base.height = 64;
  const glow = document.createElement('canvas'); glow.width = 64; glow.height = 64;
  const bx = base.getContext('2d')!;
  const gx = glow.getContext('2d')!;
  bx.fillStyle = '#7c8794'; bx.fillRect(0, 0, 64, 64);
  gx.fillStyle = '#000000'; gx.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const lit = Math.random() < 0.42;
      bx.fillStyle = lit ? '#ffe0ab' : '#2b3646';
      bx.fillRect(i * 16 + 3, j * 16 + 4, 10, 9);
      if (lit) { gx.fillStyle = '#ffd08a'; gx.fillRect(i * 16 + 3, j * 16 + 4, 10, 9); }
    }
  }
  const t1 = new THREE.CanvasTexture(base);
  const t2 = new THREE.CanvasTexture(glow);
  t1.wrapS = t1.wrapT = THREE.RepeatWrapping;
  t2.wrapS = t2.wrapT = THREE.RepeatWrapping;
  return { base: t1, glow: t2 };
}

function boxMat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, metalness: 0, ...opts });
}

export function buildCity(scene: THREE.Scene): CityWorld {
  const root = new THREE.Group();
  scene.add(root);

  const roadCenters: number[] = CITY.roadCenters;
  const radius = CITY.radius;
  const buildings: Building[] = [];
  const buildingMats: THREE.MeshStandardMaterial[] = [];

  /* ---------- ground with lane markings ---------- */
  {
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#15181d'; x.fillRect(0, 0, 128, 128);
    x.fillStyle = '#4e5866';
    x.fillRect(0, 8, 4, 44); x.fillRect(0, 72, 4, 44);
    x.fillRect(124, 8, 4, 44); x.fillRect(124, 72, 4, 44);
    x.fillRect(8, 0, 44, 4); x.fillRect(72, 0, 44, 4);
    x.fillRect(8, 124, 44, 4); x.fillRect(72, 124, 44, 4);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(12, 12);
    tex.offset.set(0.5, 0.5);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(12 * CITY.cell, 12 * CITY.cell),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    root.add(ground);
  }

  const windowTex = makeWindowTextures();
  const sidewalkMat = boxMat(0x8c95a2);
  const roofMat = boxMat(0x2a3038);
  const treeTrunkMat = boxMat(0x4a3527);
  const treeLeafMat = boxMat(0x2f6b3a);
  const lampPoleMat = boxMat(0x2a2f38);
  const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xffe3a8, emissive: 0xffd08a, emissiveIntensity: 0 });
  const TINTS = [0x9aa7b8, 0x7d8a9c, 0xa8a2b4, 0x8e9aa8, 0xb0a89c];

  const half = CITY.block / 2;
  for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
    for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
      const cx = bi * CITY.cell, cz = bj * CITY.cell;

      const slab = new THREE.Mesh(new THREE.BoxGeometry(CITY.block, 0.3, CITY.block), sidewalkMat);
      slab.position.set(cx, 0.15, cz);
      slab.receiveShadow = true;
      root.add(slab);

      const cell = half - 3.5;
      for (let si = 0; si < 2; si++) {
        for (let sj = 0; sj < 2; sj++) {
          if (Math.random() < 0.18) continue;
          const sx = cx + (si === 0 ? -1 : 1) * cell / 2;
          const sz = cz + (sj === 0 ? -1 : 1) * cell / 2;
          const w = cell * (0.62 + Math.random() * 0.3);
          const d = cell * (0.62 + Math.random() * 0.3);
          const h = 10 + Math.random() * Math.random() * 46;

          const texBase = windowTex.base.clone();
          const texGlow = windowTex.glow.clone();
          texBase.needsUpdate = true; texGlow.needsUpdate = true;
          const rx = Math.max(1, Math.round(w / 5)), ry = Math.max(1, Math.round(h / 5));
          texBase.repeat.set(rx, ry);
          texGlow.repeat.set(rx, ry);
          const sideMat = new THREE.MeshStandardMaterial({
            map: texBase,
            color: TINTS[(Math.random() * TINTS.length) | 0],
            emissive: 0xffffff, emissiveMap: texGlow, emissiveIntensity: 0,
            roughness: 0.82, metalness: 0.08,
          });
          buildingMats.push(sideMat);

          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat],
          );
          mesh.position.set(sx, h / 2 + 0.3, sz);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          root.add(mesh);

          if (h > 24) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 1.4, d * 0.3), roofMat);
            box.position.set(sx + (Math.random() - 0.5) * w * 0.3, h + 1.0, sz + (Math.random() - 0.5) * d * 0.3);
            root.add(box);
          }

          buildings.push({ x0: sx - w / 2, x1: sx + w / 2, z0: sz - d / 2, z1: sz + d / 2, cx: sx, cz: sz, h });
        }
      }

      const corner = half - 1.6;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((c, idx) => {
        const px = cx + c[0] * corner, pz = cz + c[1] * corner;
        if ((bi + bj + idx) % 3 === 0) {
          const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 6), treeTrunkMat);
          trunk.position.set(px, 1.4, pz);
          root.add(trunk);
          const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 0), treeLeafMat);
          leaf.position.set(px, 3.4, pz);
          leaf.castShadow = true;
          root.add(leaf);
        } else {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 5.4, 6), lampPoleMat);
          pole.position.set(px, 2.7, pz);
          root.add(pole);
          const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 8), lampBulbMat);
          bulb.position.set(px, 5.5, pz);
          root.add(bulb);
        }
      });
    }
  }

  return { buildings, roadCenters, radius, buildingMats, lampBulbMat, root };
}
