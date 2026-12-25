/**
 * Performance monitoring + adaptive quality.
 * - rolling FPS / frame-time stats
 * - a debug overlay (F3)
 * - automatic resolution scaling when the frame rate drops below target
 */
import * as THREE from 'three';

export interface PerfStats {
  fps: number;
  ms: number;
  calls: number;
  tris: number;
  bodies: number;
  chunks: number;
  npcs: number;
  scale: number;
}

export class PerfMonitor {
  fps = 60;
  ms = 16.6;
  scale = 1;

  private acc = 0;
  private frames = 0;
  private lowTime = 0;
  private highTime = 0;
  private overlay: HTMLElement | null = null;
  private overlayTimer = 0;
  visible = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly basePixelRatio: () => number,
    private readonly targetFps = 60,
  ) {
    this.overlay = document.getElementById('perf');
    window.addEventListener('keydown', (e) => {
      if (e.code === 'F3') { e.preventDefault(); this.visible = !this.visible; this.overlay?.classList.toggle('on', this.visible); }
    });
  }

  /** Call once per frame with the real frame delta (seconds). */
  update(dt: number): void {
    this.acc += dt;
    this.frames++;
    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc;
      this.ms = (this.acc / this.frames) * 1000;
      this.acc = 0;
      this.frames = 0;
    }

    /* adaptive resolution: drop when below 90% of target, recover when comfortably above */
    if (this.fps < this.targetFps * 0.9) { this.lowTime += dt; this.highTime = 0; }
    else if (this.fps > this.targetFps * 0.97) { this.highTime += dt; this.lowTime = 0; }
    else { this.lowTime = 0; this.highTime = 0; }

    if (this.lowTime > 1.5 && this.scale > 0.6) {
      this.scale = Math.max(0.6, this.scale - 0.1);
      this.applyScale();
      this.lowTime = 0;
    } else if (this.highTime > 3 && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.05);
      this.applyScale();
      this.highTime = 0;
    }

    this.overlayTimer += dt;
    if (this.visible && this.overlay && this.overlayTimer > 0.25) {
      this.overlayTimer = 0;
      const info = this.renderer.info;
      this.overlay.textContent =
        `${this.fps.toFixed(0)} fps · ${this.ms.toFixed(1)} ms\n` +
        `draw calls ${info.render.calls} · tris ${info.render.triangles}\n` +
        `scale ${this.scale.toFixed(2)} · geometries ${info.memory.geometries} · textures ${info.memory.textures}`;
    }
  }

  private applyScale(): void {
    this.renderer.setPixelRatio(this.basePixelRatio() * this.scale);
  }

  /** Re-apply the base pixel ratio (when the user changes the graphics preset). */
  resetScale(): void {
    this.scale = 1;
    this.applyScale();
  }
}

/** Generic object pool — reused chunk groups, debris, etc. */
export class ObjectPool<T> {
  private free: T[] = [];
  constructor(private readonly create: () => T, private readonly reset: (o: T) => void) {}
  acquire(): T {
    const o = this.free.pop();
    if (o) { this.reset(o); return o; }
    return this.create();
  }
  release(o: T): void { this.free.push(o); }
  get size(): number { return this.free.length; }
}
