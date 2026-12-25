/**
 * HUD: money / objective panels, minimap, speedometer, prompts and toasts.
 */
import * as THREE from 'three';
import { CITY } from '../config';

export interface MinimapInput {
  player: { x: number; z: number; yaw: number };
  marker: { x: number; z: number } | null;
  waypoint: { x: number; z: number } | null;
  checkpoints?: Array<{ x: number; z: number }>;
  police?: Array<{ x: number; z: number }>;
  missionTarget?: { x: number; z: number } | null;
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

    const s = w / 280;                       // 280 m across the minimap
    const roadPx = (CITY.cell - CITY.block) * s;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(input.player.yaw - Math.PI);   // forward is always "up"
    ctx.translate(-input.player.x * s, -input.player.z * s);

    ctx.fillStyle = '#232c38';
    for (const r of CITY.roadCenters) {
      ctx.fillRect(r * s - roadPx / 2, -2000, roadPx, 4000);
      ctx.fillRect(-2000, r * s - roadPx / 2, 4000, roadPx);
    }
    ctx.fillStyle = '#151d28';
    for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
      for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
        ctx.fillRect((bi * CITY.cell - CITY.block / 2) * s, (bj * CITY.cell - CITY.block / 2) * s,
          CITY.block * s, CITY.block * s);
      }
    }

    if (input.checkpoints) {
      ctx.fillStyle = '#ffd24d';
      for (const c of input.checkpoints) {
        ctx.beginPath(); ctx.arc(c.x * s, c.z * s, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (input.missionTarget) {
      ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(input.missionTarget.x * s, input.missionTarget.z * s, 6, 0, Math.PI * 2); ctx.stroke();
    }
    if (input.marker) {
      ctx.fillStyle = '#5ff0a8';
      ctx.beginPath(); ctx.arc(input.marker.x * s, input.marker.z * s, 3, 0, Math.PI * 2); ctx.fill();
    }
    if (input.waypoint) {
      ctx.fillStyle = '#5fe3f5';
      ctx.beginPath(); ctx.arc(input.waypoint.x * s, input.waypoint.z * s, 2, 0, Math.PI * 2); ctx.fill();
    }
    if (input.police) {
      for (const p of input.police) {
        ctx.fillStyle = '#ff4d4d';
        ctx.beginPath(); ctx.arc(p.x * s, p.z * s, 3, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5fa8ff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x * s, p.z * s, 5, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();

    /* player arrow — always centred, always pointing up */
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.fillStyle = '#5fe3f5';
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(5.5, 6.5); ctx.lineTo(0, 3.5); ctx.lineTo(-5.5, 6.5);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(159,176,194,.85)';
    ctx.font = '600 9px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', w / 2, 12);
  }

  /** Full-screen overhead map (M). */
  drawBigMap(canvas: HTMLCanvasElement, input: MinimapInput): void {
    const ctx = canvas.getContext('2d')!;
    const w = canvas.width, h = canvas.height;
    const s = w / (2 * (CITY.radius + 30));
    const m = (v: number) => (v + CITY.radius + 30) * s;

    ctx.fillStyle = '#0a0f16'; ctx.fillRect(0, 0, w, h);

    const roadPx = (CITY.cell - CITY.block) * s;
    ctx.fillStyle = '#232c38';
    for (const r of CITY.roadCenters) {
      ctx.fillRect(m(r) - roadPx / 2, 0, roadPx, h);
      ctx.fillRect(0, m(r) - roadPx / 2, w, roadPx);
    }
    ctx.fillStyle = '#151d28';
    for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
      for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
        ctx.fillRect(m(bi * CITY.cell - CITY.block / 2), m(bj * CITY.cell - CITY.block / 2),
          CITY.block * s, CITY.block * s);
      }
    }
    if (input.checkpoints) {
      ctx.fillStyle = '#ffd24d';
      for (const c of input.checkpoints) { ctx.beginPath(); ctx.arc(m(c.x), m(c.z), 4, 0, Math.PI * 2); ctx.fill(); }
    }
    if (input.missionTarget) {
      ctx.strokeStyle = '#ffd24d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m(input.missionTarget.x), m(input.missionTarget.z), 8, 0, Math.PI * 2); ctx.stroke();
    }
    if (input.marker) {
      ctx.fillStyle = '#5ff0a8';
      ctx.beginPath(); ctx.arc(m(input.marker.x), m(input.marker.z), 4, 0, Math.PI * 2); ctx.fill();
    }
    if (input.police) {
      for (const p of input.police) { ctx.fillStyle = '#ff4d4d'; ctx.beginPath(); ctx.arc(m(p.x), m(p.z), 4, 0, Math.PI * 2); ctx.fill(); }
    }
    /* player */
    ctx.fillStyle = '#5fe3f5';
    ctx.beginPath(); ctx.arc(m(input.player.x), m(input.player.z), 5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5fe3f5'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m(input.player.x), m(input.player.z));
    ctx.lineTo(m(input.player.x) + Math.sin(input.player.yaw) * 14, m(input.player.z) + Math.cos(input.player.yaw) * 14);
    ctx.stroke();
  }

  setHealth(h: number): void {
    const el = document.getElementById('healthFill');
    if (el) el.style.width = Math.max(0, Math.min(100, h)) + '%';
  }

  setWanted(stars: number): void {
    const el = document.getElementById('stars');
    if (!el) return;
    let html = '';
    for (let i = 1; i <= 5; i++) html += i <= stars ? '<b>★</b>' : '★';
    el.innerHTML = html;
  }

  missionBanner(title: string | null, time: number | null): void {
    const el = document.getElementById('missionBanner');
    if (!el) return;
    if (!title) { el.classList.remove('on'); return; }
    el.classList.add('on');
    const t = document.getElementById('mTitle'); const tm = document.getElementById('mTimer');
    if (t) t.textContent = title;
    if (tm) tm.textContent = time !== null ? Math.ceil(time) + 's' : '';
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
