/**
 * Spatial chunk streaming for static colliders (buildings, props).
 * Loads everything inside `activeRadiusChunks`, unloads beyond
 * `unloadRadiusChunks` (hysteresis) and builds a bounded number per frame.
 */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import type { ColliderDesc, RigidBody, World } from '@dimforge/rapier3d-compat';
import { PHYS } from '../config';

export interface ChunkContent {
  object: THREE.Object3D;
  colliders: ColliderDesc[];
}

export interface ChunkSource {
  build(cx: number, cz: number): ChunkContent | null;
}

interface LoadedChunk { cx: number; cz: number; body: RigidBody; object: THREE.Object3D; }

export class ChunkStreamer {
  readonly stats = { loadedChunks: 0, pendingBuilds: 0, loadedThisFrame: 0, unloadedThisFrame: 0 };

  private readonly loaded = new Map<string, LoadedChunk>();
  private readonly empty = new Set<string>();
  private queue: Array<{ cx: number; cz: number; key: string; d: number }> = [];
  private lastCx = Number.NaN;
  private lastCz = Number.NaN;

  constructor(
    private readonly world: World,
    private readonly scene: THREE.Scene,
    private readonly source: ChunkSource,
    private readonly R: typeof RAPIER = RAPIER,
  ) {}

  update(playerPos: THREE.Vector3): void {
    const size = PHYS.chunkSize;
    const cx = Math.floor(playerPos.x / size);
    const cz = Math.floor(playerPos.z / size);
    if (cx === this.lastCx && cz === this.lastCz) return;
    this.lastCx = cx;
    this.lastCz = cz;

    for (const [key, rec] of this.loaded) {
      const d = Math.max(Math.abs(rec.cx - cx), Math.abs(rec.cz - cz));
      if (d > PHYS.unloadRadiusChunks) this.unloadChunk(key);
    }
    for (const key of this.empty) {
      const [kx, kz] = key.split(':').map(Number);
      if (Math.max(Math.abs(kx - cx), Math.abs(kz - cz)) > PHYS.unloadRadiusChunks) this.empty.delete(key);
    }

    const r = PHYS.activeRadiusChunks;
    this.queue.length = 0;
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const ncx = cx + dx, ncz = cz + dz, key = ncx + ':' + ncz;
        if (this.loaded.has(key) || this.empty.has(key)) continue;
        this.queue.push({ cx: ncx, cz: ncz, key, d: dx * dx + dz * dz });
      }
    }
    this.queue.sort((a, b) => a.d - b.d);
    this.stats.pendingBuilds = this.queue.length;
    this.stats.loadedChunks = this.loaded.size;
  }

  flush(): void {
    let budget = PHYS.chunkBuildsPerFrame;
    this.stats.loadedThisFrame = 0;
    while (budget-- > 0 && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.buildChunk(job.cx, job.cz, job.key);
    }
    this.stats.pendingBuilds = this.queue.length;
    this.stats.loadedChunks = this.loaded.size;
  }

  private buildChunk(cx: number, cz: number, key: string): void {
    const content = this.source.build(cx, cz);
    if (!content) { this.empty.add(key); return; }
    const body = this.world.createRigidBody(this.R.RigidBodyDesc.fixed());
    for (const cd of content.colliders) this.world.createCollider(cd, body);
    this.scene.add(content.object);
    this.loaded.set(key, { cx, cz, body, object: content.object });
    this.stats.loadedThisFrame++;
  }

  private unloadChunk(key: string): void {
    const rec = this.loaded.get(key);
    if (!rec) return;
    this.world.removeRigidBody(rec.body);
    this.scene.remove(rec.object);
    this.loaded.delete(key);
    this.stats.unloadedThisFrame++;
    this.stats.loadedChunks = this.loaded.size;
  }

  dispose(): void {
    for (const key of Array.from(this.loaded.keys())) this.unloadChunk(key);
    this.empty.clear();
    this.queue.length = 0;
  }
}
