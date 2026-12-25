/**
 * Procedural city (17 x 17 blocks — ~11x the original 5x5 area).
 *
 * Static things that repeat everywhere (sidewalks, trees, lamps) are
 * InstancedMeshes built once. Buildings and street furniture are built per
 * 64 m chunk on demand, so only what is near the player exists as meshes.
 */
import * as THREE from 'three';
import { CITY, PHYS } from '../config';
import { makeNoiseNormalMap, makeNoiseRoughnessMap } from './textures';

export interface Building { x0: number; x1: number; z0: number; z1: number; cx: number; cz: number; h: number; tint: number; }

export interface CityWorld {
  buildings: Building[];
  roadCenters: number[];
  radius: number;
  buildingMats: THREE.MeshStandardMaterial[];
  lampBulbMat: THREE.MeshStandardMaterial;
  traffic: { red: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial };
  root: THREE.Group;
  /** Build the visuals for chunk (cx, cz) — null when the chunk is empty. */
  buildChunk(cx: number, cz: number): THREE.Group | null;
}

const chunkKey = (cx: number, cz: number): string => cx + ':' + cz;
const chunkOf = (v: number): number => Math.floor(v / PHYS.chunkSize);

function makeWindowTextures(): { base: HTMLCanvasElement; glow: HTMLCanvasElement } {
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
  return { base, glow };
}

function boxMat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, metalness: 0, ...opts });
}

export function buildCity(scene: THREE.Scene): CityWorld {
  const root = new THREE.Group();
  scene.add(root);

  const roadCenters = CITY.roadCenters;
  const radius = CITY.radius;
  const buildings: Building[] = [];
  const buildingMats: THREE.MeshStandardMaterial[] = [];
  const half = CITY.block / 2;

  /* ---------- ground (one plane, lane markings via texture) ---------- */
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
    /* land stops at the waterfront (x = waterX); water is added by main.ts */
    const span = (CITY.grid * 2 + 4) * CITY.cell;
    const xMax = CITY.waterX;
    const xMin = -span / 2;
    const width = xMax - xMin;
    const depth = span;
    const tilesX = width / CITY.cell, tilesY = depth / CITY.cell;
    tex.repeat.set(tilesX, tilesY);
    tex.offset.set(0.5, 0.5);
    const normalMap = makeNoiseNormalMap(128, 2.2);
    normalMap.repeat.set(tilesX, tilesY);
    const roughnessMap = makeNoiseRoughnessMap(128, 0.9, 0.1);
    roughnessMap.repeat.set(tilesX, tilesY);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(width, depth),
      new THREE.MeshStandardMaterial({
        map: tex, normalMap, normalScale: new THREE.Vector2(0.6, 0.6),
        roughnessMap, roughness: 1, metalness: 0.05,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((xMax + xMin) / 2, 0, 0);
    ground.receiveShadow = true;
    root.add(ground);
  }

  /* ---------- sidewalks (instanced) ---------- */
  {
    const n = (CITY.grid * 2 + 1) ** 2;
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(CITY.block, 0.3, CITY.block), boxMat(0x8c95a2), n);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
      for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
        m.makeTranslation(bi * CITY.cell, 0.15, bj * CITY.cell);
        inst.setMatrixAt(i++, m);
      }
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = true;
    root.add(inst);
  }

  /* ---------- trees + street lamps (instanced) ---------- */
  const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xffe3a8, emissive: 0xffd08a, emissiveIntensity: 0 });
  {
    const spots: Array<{ x: number; z: number; tree: boolean }> = [];
    for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
      for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
        const cx = bi * CITY.cell, cz = bj * CITY.cell;
        const corner = half - 1.6;
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach((c, idx) => {
          spots.push({ x: cx + c[0] * corner, z: cz + c[1] * corner, tree: (bi + bj + idx) % 3 === 0 });
        });
      }
    }
    const trees = spots.filter((s) => s.tree);
    const lamps = spots.filter((s) => !s.tree);

    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.24, 2.2, 6);
    const leafGeo = new THREE.IcosahedronGeometry(1.5, 0);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, boxMat(0x4a3527), trees.length);
    const leafInst = new THREE.InstancedMesh(leafGeo, boxMat(0x2f6b3a), trees.length);
    const m = new THREE.Matrix4();
    trees.forEach((t, i) => {
      m.makeTranslation(t.x, 1.4, t.z); trunkInst.setMatrixAt(i, m);
      m.makeTranslation(t.x, 3.4, t.z); leafInst.setMatrixAt(i, m);
    });
    trunkInst.castShadow = true; leafInst.castShadow = true;
    trunkInst.instanceMatrix.needsUpdate = true; leafInst.instanceMatrix.needsUpdate = true;
    root.add(trunkInst, leafInst);

    const poleGeo = new THREE.CylinderGeometry(0.09, 0.11, 5.4, 6);
    const bulbGeo = new THREE.SphereGeometry(0.3, 8, 8);
    const poleInst = new THREE.InstancedMesh(poleGeo, boxMat(0x2a2f38), lamps.length);
    const bulbInst = new THREE.InstancedMesh(bulbGeo, lampBulbMat, lamps.length);
    lamps.forEach((l, i) => {
      m.makeTranslation(l.x, 2.7, l.z); poleInst.setMatrixAt(i, m);
      m.makeTranslation(l.x, 5.5, l.z); bulbInst.setMatrixAt(i, m);
    });
    poleInst.instanceMatrix.needsUpdate = true; bulbInst.instanceMatrix.needsUpdate = true;
    root.add(poleInst, bulbInst);
  }

  /* ---------- building data (cheap numbers only) ---------- */
  const windowBase = makeWindowTextures();
  const TINTS = [0x9aa7b8, 0x7d8a9c, 0xa8a2b4, 0x8e9aa8, 0xb0a89c];
  const buckets = new Map<string, Building[]>();

  for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
    for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
      const cx = bi * CITY.cell, cz = bj * CITY.cell;
      const cell = half - 3.5;
      for (let si = 0; si < 2; si++) {
        for (let sj = 0; sj < 2; sj++) {
          if (Math.random() < 0.18) continue;
          const sx = cx + (si === 0 ? -1 : 1) * cell / 2;
          const sz = cz + (sj === 0 ? -1 : 1) * cell / 2;
          const w = cell * (0.62 + Math.random() * 0.3);
          const d = cell * (0.62 + Math.random() * 0.3);
          const h = 10 + Math.random() * Math.random() * 46;
          const b: Building = {
            x0: sx - w / 2, x1: sx + w / 2, z0: sz - d / 2, z1: sz + d / 2,
            cx: sx, cz: sz, h, tint: TINTS[(Math.random() * TINTS.length) | 0],
          };
          buildings.push(b);
          const key = chunkKey(chunkOf(sx), chunkOf(sz));
          if (!buckets.has(key)) buckets.set(key, []);
          buckets.get(key)!.push(b);
        }
      }
    }
  }

  /* intersections bucketed by chunk (for crosswalks + traffic lights) */
  const junctions = new Map<string, Array<{ x: number; z: number }>>();
  for (const rx of roadCenters) {
    for (const rz of roadCenters) {
      const key = chunkKey(chunkOf(rx), chunkOf(rz));
      if (!junctions.has(key)) junctions.set(key, []);
      junctions.get(key)!.push({ x: rx, z: rz });
    }
  }

  /* shared traffic-light materials (cycled globally) */
  const traffic = {
    red: new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff2020, emissiveIntensity: 0 }),
    amber: new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffa020, emissiveIntensity: 0 }),
    green: new THREE.MeshStandardMaterial({ color: 0x37e07a, emissive: 0x20ff70, emissiveIntensity: 0 }),
  };

  /* material cache so 900 buildings do not create 900 materials */
  const matCache = new Map<string, THREE.MeshStandardMaterial>();
  const roofMat = boxMat(0x2a3038);
  const buildingGeoCache = new Map<string, THREE.BoxGeometry>();

  function sideMaterial(w: number, h: number, tint: number): THREE.MeshStandardMaterial {
    const rx = Math.max(1, Math.round(w / 5)), ry = Math.max(1, Math.round(h / 5));
    const key = tint + '|' + rx + '|' + ry;
    let m = matCache.get(key);
    if (!m) {
      const tb = new THREE.CanvasTexture(windowBase.base);
      const tg = new THREE.CanvasTexture(windowBase.glow);
      tb.wrapS = tb.wrapT = THREE.RepeatWrapping; tg.wrapS = tg.wrapT = THREE.RepeatWrapping;
      tb.repeat.set(rx, ry); tg.repeat.set(rx, ry);
      m = new THREE.MeshStandardMaterial({
        map: tb, color: tint, emissive: 0xffffff, emissiveMap: tg, emissiveIntensity: 0,
        roughness: 0.82, metalness: 0.08,
      });
      matCache.set(key, m);
      buildingMats.push(m);
    }
    return m;
  }

  const poleMat = boxMat(0x2b3138, { metalness: 0.4, roughness: 0.7 });
  const headMat = boxMat(0x14181e);
  const crossMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.85 });
  const benchMat = boxMat(0x6b4a2f);
  const metalMat = boxMat(0x4a5158, { metalness: 0.4, roughness: 0.6 });
  const hydrantMat = boxMat(0xc0392b, { roughness: 0.7 });

  function buildChunk(cx: number, cz: number): THREE.Group | null {
    const key = chunkKey(cx, cz);
    const list = buckets.get(key) ?? [];
    const js = junctions.get(key) ?? [];
    if (!list.length && !js.length) return null;

    const g = new THREE.Group();

    /* buildings */
    for (const b of list) {
      const w = b.x1 - b.x0, d = b.z1 - b.z0;
      const gk = w.toFixed(1) + '|' + b.h.toFixed(1) + '|' + d.toFixed(1);
      let geo = buildingGeoCache.get(gk);
      if (!geo) {
        geo = new THREE.BoxGeometry(w, b.h, d);
        buildingGeoCache.set(gk, geo);
      }
      /* one material (not a 6-material array) = 1 draw call instead of 6 */
      const side = sideMaterial(w, b.h, b.tint);
      const mesh = new THREE.Mesh(geo, side);
      mesh.position.set(b.cx, b.h / 2 + 0.3, b.cz);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      g.add(mesh);

      const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roofMat);
      roof.rotation.x = -Math.PI / 2;
      roof.position.set(b.cx, b.h + 0.31, b.cz);
      g.add(roof);

      if (b.h > 24) {
        const box = new THREE.Mesh(new THREE.BoxGeometry(w * 0.3, 1.4, d * 0.3), roofMat);
        box.position.set(b.cx, b.h + 1.0, b.cz);
        g.add(box);
      }
    }

    /* junctions: crosswalks + traffic lights */
    for (const j of js) {
      const stripes: THREE.Matrix4[] = [];
      const m = new THREE.Matrix4();
      for (let i = -2; i <= 2; i++) {
        m.makeScale(0.6, 1, 2.6); m.setPosition(j.x + i * 2.0, 0.02, j.z - 8.6); stripes.push(m.clone());
        m.makeScale(0.6, 1, 2.6); m.setPosition(j.x + i * 2.0, 0.02, j.z + 8.6); stripes.push(m.clone());
        m.makeScale(2.6, 1, 0.6); m.setPosition(j.x - 8.6, 0.02, j.z + i * 2.0); stripes.push(m.clone());
        m.makeScale(2.6, 1, 0.6); m.setPosition(j.x + 8.6, 0.02, j.z + i * 2.0); stripes.push(m.clone());
      }
      const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.03, 1), crossMat, stripes.length);
      stripes.forEach((mm, i) => inst.setMatrixAt(i, mm));
      inst.instanceMatrix.needsUpdate = true;
      inst.receiveShadow = true;
      g.add(inst);

      const light = new THREE.Group();
      light.position.set(j.x + 5.4, 0, j.z + 5.4);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 6), poleMat);
      pole.position.y = 2.2; pole.castShadow = true; light.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.25, 0.4), headMat);
      head.position.y = 4.6; light.add(head);
      [traffic.red, traffic.amber, traffic.green].forEach((mat, i) => {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), mat);
        bulb.position.set(0, 5.05 - i * 0.42, 0.2);
        light.add(bulb);
      });
      g.add(light);
    }

    /* sidewalk furniture for the blocks whose centre falls in this chunk */
    const size = PHYS.chunkSize;
    const x0 = cx * size, z0 = cz * size;
    const bi0 = Math.ceil((x0 - CITY.cell / 2) / CITY.cell), bi1 = Math.floor((x0 + size - CITY.cell / 2) / CITY.cell);
    const bj0 = Math.ceil((z0 - CITY.cell / 2) / CITY.cell), bj1 = Math.floor((z0 + size - CITY.cell / 2) / CITY.cell);
    for (let bi = bi0; bi <= bi1; bi++) {
      for (let bj = bj0; bj <= bj1; bj++) {
        if (bi < -CITY.grid || bi > CITY.grid || bj < -CITY.grid || bj > CITY.grid) continue;
        const bx = bi * CITY.cell, bz = bj * CITY.cell;
        const edge = half - 2.6;

        const bench = new THREE.Group();
        const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.6), benchMat); seat.position.y = 0.62; seat.castShadow = true;
        const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 0.12), benchMat); back.position.set(0, 0.98, -0.28);
        const legA = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.55), metalMat); legA.position.set(-0.9, 0.3, 0);
        const legB = legA.clone(); legB.position.x = 0.9;
        bench.add(seat, back, legA, legB);
        bench.position.set(bx - 7, 0.3, bz - edge);
        g.add(bench);

        const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.9, 8), metalMat);
        bin.position.set(bx + 9, 0.75, bz - edge);
        g.add(bin);

        const hydrant = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.75, 6), hydrantMat);
        hydrant.position.set(bx + edge, 0.68, bz + 6);
        g.add(hydrant);
      }
    }

    return g;
  }

  return { buildings, roadCenters, radius, buildingMats, lampBulbMat, traffic, root, buildChunk };
}
