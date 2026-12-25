/**
 * HUD: money / objective panels, minimap, speedometer, prompts and toasts.
 */
import * as THREE from 'three';
import { CITY } from '../config';

export interface MinimapInput {
  player: { x: number; z: number; yaw: number };
  marker: { x: number; z: number } | null;
  waypoint: { x: number; z: number } | null;
}

export class Hud {
  private moneyEl = document.getElementById('money')!;
  private objEl = document.getElementById('objText')!;
  private promptEl = document.getElementById('prompt')!;
  private toastEl = document.getElementById('toast')!;
  private speedoEl = document.getElementById('speedo')!;
  private speedValEl = document.getElementById('speedVal')!;
  private mini = document.getElementById('minimap') as HTMLCanvasElement;
  private mctx = this.mini.getContext('2d')!;
  private mapSpan = 2 * (CITY.radius + 20);
  private mapScale = this.mini.width / this.mapSpan;
  private toastTimer = 0;

  private w2m(v: number): number { return (v + CITY.radius + 20) * this.mapScale; }

  private clockEl = document.getElementById('clock');

  setMoney(v: number): void { this.moneyEl.textContent = '$' + v; }

  /** Wall-clock + weather readout in the HUD. */
  setClock(timeOfDay: number, weather: string): void {
    if (!this.clockEl) return;
    const totalMinutes = Math.floor(timeOfDay * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    const icon = weather === 'rain' ? '☂' : weather === 'fog' ? '≡' : weather === 'cloudy' ? '☁' : '☀';
    const text = `${hh}:${mm} ${icon}`;
    if (this.clockEl.textContent !== text) this.clockEl.textContent = text;
  }
  setObjective(text: string): void { this.objEl.textContent = text; }

  toast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('on'), 2600);
  }

  prompt(text: string | null): void {
    if (text) { this.promptEl.textContent = text; this.promptEl.classList.add('on'); }
    else this.promptEl.classList.remove('on');
  }

  speed(kmh: number | null): void {
    if (kmh === null) { this.speedoEl.classList.remove('on'); return; }
    this.speedoEl.classList.add('on');
    this.speedValEl.textContent = String(Math.round(kmh));
  }

  drawMinimap(input: MinimapInput): void {
    const ctx = this.mctx;
    const w = this.mini.width, h = this.mini.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0a0f16';
    ctx.fillRect(0, 0, w, h);

    const roadPx = (CITY.cell - CITY.block) * this.mapScale;
    ctx.fillStyle = '#232c38';
    for (const r of CITY.roadCenters) {
      ctx.fillRect(this.w2m(r) - roadPx / 2, 0, roadPx, h);
      ctx.fillRect(0, this.w2m(r) - roadPx / 2, w, roadPx);
    }
    ctx.fillStyle = '#151d28';
    for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
      for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
        ctx.fillRect(this.w2m(bi * CITY.cell - CITY.block / 2), this.w2m(bj * CITY.cell - CITY.block / 2),
          CITY.block * this.mapScale, CITY.block * this.mapScale);
      }
    }

    if (input.waypoint) {
      ctx.fillStyle = '#5fe3f5';
      ctx.beginPath();
      ctx.arc(this.w2m(input.waypoint.x), this.w2m(input.waypoint.z), 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    if (input.marker) {
      const mx = this.w2m(input.marker.x), mz = this.w2m(input.marker.z);
      ctx.fillStyle = '#5ff0a8';
      ctx.beginPath(); ctx.arc(mx, mz, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(95,240,168,.45)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(mx, mz, 4.6, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.save();
    ctx.translate(this.w2m(input.player.x), this.w2m(input.player.z));
    ctx.rotate(Math.PI - input.player.yaw);
    ctx.fillStyle = '#5fe3f5';
    ctx.beginPath();
    ctx.moveTo(0, -4.4); ctx.lineTo(3.1, 3.6); ctx.lineTo(0, 2.0); ctx.lineTo(-3.1, 3.6);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(159,176,194,.8)';
    ctx.font = '600 8px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', w / 2, 10);
  }
}

/** Small reusable marker beam used for mission objectives. */
export function makeMarker(color = 0x5ff0a8): THREE.Group {
  const grp = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.4, 0.22, 8, 28),
    new THREE.MeshBasicMaterial({ color }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.4;
  grp.add(ring);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.1, 34, 12, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }),
  );
  beam.position.y = 17;
  grp.add(beam);
  grp.visible = false;
  return grp;
}
