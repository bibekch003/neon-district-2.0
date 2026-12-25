import * as THREE from 'three';

const WEATHER_DEF = {
  clear: { fog: 0.00016, rain: 0, snow: 0, cloud: 0.1, wet: 0, sun: 1.0, wind: 0.2 },
  cloudy: { fog: 0.00022, rain: 0, snow: 0, cloud: 0.55, wet: 0, sun: 0.75, wind: 0.4 },
  overcast: { fog: 0.0003, rain: 0, snow: 0, cloud: 0.9, wet: 0, sun: 0.45, wind: 0.5 },
  rain: { fog: 0.00042, rain: 0.5, snow: 0, cloud: 0.95, wet: 0.8, sun: 0.3, wind: 0.7 },
  heavyrain: { fog: 0.0006, rain: 1.0, snow: 0, cloud: 1.0, wet: 1.0, sun: 0.2, wind: 1.0 },
  fog: { fog: 0.0011, rain: 0, snow: 0, cloud: 0.8, wet: 0.3, sun: 0.35, wind: 0.1 },
  thunderstorm: { fog: 0.00065, rain: 1.0, snow: 0, cloud: 1.0, wet: 1.0, sun: 0.15, wind: 1.0, lightning: true },
  snow: { fog: 0.0005, rain: 0, snow: 0.9, cloud: 0.9, wet: 0.5, sun: 0.4, wind: 0.6 },
};

export class WeatherSystem {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.type = 'clear';
    this.hour = 10;
    this.timeScale = 1; // game minutes per real second (1 game hour = 60 real seconds, 1 day = 24 min)
    this.dayLengthSec = 1440 / this.timeScale;

    // lights
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 400;
    const s = 90;
    this.sun.shadow.camera.left = -s;
    this.sun.shadow.camera.right = s;
    this.sun.shadow.camera.top = s;
    this.sun.shadow.camera.bottom = -s;
    this.sun.shadow.bias = -0.0008;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x2b2b22, 0.9);
    scene.add(this.hemi);

    this.fog = new THREE.FogExp2(0x9fc4e0, 0.0002);
    scene.fog = this.fog;

    // rain
    this.rainCount = 6000;
    const rgeo = new THREE.BufferGeometry();
    const rpos = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      rpos[i * 3] = (Math.random() - 0.5) * 120;
      rpos[i * 3 + 1] = Math.random() * 60;
      rpos[i * 3 + 2] = (Math.random() - 0.5) * 120;
    }
    rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
    this.rain = new THREE.Points(rgeo, new THREE.PointsMaterial({ color: 0xaaccee, size: 0.16, transparent: true, opacity: 0.55, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);

    // snow
    this.snow = new THREE.Points(rgeo.clone(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, transparent: true, opacity: 0.85, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    scene.add(this.snow);

    this.flash = 0;
    this.lightningTimer = 0;
    this._colA = new THREE.Color();
    this._colB = new THREE.Color();
    this.surface = 'dry';
    this.wetness = 0;
  }

  setWeather(type) {
    if (!WEATHER_DEF[type]) type = 'clear';
    this.type = type;
    this.def = WEATHER_DEF[type];
  }

  setTime(hour) {
    this.hour = ((hour % 24) + 24) % 24;
  }

  update(dt, targetPos) {
    this.hour = (this.hour + dt * this.timeScale / 60) % 24;
    const def = this.def || WEATHER_DEF.clear;

    // sun elevation: sunrise 6, noon 12, sunset 18
    const sunAngle = ((this.hour - 6) / 12) * Math.PI; // 0 at 6:00, PI at 18:00
    const elev = Math.sin(sunAngle);
    const day = THREE.MathUtils.clamp(elev * 1.4 + 0.15, 0, 1);
    const sunX = Math.cos(sunAngle) * 160;
    const sunY = Math.max(-40, Math.sin(sunAngle) * 160);
    const sunZ = 40;

    this.sun.position.set(targetPos.x + sunX, targetPos.y + sunY + 40, targetPos.z + sunZ);
    this.sun.target.position.set(targetPos.x, targetPos.y, targetPos.z);
    this.sun.target.updateMatrixWorld();

    const isNight = elev < 0.02;
    const sunColorDay = new THREE.Color(0xfff4dd);
    const sunColorDusk = new THREE.Color(0xff8a3c);
    const dusk = 1 - THREE.MathUtils.clamp(Math.abs(elev) * 5, 0, 1);
    this.sun.color.copy(sunColorDay).lerp(sunColorDusk, dusk * 0.85);
    this.sun.intensity = (isNight ? 0.05 : 2.6 * day) * def.sun + (isNight ? 0.12 : 0);
    this.hemi.intensity = 0.18 + day * 0.85 * (0.5 + def.sun * 0.5);

    const skyDay = new THREE.Color(0x86b8e8);
    const skyDusk = new THREE.Color(0xf08a4b);
    const skyNight = new THREE.Color(0x060a18);
    const sky = this._colA.copy(skyNight).lerp(skyDay, day);
    sky.lerp(skyDusk, dusk * 0.6 * day);
    if (def.cloud > 0.5) sky.lerp(new THREE.Color(0x6b7480), (def.cloud - 0.5) * 0.9);
    this.scene.background = sky;
    this.fog.color.copy(sky).lerp(new THREE.Color(0xa8b4c0), def.cloud * 0.4);
    this.fog.density = def.fog;

    // weather particles
    this.rain.visible = def.rain > 0;
    this.snow.visible = def.snow > 0;
    const pos = this.rain.geometry.attributes.position;
    const arr = pos.array;
    const speed = 38 + def.rain * 30;
    for (let i = 0; i < this.rainCount; i++) {
      arr[i * 3 + 1] -= speed * dt;
      if (arr[i * 3 + 1] < 0) {
        arr[i * 3 + 1] = 60;
        arr[i * 3] = (Math.random() - 0.5) * 120;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 120;
      }
    }
    pos.needsUpdate = true;
    this.rain.position.set(targetPos.x, targetPos.y, targetPos.z);
    this.rain.material.opacity = 0.25 + def.rain * 0.5;
    this.snow.position.copy(this.rain.position);
    if (this.snow.visible) {
      const sp = this.snow.geometry.attributes.position;
      const sa = sp.array;
      for (let i = 0; i < this.rainCount; i++) {
        sa[i * 3 + 1] -= 4 * dt;
        sa[i * 3] += Math.sin((i + this.hour) * 0.7) * dt * 0.6;
        if (sa[i * 3 + 1] < 0) {
          sa[i * 3 + 1] = 60;
          sa[i * 3] = (Math.random() - 0.5) * 120;
          sa[i * 3 + 2] = (Math.random() - 0.5) * 120;
        }
      }
      sp.needsUpdate = true;
    }

    // lightning
    if (def.lightning) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 4 + Math.random() * 9;
        this.flash = 1;
      }
    }
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 3.5);
      this.hemi.intensity += this.flash * 3;
      this.sun.intensity += this.flash * 2;
    }

    // surface state for physics
    this.wetness += ((def.wet ?? 0) - this.wetness) * Math.min(1, dt * 0.25);
    if (def.snow > 0.3) this.surface = 'snow';
    else if (this.wetness > 0.35) this.surface = 'wet';
    else this.surface = 'dry';

    this.isNight = isNight;
  }
}
