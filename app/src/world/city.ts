import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { CITY_HALF, DISTRICTS, districtAt, type DistrictDef } from '../data/districts';

export const BLOCK = 60;
export const ROAD_HALF = 6;
export const GRID = 8; // blocks per side
export const CHUNK = 120; // metres per streaming chunk
export const CHUNKS_PER_SIDE = (GRID * BLOCK) / CHUNK; // 4

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

interface Chunk {
  i: number;
  j: number;
  group: THREE.Group;
  colliders: { desc: RAPIER.ColliderDesc; col: RAPIER.Collider | null }[];
  active: boolean;
}

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: number;
  neon: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Procedural city: 8×8 blocks, 10 districts, streamed in 120 m chunks.
 * Visual chunks toggle visibility; physics colliders are added/removed with them.
 */
export class City {
  group = new THREE.Group();
  chunks: Chunk[] = [];
  roads: RoadSegment[] = [];
  intersections: { x: number; z: number }[] = [];
  districtSigns: THREE.Sprite[] = [];
  private world: RAPIER.World;
  private activeRadius = 300;

  constructor(scene: THREE.Scene, world: RAPIER.World) {
    this.world = world;
    this.group.name = 'city';
    scene.add(this.group);
    this.buildRoads();
    this.buildChunks();
    this.buildSigns(scene);
    this.buildGround(scene);
  }

  /* ------------------------------------------------------------- helpers */

  private roadLines(): number[] {
    const lines: number[] = [];
    for (let i = 0; i <= GRID; i++) lines.push(-CITY_HALF + i * BLOCK);
    return lines;
  }

  private buildRoads(): void {
    const lines = this.roadLines();
    for (const x of lines) {
      for (let i = 0; i < GRID; i++) {
        this.roads.push({ x1: x, z1: -CITY_HALF + i * BLOCK, x2: x, z2: -CITY_HALF + (i + 1) * BLOCK });
      }
    }
    for (const z of lines) {
      for (let i = 0; i < GRID; i++) {
        this.roads.push({ x1: -CITY_HALF + i * BLOCK, z1: z, x2: -CITY_HALF + (i + 1) * BLOCK, z2: z });
      }
    }
    for (const x of lines) for (const z of lines) this.intersections.push({ x, z });
  }

  private buildGround(scene: THREE.Scene): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(CITY_HALF * 2 + 160, CITY_HALF * 2 + 160),
      new THREE.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.95, metalness: 0.05 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    ground.receiveShadow = true;
    scene.add(ground);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(CITY_HALF + 80, 0.5, CITY_HALF + 80).setTranslation(0, -0.5, 0), body);
  }

  private buildSigns(scene: THREE.Scene): void {
    for (const d of DISTRICTS) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 128;
      const g = canvas.getContext('2d');
      if (!g) continue;
      g.fillStyle = 'rgba(4,6,12,0.0)';
      g.fillRect(0, 0, 512, 128);
      g.font = '600 44px Inter, system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = `#${d.palette.toString(16).padStart(6, '0')}`;
      g.shadowBlur = 18;
      g.fillStyle = '#f2f5ff';
      g.fillText(d.name.toUpperCase(), 256, 64);
      const tex = new THREE.CanvasTexture(canvas);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sprite.position.set(d.x, 26, d.z);
      sprite.scale.set(44, 11, 1);
      scene.add(sprite);
      this.districtSigns.push(sprite);
    }
  }

  /* -------------------------------------------------------------- chunks */

  private buildChunks(): void {
    const rng = mulberry32(20260214);
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

    for (let ci = 0; ci < CHUNKS_PER_SIDE; ci++) {
      for (let cj = 0; cj < CHUNKS_PER_SIDE; cj++) {
        const group = new THREE.Group();
        group.position.set(-CITY_HALF + ci * CHUNK, 0, -CITY_HALF + cj * CHUNK);
        const chunk: Chunk = { i: ci, j: cj, group, colliders: [], active: false };
        const specs: BuildingSpec[] = [];
        const blockCenters: { x: number; z: number }[] = [];

        for (let bi = 0; bi < 2; bi++) {
          for (let bj = 0; bj < 2; bj++) {
            const bx = -CITY_HALF + ci * CHUNK + bi * BLOCK + BLOCK / 2;
            const bz = -CITY_HALF + cj * CHUNK + bj * BLOCK + BLOCK / 2;
            blockCenters.push({ x: bx, z: bz });
            const d = districtAt(bx, bz);
            const count = 1 + Math.floor(d.density * 3 + rng() * 0.9);
            for (let n = 0; n < count; n++) {
              const w = 10 + rng() * 9;
              const dd = 10 + rng() * 9;
              const ox = (rng() - 0.5) * (44 - w);
              const oz = (rng() - 0.5) * (44 - dd);
              const h = d.height[0] + rng() * (d.height[1] - d.height[0]);
              specs.push({ x: bx + ox, z: bz + oz, w, d: dd, h, color: d.palette, neon: d.palette });
            }
          }
        }

        // --- building bodies (instanced)
        const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.12 });
        const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, specs.length);
        const neonGeo = new THREE.BoxGeometry(1, 1, 1);
        const neonMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        const neonMesh = new THREE.InstancedMesh(neonGeo, neonMat, specs.length * 2);
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const c = new THREE.Color();

        specs.forEach((s, i) => {
          const lx = s.x - group.position.x;
          const lz = s.z - group.position.z;
          m.compose(new THREE.Vector3(lx, s.h / 2, lz), q, new THREE.Vector3(s.w, s.h, s.d));
          bodyMesh.setMatrixAt(i, m);
          c.setHex(s.color).multiplyScalar(0.22 + rng() * 0.12);
          bodyMesh.setColorAt(i, c);

          // neon band near the top and a strip at street level
          const top = s.h * (0.82 + rng() * 0.1);
          m.compose(new THREE.Vector3(lx, top, lz), q, new THREE.Vector3(s.w + 0.25, 0.5, s.d + 0.25));
          neonMesh.setMatrixAt(i * 2, m);
          c.setHex(s.neon);
          neonMesh.setColorAt(i * 2, c);
          m.compose(new THREE.Vector3(lx, 3.2, lz), q, new THREE.Vector3(s.w + 0.2, 0.22, s.d + 0.2));
          neonMesh.setMatrixAt(i * 2 + 1, m);
          neonMesh.setColorAt(i * 2 + 1, c);

          chunk.colliders.push({
            desc: RAPIER.ColliderDesc.cuboid(s.w / 2, s.h / 2, s.d / 2).setTranslation(s.x, s.h / 2, s.z),
            col: null,
          });
        });
        bodyMesh.instanceMatrix.needsUpdate = true;
        if (bodyMesh.instanceColor) bodyMesh.instanceColor.needsUpdate = true;
        neonMesh.instanceMatrix.needsUpdate = true;
        if (neonMesh.instanceColor) neonMesh.instanceColor.needsUpdate = true;
        group.add(bodyMesh, neonMesh);

        // --- sidewalks (one slab per block)
        const walkGeo = new THREE.BoxGeometry(1, 1, 1);
        const walkMat = new THREE.MeshStandardMaterial({ color: 0x171a24, roughness: 0.95 });
        const walkMesh = new THREE.InstancedMesh(walkGeo, walkMat, blockCenters.length);
        blockCenters.forEach((b, i) => {
          m.compose(
            new THREE.Vector3(b.x - group.position.x, 0.06, b.z - group.position.z),
            q,
            new THREE.Vector3(BLOCK - ROAD_HALF * 2, 0.12, BLOCK - ROAD_HALF * 2),
          );
          walkMesh.setMatrixAt(i, m);
          chunk.colliders.push({
            desc: RAPIER.ColliderDesc.cuboid((BLOCK - ROAD_HALF * 2) / 2, 0.06, (BLOCK - ROAD_HALF * 2) / 2).setTranslation(b.x, 0.06, b.z),
            col: null,
          });
        });
        walkMesh.instanceMatrix.needsUpdate = true;
        group.add(walkMesh);

        // --- lane markings
        const dashGeo = new THREE.BoxGeometry(0.28, 0.02, 2.6);
        const dashMat = new THREE.MeshBasicMaterial({ color: 0xbfc6d8, toneMapped: false });
        const dashes: THREE.Matrix4[] = [];
        for (let k = 0; k < 4; k++) {
          for (let t = 6; t < CHUNK; t += 12) {
            // road along z at x = chunk edge + k*BLOCK, and road along x
            const wx = -CITY_HALF + ci * CHUNK + k * BLOCK;
            const wz = -CITY_HALF + cj * CHUNK + k * BLOCK;
            if (wx >= -CITY_HALF && wx <= CITY_HALF) {
              const mm = new THREE.Matrix4().compose(new THREE.Vector3(wx - group.position.x, 0.03, t - group.position.z), q, new THREE.Vector3(1, 1, 1));
              dashes.push(mm);
            }
            if (wz >= -CITY_HALF && wz <= CITY_HALF) {
              const mm = new THREE.Matrix4().compose(new THREE.Vector3(t - group.position.x, 0.03, wz - group.position.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(1, 1, 1));
              dashes.push(mm);
            }
          }
        }
        const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashes.length);
        dashes.forEach((mm, i) => dashMesh.setMatrixAt(i, mm));
        dashMesh.instanceMatrix.needsUpdate = true;
        group.add(dashMesh);

        // --- street lights at the chunk's intersections
        const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7, 6);
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2f3d, roughness: 0.8 });
        const bulbGeo = new THREE.SphereGeometry(0.42, 8, 8);
        const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false });
        const polePositions: { x: number; z: number }[] = [];
        for (let a = 0; a <= 2; a++) {
          for (let b = 0; b <= 2; b++) {
            const ix = -CITY_HALF + ci * CHUNK + a * BLOCK;
            const iz = -CITY_HALF + cj * CHUNK + b * BLOCK;
            if (ix >= -CITY_HALF && ix <= CITY_HALF && iz >= -CITY_HALF && iz <= CITY_HALF) polePositions.push({ x: ix + ROAD_HALF + 0.6, z: iz + ROAD_HALF + 0.6 });
          }
        }
        const poles = new THREE.InstancedMesh(poleGeo, poleMat, polePositions.length);
        const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, polePositions.length);
        polePositions.forEach((p, i) => {
          const lx = p.x - group.position.x;
          const lz = p.z - group.position.z;
          poles.setMatrixAt(i, new THREE.Matrix4().makeTranslation(lx, 3.5, lz));
          bulbs.setMatrixAt(i, new THREE.Matrix4().makeTranslation(lx, 7.1, lz));
        });
        poles.instanceMatrix.needsUpdate = true;
        bulbs.instanceMatrix.needsUpdate = true;
        group.add(poles, bulbs);

        this.group.add(group);
        this.chunks.push(chunk);
      }
    }
    void body;
  }

  /** Enable or disable chunks around the player: visual + physics streaming. */
  update(playerPos: THREE.Vector3): void {
    for (const chunk of this.chunks) {
      const cx = chunk.group.position.x + CHUNK / 2;
      const cz = chunk.group.position.z + CHUNK / 2;
      const dist = Math.hypot(playerPos.x - cx, playerPos.z - cz);
      const want = dist < this.activeRadius;
      if (want === chunk.active) continue;
      chunk.active = want;
      chunk.group.visible = want;
      for (const c of chunk.colliders) {
        if (want) {
          if (!c.col) c.col = this.world.createCollider(c.desc);
        } else if (c.col) {
          this.world.removeCollider(c.col, true);
          c.col = null;
        }
      }
    }
  }

  /** Spawn a random point on a road lane. */
  randomRoadPoint(rng: () => number, lane = 3): { x: number; z: number; dx: number; dz: number } {
    const road = this.roads[Math.floor(rng() * this.roads.length)];
    const t = rng();
    const x = road.x1 + (road.x2 - road.x1) * t;
    const z = road.z1 + (road.z2 - road.z1) * t;
    const len = Math.hypot(road.x2 - road.x1, road.z2 - road.z1) || 1;
    const dx = (road.x2 - road.x1) / len;
    const dz = (road.z2 - road.z1) / len;
    // offset sideways to the right-hand lane
    return { x: x + dz * lane, z: z - dx * lane, dx, dz };
  }

  /** Sidewalk line for pedestrians: road line offset by 8 m. */
  randomSidewalkPoint(rng: () => number): { x: number; z: number; dx: number; dz: number } {
    const road = this.roads[Math.floor(rng() * this.roads.length)];
    const t = rng();
    const x = road.x1 + (road.x2 - road.x1) * t;
    const z = road.z1 + (road.z2 - road.z1) * t;
    const len = Math.hypot(road.x2 - road.x1, road.z2 - road.z1) || 1;
    const dx = (road.x2 - road.x1) / len;
    const dz = (road.z2 - road.z1) / len;
    const side = rng() < 0.5 ? 1 : -1;
    return { x: x + dz * 8 * side, z: z - dx * 8 * side, dx: dx * side, dz: dz * side };
  }

  districtAt(x: number, z: number): DistrictDef {
    return districtAt(x, z);
  }
}
