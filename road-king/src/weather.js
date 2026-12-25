import * as THREE from 'three';

const WEATHER_DEF = {
  clear: { fog: 0.00016, rain: 0, snow: 0, cloud: 0.15, wet: 0, sun: 1.0, wind: 0.2, speed: 1.0 },
  cloudy: { fog: 0.00022, rain: 0, snow: 0, cloud: 0.55, wet: 0, sun: 0.75, wind: 0.4, speed: 1.0 },
  overcast: { fog: 0.0003, rain: 0, snow: 0, cloud: 0.9, wet: 0, sun: 0.45, wind: 0.5, speed: 0.95 },
  rain: { fog: 0.00042, rain: 0.5, snow: 0, cloud: 0.95, wet: 0.8, sun: 0.3, wind: 0.7, speed: 0.88 },
  heavyrain: { fog: 0.0006, rain: 1.0, snow: 0, cloud: 1.0, wet: 1.0, sun: 0.2, wind: 1.0, speed: 0.8 },
  fog: { fog: 0.0011, rain: 0, snow: 0, cloud: 0.8, wet: 0.3, sun: 0.35, wind: 0.1, speed: 0.85 },
  thunderstorm: { fog: 0.00065, rain: 1.0, snow: 0, cloud: 1.0, wet: 1.0, sun: 0.15, wind: 1.0, speed: 0.78, lightning: true },
  snow: { fog: 0.0005, rain: 0, snow: 0.9, cloud: 0.9, wet: 0.5, sun: 0.4, wind: 0.6, speed: 0.7 },
};

function makeCloudTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 26; i++) {
    const x = 40 + Math.random() * 176;
    const y = 40 + Math.random() * 48;
    const r = 18 + Math.random() * 34;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.5)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  return new THREE.CanvasTexture(c);
}

export class WeatherSystem {
  constructor(scene, camera, renderer) {
    this.scene = scene;
    this.camera = camera;
    this.renderer = renderer;
    this.type = 'clear';
    this.hour = 10;
    this.timeScale = 1; // game minutes per real second (1 game hour = 60 s, 1 day = 24 min)
    this.surface = 'dry';
    this.wetness = 0;
    this.def = WEATHER_DEF.clear;
    this.speedFactor = 1;

    // ---- lights ----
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

    // ---- sky dome (shader gradient + sun disc) ----
    this.skyUniforms = {
      topColor: { value: new THREE.Color(0x3f7fd0) },
      bottomColor: { value: new THREE.Color(0xbcd8ee) },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color(0xfff0c0) },
      sunIntensity: { value: 1 },
    };
    const skyGeo = new THREE.SphereGeometry(6000, 32, 16);
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float sunIntensity;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos - cameraPosition);
          float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(bottomColor, topColor, pow(h, 0.75));
          float sd = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sd, 350.0) * 4.0 * sunIntensity;
          col += sunColor * pow(sd, 14.0) * 0.4 * sunIntensity;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    scene.add(this.skyDome);

    // ---- stars ----
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(1400 * 3);
    for (let i = 0; i < 1400; i++) {
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(Math.random());
      const r = 5200;
      starPos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
      starPos[i * 3 + 1] = Math.cos(ph) * r;
      starPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 22, transparent: true, opacity: 0, depthWrite: false, fog: false, sizeAttenuation: true }));
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // ---- clouds ----
    this.cloudTex = makeCloudTexture();
    this.clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({ map: this.cloudTex, transparent: true, opacity: 0.5, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.cloudMat = cloudMat;
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1400, 620), cloudMat);
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = Math.random() * Math.PI * 2;
      m.position.set((Math.random() - 0.5) * 6000, 620 + Math.random() * 260, (Math.random() - 0.5) * 6000);
      m.renderOrder = -5;
      m.frustumCulled = false;
      scene.add(m);
      this.clouds.push(m);
    }

    // ---- rain ----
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

    this.snow = new THREE.Points(rgeo.clone(), new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, transparent: true, opacity: 0.85, depthWrite: false }));
    this.snow.frustumCulled = false;
    this.snow.visible = false;
    scene.add(this.snow);

    this.flash = 0;
    this.lightningTimer = 0;
    this._colA = new THREE.Color();
    this._colB = new THREE.Color();
    this.isNight = false;

    // ---- environment map for PBR reflections ----
    this.envRT = null;
    this.envTimer = 0;
    this.pmrem = null;
  }

  setWeather(type) {
    if (!WEATHER_DEF[type]) type = 'clear';
    this.type = type;
    this.def = WEATHER_DEF[type];
    this.envTimer = 0;
  }

  setTime(hour) {
    this.hour = ((hour % 24) + 24) % 24;
  }

  /** build/refresh the IBL environment from the current sky */
  refreshEnvironment() {
    if (!this.renderer) return;
    try {
      if (!this.pmrem) this.pmrem = new THREE.PMREMGenerator(this.renderer);
      const envScene = new THREE.Scene();
      const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), this.skyDome.material);
      envScene.add(dome);
      const rt = this.pmrem.fromScene(envScene, 0.04);
      if (this.envRT) this.envRT.dispose();
      this.envRT = rt;
      this.scene.environment = rt.texture;
    } catch (e) {
      console.warn('env map failed', e);
    }
  }

  update(dt, targetPos) {
    this.hour = (this.hour + dt * this.timeScale / 60) % 24;
    const def = this.def || WEATHER_DEF.clear;

    const sunAngle = ((this.hour - 6) / 12) * Math.PI;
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

    // sky colours
    const skyDay = new THREE.Color(0x4f8fd8);
    const skyDusk = new THREE.Color(0xf08a4b);
    const skyNight = new THREE.Color(0x050914);
    const sky = this._colA.copy(skyNight).lerp(skyDay, day);
    sky.lerp(skyDusk, dusk * 0.6 * day);
    if (def.cloud > 0.5) sky.lerp(new THREE.Color(0x6b7480), (def.cloud - 0.5) * 0.9);
    this.scene.background = sky;

    const horizon = this._colB.copy(sky).lerp(new THREE.Color(0xcfd9e2), 0.35 * day + 0.1);
    this.skyUniforms.topColor.value.copy(sky);
    this.skyUniforms.bottomColor.value.copy(horizon);
    this.skyUniforms.sunDir.value.set(sunX, sunY, sunZ).normalize();
    this.skyUniforms.sunColor.value.copy(this.sun.color);
    this.skyUniforms.sunIntensity.value = isNight ? 0 : day * (1 - def.cloud * 0.6);

    this.fog.color.copy(sky).lerp(new THREE.Color(0xa8b4c0), def.cloud * 0.4);
    this.fog.density = def.fog;

    // stars, clouds
    this.stars.position.copy(this.camera.position);
    this.stars.material.opacity = THREE.MathUtils.clamp(1 - day * 3.2, 0, 1) * (1 - def.cloud * 0.7);
    this.cloudMat.opacity = 0.08 + def.cloud * 0.55;
    for (const c of this.clouds) {
      c.position.x += dt * 12 * (0.4 + def.wind);
      if (c.position.x > targetPos.x + 3200) c.position.x = targetPos.x - 3200;
      c.position.z += ((targetPos.z - c.position.z) * 0.02);
      c.position.y = 620 + 260 * 0.5;
      c.visible = def.cloud > 0.05;
    }
    this.skyDome.position.copy(this.camera.position);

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

    this.speedFactor = def.speed ?? 1;
    this.isNight = isNight;

    // refresh the environment map periodically (sun moves, weather changes)
    this.envTimer += dt;
    if (this.envTimer > 45) {
      this.envTimer = 0;
      this.refreshEnvironment();
    }
  }
}
