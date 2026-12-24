/**
 * Day/night cycle + weather (clear / cloudy / rain / fog) with smooth transitions.
 */
import * as THREE from 'three';
import { DAY_LENGTH_SECONDS } from '../config';
import type { WeatherType } from '../config';

const SKY_DAY = new THREE.Color(0x8fb4d6);
const SKY_NIGHT = new THREE.Color(0x0a1018);
const SKY_CLOUDY = new THREE.Color(0x6f7c8c);

export class SkySystem {
  timeOfDay = 0.32;        // 0..1
  weather: WeatherType = 'clear';
  private wetness = 0;      // 0..1 — wet roads / rain intensity
  private cloud = 0;

  private rain: THREE.Points | null = null;
  private rainPos: Float32Array | null = null;
  private rainCount = 1400;

  private stars: THREE.Points | null = null;
  private bgCanvas: HTMLCanvasElement | null = null;
  private bgTexture: THREE.CanvasTexture | null = null;
  private bgLastDay = -1;
  private bgLastCloud = -1;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly sun: THREE.DirectionalLight,
    private readonly hemi: THREE.HemisphereLight,
    private readonly buildingMats: THREE.MeshStandardMaterial[],
    private readonly lampBulbMat: THREE.MeshStandardMaterial,
  ) {
    this.buildRain();
    this.buildStars();
    this.buildBackground();
  }

  private buildStars(): void {
    const n = 900;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const r = 700 + Math.random() * 400;
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = Math.abs(r * Math.cos(ph)) * 0.8 + 60;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xcfe4ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    this.stars = new THREE.Points(geo, mat);
    this.stars.frustumCulled = false;
    this.scene.add(this.stars);
  }

  private buildBackground(): void {
    const c = document.createElement('canvas');
    c.width = 2; c.height = 64;
    this.bgCanvas = c;
    this.bgTexture = new THREE.CanvasTexture(c);
    this.bgTexture.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = this.bgTexture;
  }

  /** Vertical sky gradient, redrawn only when the sky colour actually shifts. */
  private paintBackground(dayAmt: number, cloud: number): void {
    if (!this.bgCanvas || !this.bgTexture) return;
    if (Math.abs(dayAmt - this.bgLastDay) < 0.01 && Math.abs(cloud - this.bgLastCloud) < 0.01) return;
    this.bgLastDay = dayAmt; this.bgLastCloud = cloud;

    const top = SKY_NIGHT.clone().lerp(SKY_DAY, dayAmt).lerp(SKY_CLOUDY, cloud * 0.4);
    const horizon = top.clone().lerp(new THREE.Color(0xffffff), 0.28 * (1 - cloud * 0.5));

    const ctx = this.bgCanvas.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#' + top.getHexString());
    g.addColorStop(0.72, '#' + horizon.getHexString());
    g.addColorStop(1, '#' + horizon.getHexString());
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 64);
    this.bgTexture.needsUpdate = true;
  }

  private buildRain(): void {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 45;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0x9fc4e8, size: 0.22, transparent: true, opacity: 0.0, depthWrite: false });
    this.rain = new THREE.Points(geo, mat);
    this.rain.frustumCulled = false;
    this.scene.add(this.rain);
    this.rainPos = pos;
  }

  setWeather(w: WeatherType): void { this.weather = w; }

  update(dt: number, cameraPos: THREE.Vector3): void {
    this.timeOfDay = (this.timeOfDay + dt / DAY_LENGTH_SECONDS) % 1;

    // smooth weather targets
    const targetWet = this.weather === 'rain' ? 1 : 0;
    const targetCloud = this.weather === 'cloudy' ? 1 : this.weather === 'rain' ? 0.9 : this.weather === 'fog' ? 0.7 : 0;
    this.wetness += (targetWet - this.wetness) * Math.min(1, dt * 0.6);
    this.cloud += (targetCloud - this.cloud) * Math.min(1, dt * 0.6);

    const elev = Math.sin(this.timeOfDay * Math.PI * 2 - Math.PI / 2);
    const dayAmt = Math.max(0, Math.min(1, elev * 2 + 0.55)) * (1 - this.cloud * 0.45);

    const sky = SKY_NIGHT.clone().lerp(SKY_DAY, dayAmt).lerp(SKY_CLOUDY, this.cloud * 0.35);
    this.paintBackground(dayAmt, this.cloud);
    if (this.scene.fog) (this.scene.fog as THREE.Fog).color.copy(sky);

    if (this.stars) {
      (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - dayAmt * 1.4) * (1 - this.cloud * 0.6);
    }

    this.sun.intensity = (0.15 + dayAmt * 2.3) * (1 - this.cloud * 0.5);
    this.hemi.intensity = 0.35 + dayAmt * 0.95;

    const night = 1 - dayAmt;
    for (const m of this.buildingMats) m.emissiveIntensity = night * 1.1;
    this.lampBulbMat.emissiveIntensity = night * 2.2;

    // rain particles follow the camera
    if (this.rain && this.rainPos) {
      const mat = this.rain.material as THREE.PointsMaterial;
      mat.opacity = this.wetness * 0.85;
      this.rain.position.set(cameraPos.x, 0, cameraPos.z);
      if (this.wetness > 0.02) {
        for (let i = 0; i < this.rainCount; i++) {
          this.rainPos[i * 3 + 1] -= dt * 38;
          if (this.rainPos[i * 3 + 1] < 0) this.rainPos[i * 3 + 1] = 45;
        }
        (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  }

  get wetnessLevel(): number { return this.wetness; }
  get nightFactor(): number {
    const elev = Math.sin(this.timeOfDay * Math.PI * 2 - Math.PI / 2);
    return 1 - Math.max(0, Math.min(1, elev * 2 + 0.55));
  }
}
