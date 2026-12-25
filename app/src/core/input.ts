/**
 * Keyboard + mouse input: WASD state, pointer-lock mouse look, click-to-world.
 */
export class Input {
  keys: Record<string, boolean> = {};
  locked = false;
  mouseDown = false;
  camYaw = 0;
  camPitch = 0.26;
  sensitivity = 1;

  private canvas: HTMLCanvasElement;
  private dragging = false;
  private dragMoved = 0;
  private lastX = 0;
  private lastY = 0;

  onWorldClick: ((clientX: number, clientY: number) => void) | null = null;
  onHover: ((clientX: number, clientY: number) => void) | null = null;
  onLockChange: ((locked: boolean) => void) | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    document.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.camYaw -= e.movementX * 0.0022 * this.sensitivity;
      this.camPitch = Math.max(-0.25, Math.min(0.85, this.camPitch + e.movementY * 0.0018 * this.sensitivity));
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      this.onLockChange?.(this.locked);
    });

    canvas.addEventListener('pointerdown', (e) => {
      this.mouseDown = true;
      this.dragging = true; this.dragMoved = 0; this.lastX = e.clientX; this.lastY = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (this.locked) return;
      if (this.dragging) {
        const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY;
        this.dragMoved += Math.abs(dx) + Math.abs(dy);
        this.lastX = e.clientX; this.lastY = e.clientY;
        this.camYaw -= dx * 0.004 * this.sensitivity;
        this.camPitch = Math.max(-0.25, Math.min(0.85, this.camPitch + dy * 0.003 * this.sensitivity));
        return;
      }
      this.onHover?.(e.clientX, e.clientY);
    });

    canvas.addEventListener('pointerup', (e) => {
      this.mouseDown = false;
      this.dragging = false;
      if (this.dragMoved >= 6) return;
      if (this.locked) this.onWorldClick?.(window.innerWidth / 2, window.innerHeight / 2);
      else if ((e as PointerEvent).pointerType === 'touch') this.onWorldClick?.(e.clientX, e.clientY);
      else if (canvas.requestPointerLock) canvas.requestPointerLock();
    });
  }

  requestLock(): void { if (this.canvas.requestPointerLock) this.canvas.requestPointerLock(); }
}
