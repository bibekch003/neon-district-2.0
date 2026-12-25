/**
 * Visual chunk streaming: only the chunks around the player exist as meshes.
 * Geometry and materials are shared between chunks, so unloading is just
 * "remove from the scene".
 */
import * as THREE from 'three';
import { PHYS } from '../config';

export class VisualStreamer {
  private readonly loaded = new Map<string, THREE.Object3D>();
  private queue: Array<{ cx: number; cz: number; key: string; d: number }> = [];
  private lastCx = Number.NaN;
  private lastCz = Number.NaN;
  readonly stats = { loadedChunks: 0, pending: 0 };

  constructor(
    private readonly scene: THREE.Scene,
    private readonly build: (cx: number, cz: number) => THREE.Object3D | null,
    private readonly radiusChunks = 2,
    private readonly perFrame = 2,
  ) {}

  update(playerPos: THREE.Vector3): void {
    const size = PHYS.chunkSize;
    const cx = Math.floor(playerPos.x / size);
    const cz = Math.floor(playerPos.z / size);

    if (cx !== this.lastCx || cz !== this.lastCz) {
      this.lastCx = cx; this.lastCz = cz;

      for (const [key, obj] of this.loaded) {
        const [kx, kz] = key.split(':').map(Number);
        if (Math.max(Math.abs(kx - cx), Math.abs(kz - cz)) > this.radiusChunks + 1) {
          this.scene.remove(obj);
          this.loaded.delete(key);
        }
      }

      this.queue.length = 0;
      const r = this.radiusChunks;
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const ncx = cx + dx, ncz = cz + dz, key = ncx + ':' + ncz;
          if (this.loaded.has(key)) continue;
          this.queue.push({ cx: ncx, cz: ncz, key, d: dx * dx + dz * dz });
        }
      }
      this.queue.sort((a, b) => a.d - b.d);
    }

    let budget = this.perFrame;
    while (budget-- > 0 && this.queue.length) {
      const job = this.queue.shift()!;
      if (this.loaded.has(job.key)) continue;
      const obj = this.build(job.cx, job.cz);
      if (!obj) continue;
      this.scene.add(obj);
      this.loaded.set(job.key, obj);
    }

    this.stats.loadedChunks = this.loaded.size;
    this.stats.pending = this.queue.length;
  }
}
