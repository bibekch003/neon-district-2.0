import * as THREE from 'three';

export type WeatherType = 'clear' | 'rain' | 'fog' | 'cloudy';

const SKY_DAY = new THREE.Color(0x7fb2ff);
const SKY_DUSK = new THREE.Color(0xff8a5c);
const SKY_NIGHT = new THREE.Color(0x04050c);

export class Environment {
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  ambient: THREE.AmbientLight;
  rain: THREE.Points;
  private scene: THREE.Scene;
  private rainPositions: Float32Array;
  private rainVel: Float32Array;
  private weather: WeatherType = 'clear';
  private targetFog = 0.0016;
  private fogCurrent = 0.0016;
  private wetness = 0;
  time = 19.5;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.sun = new THREE.DirectionalLight(0xffffff, 1.2);
    this.sun.position.set(60, 120, 40);
    scene.add(this.sun);
    this.hemi = new THREE.HemisphereLight(0x8fb6ff, 0x0a0c12, 0.6);
    scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x404060, 0.4);
    scene.add(this.ambient);

    scene.fog = new THREE.FogExp2(0x05060f, this.fogCurrent);
    scene.background = new THREE.Color(0x05060f);

    const count = 1400;
    this.rainPositions = new Float32Array(count * 3);
    this.rainVel = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 80;
      this.rainPositions[i * 3 + 1] = Math.random() * 40;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 80;
      this.rainVel[i] = 18 + Math.random() * 14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.PointsMaterial({ color: 0x9fc7ff, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false });
    this.rain = new THREE.Points(geo, mat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);
  }

  setWeather(w: WeatherType): void {
    this.weather = w;
    this.targetFog = w === 'fog' ? 0.012 : w === 'rain' ? 0.0032 : w === 'cloudy' ? 0.0022 : 0.0016;
    this.rain.visible = w === 'rain';
  }

  getWeather(): WeatherType {
    return this.weather;
  }

  get isWet(): boolean {
    return this.wetness > 0.4;
  }

  update(dt: number, cameraPos: THREE.Vector3): void {
    // one game hour every 40 seconds
    this.time = (this.time + dt / 40) % 24;

    const angle = ((this.time - 6) / 12) * Math.PI;
    const elev = Math.sin(angle);
    const day = Math.max(0, elev);
    const dusk = Math.max(0, 1 - Math.abs(elev) * 3);

    const sky = new THREE.Color().copy(SKY_NIGHT).lerp(SKY_DAY, day * 0.85);
    sky.lerp(SKY_DUSK, dusk * 0.35);
    (this.scene.background as THREE.Color).copy(sky);
    const fog = this.scene.fog as THREE.FogExp2;
    fog.color.copy(sky).multiplyScalar(0.8);
    this.fogCurrent += (this.targetFog - this.fogCurrent) * Math.min(1, dt * 0.6);
    fog.density = this.fogCurrent;

    this.sun.position.set(Math.cos(angle) * 140, Math.max(4, elev * 160), 50);
    this.sun.intensity = 0.15 + day * 1.6;
    this.sun.color.setHex(dusk > 0.4 ? 0xffb07a : 0xfff2e0);
    this.hemi.intensity = 0.18 + day * 0.55;
    this.ambient.intensity = 0.22 + day * 0.25;

    // rain follows the camera and falls
    if (this.rain.visible) {
      this.rain.position.set(cameraPos.x, 0, cameraPos.z);
      const pos = this.rainPositions;
      for (let i = 0; i < this.rainVel.length; i++) {
        pos[i * 3 + 1] -= this.rainVel[i] * dt;
        if (pos[i * 3 + 1] < 0) {
          pos[i * 3 + 1] = 30 + Math.random() * 12;
          pos[i * 3] = (Math.random() - 0.5) * 80;
          pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
        }
      }
      (this.rain.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    this.wetness += ((this.weather === 'rain' ? 1 : 0) - this.wetness) * Math.min(1, dt * 0.4);
  }
}
