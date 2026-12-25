import * as THREE from 'three';
import { GAME, TRUCKS, TRAILERS, CITIES, GRAPHICS_PRESETS, ECONOMY } from './config.js';
import { World, heightAt, groundHeight } from './world.js';
import { TruckPhysics, buildTruckModel, buildTrailerModel } from './truck.js';
import { TrafficSystem } from './traffic.js';
import { WeatherSystem } from './weather.js';
import { AudioSystem } from './audio.js';
import { Career, defaultState, makeJob, generateJobMarket, cityById, newTruck, formatMoney } from './career.js';
import { UI } from './ui.js';

const MODES = ['career', 'freeroam', 'quick', 'timechallenge', 'heavycargo', 'parking', 'convoy', 'school'];

export class Game {
  constructor() {
    this.state = 'menu';
    this.clock = new THREE.Clock();
    this.career = new Career(defaultState());
    this.mode = 'career';
    this.paused = false;
    this.keys = {};
    this.camMode = 'chase';
    this.time = 0;
    this.autosaveTimer = 0;
    this.marker = null;
    this.objective = null;
    this.schoolIndex = 0;
    this.holdTimer = 0;
    this.lastWarn = '';
    this.ready = false;
    this.audio = new AudioSystem();
    this.ui = new UI(this);
    this._bindGlobal();
  }

  // -------------------------------------------------------------------------
  _bindGlobal() {
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (this.state === 'playing') this._handleKey(e);
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'KeyH') this.audio.horn(false);
    });
    window.addEventListener('resize', () => this._resize());
    window.addEventListener('blur', () => this._clearKeys());
  }

  _clearKeys() {
    this.keys = {};
  }

  _handleKey(e) {
    switch (e.code) {
      case 'Escape':
        this.togglePause();
        break;
      case 'KeyC':
        this.cycleCamera();
        break;
      case 'KeyM':
        this.ui.openPanel('map');
        break;
      case 'KeyJ':
        this.ui.openPanel('jobs');
        break;
      case 'KeyL':
        this.lightsOn = !this.lightsOn;
        break;
      case 'KeyH':
        this.audio.horn(true);
        break;
      case 'KeyE':
        this.physics.engineOn = !this.physics.engineOn;
        this.ui.toast(this.physics.engineOn ? 'Engine on' : 'Engine off');
        break;
      case 'KeyZ':
        this.indicator.left = !this.indicator.left;
        this.indicator.right = false;
        break;
      case 'KeyX':
        this.indicator.right = !this.indicator.right;
        this.indicator.left = false;
        break;
      case 'KeyV':
        this.indicator.hazard = !this.indicator.hazard;
        break;
      case 'KeyB':
        break;
    }
  }

  // -------------------------------------------------------------------------
  async boot() {
    const bar = document.getElementById('loading-bar');
    const txt = document.getElementById('loading-text');
    const step = async (pct, msg) => {
      bar.style.width = pct + '%';
      txt.textContent = msg;
      await new Promise((r) => setTimeout(r, 10));
    };
    await step(10, 'Creating renderer…');
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    document.getElementById('game').appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.2, 6000);

    await step(25, 'Generating terrain and road network…');
    this.world = new World(this.scene);

    await step(60, 'Spawning traffic and weather…');
    this.traffic = new TrafficSystem(this.scene, this.world, 90);
    this.weather = new WeatherSystem(this.scene, this.camera, this.renderer);
    this.weather.refreshEnvironment();

    await step(80, 'Loading profile…');
    const saved = Career.load();
    if (saved) this.career = new Career(saved);

    await step(95, 'Ready');
    this.ui.refreshMenu();
    document.getElementById('loading').classList.add('hidden');
    this.ready = true;
    this.clock.start();
    this._loop();
  }

  _resize() {
    if (!this.renderer) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  // -------------------------------------------------------------------------
  // Session management
  // -------------------------------------------------------------------------
  newGame() {
    this.career = new Career(defaultState());
    const s = this.career.state;
    s.trucks.push(newTruck('meridian_c3'));
    s.currentTruck = 0;
    s.discovered = ['veltora'];
    s.jobMarketCity = 'veltora';
    s.jobMarket = generateJobMarket('veltora', 8);
    this.mode = 'career';
    this._enterWorld();
    this.ui.toast('Welcome, driver. Your starter truck is in Veltora.');
    this.career.save();
  }

  continueGame() {
    const saved = Career.load();
    if (!saved) {
      this.ui.toast('No save found — start a new game');
      return;
    }
    this.career = new Career(saved);
    this.mode = 'career';
    this._enterWorld();
    if (this.career.state.activeJob) this._restoreJob();
  }

  startMode(mode) {
    if (!MODES.includes(mode)) mode = 'career';
    this.mode = mode;
    if (mode !== 'career') {
      if (!this.career.state.trucks.length) this.career.state.trucks.push(newTruck('meridian_c3'));
    }
    this._enterWorld();
    if (mode === 'quick' || mode === 'timechallenge' || mode === 'heavycargo') {
      const j = makeJob({
        from: this.career.state.lastCity || 'veltora',
        urgency: mode === 'timechallenge' ? 0.95 : 0.5,
        special: mode === 'heavycargo',
        cargoId: mode === 'heavycargo' ? 'oversize' : undefined,
        trailerId: mode === 'heavycargo' ? 'lowloader' : undefined,
        mode,
      });
      if (mode === 'timechallenge') j.deadlineHours = Math.max(1, Math.round(j.deadlineHours * 0.55));
      this.startJob(j);
    } else if (mode === 'parking') {
      this._startParkingChallenge();
    } else if (mode === 'school') {
      this._startSchool();
    } else if (mode === 'convoy') {
      this._startConvoy();
    }
  }

  _enterWorld() {
    const s = this.career.state;
    this.ui.applyGraphics(s.settings.graphics);
    this.weather.setWeather(s.weather || 'clear');
    this.weather.setTime(s.hour || 8);
    this.traffic.setDensity(s.settings.trafficDensity ?? 1);
    this._spawnPlayerTruck();
    this.state = 'playing';
    this.paused = false;
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('hud').classList.remove('hidden');
    this.ui.closeAllPanels();
    this.audio.init();
    this.audio.resume();
    this.audio.setMuted(s.settings.volume === 0);
    if (this.audio.master) this.audio.master.gain.value = s.settings.volume ?? 0.7;
    this.clock.start();
  }

  _spawnPlayerTruck() {
    const s = this.career.state;
    const rec = this.career.currentTruck() || newTruck('meridian_c3');
    if (!s.trucks.length) {
      s.trucks.push(rec);
      s.currentTruck = 0;
    }
    const spec = TRUCKS.find((t) => t.id === rec.specId) || TRUCKS[0];
    const city = cityById(s.lastCity) || CITIES[0];

    if (this.truckMesh) this.scene.remove(this.truckMesh);
    if (this.trailerMesh) this.scene.remove(this.trailerMesh);
    if (this.marker) this.scene.remove(this.marker);

    const depot = this.world.depots.find((d) => d.city === city.id) || { x: city.x, z: city.z, ex: city.x, ez: city.z };
    const startX = depot.ex;
    const startZ = depot.ez;

    this.physics = new TruckPhysics(spec, { x: startX, z: startZ, yaw: 0 });
    // restore truck state from career record
    this.physics.fuel = rec.fuel;
    this.physics.odometer = rec.odometer;
    this.physics.condition = { ...rec.condition };
    this.physics.transmission = s.settings.transmission || 'auto';
    this.physics.engineOn = true;
    this.physics.applyUpgrades(rec.upgrades);
    this.currentRec = rec;

    this.truckMesh = buildTruckModel(spec, rec.paint);
    this.scene.add(this.truckMesh);
    this.trailerMesh = null;

    // headlights
    this.headlights = [];
    for (const sx of [-0.85, 0.85]) {
      const sl = new THREE.SpotLight(0xfff2cc, 0, 90, 0.5, 0.5, 1.2);
      sl.position.set(sx, 1.2, 4.6);
      sl.target.position.set(sx * 0.5, -0.6, 30);
      this.truckMesh.add(sl);
      this.truckMesh.add(sl.target);
      this.headlights.push(sl);
    }
    this.lightsOn = this.weather.isNight;
    this.camMode = s.settings.camera || 'chase';
    this.camera.fov = s.settings.fov || 70;
    this.camera.updateProjectionMatrix();

    this._setupMirrors();
    this.indicator = { left: false, right: false, hazard: false };

    // snap the camera to the new truck immediately
    this.camera.position.set(startX - Math.sin(this.physics.yaw) * 18, groundHeight(startX, startZ) + 8, startZ - Math.cos(this.physics.yaw) * 18);
    this._updateCamera(1);

    this.audio.startEngine(spec);
    this.ui.updateHud();
  }

  _setupMirrors() {
    if (this.mirrorRT) {
      this.mirrorRT.L.dispose();
      this.mirrorRT.R.dispose();
    }
    this.mirrorRT = {
      L: new THREE.WebGLRenderTarget(256, 128),
      R: new THREE.WebGLRenderTarget(256, 128),
    };
    this.mirrorCam = {
      L: new THREE.PerspectiveCamera(38, 2, 0.5, 400),
      R: new THREE.PerspectiveCamera(38, 2, 0.5, 400),
    };
    const ud = this.truckMesh.userData;
    if (ud.mirrors && ud.mirrorGlassMat) {
      ud.mirrorGlassMat.map = this.mirrorRT.L.texture;
      ud.mirrorGlassMat.needsUpdate = true;
      // left mirror uses the left render target; right mirror gets its own material
      ud.mirrorGlassMatR = ud.mirrorGlassMat.clone();
      ud.mirrorGlassMatR.map = this.mirrorRT.R.texture;
      ud.mirrorGlassMatR.needsUpdate = true;
      if (ud.mirrors.R) ud.mirrors.R.material = ud.mirrorGlassMatR;
    }
    this.mirrorFrame = 0;
  }

  _updateMirrors() {
    if (!this.mirrorRT || !this.truckMesh.userData.mirrors) return;
    const preset = GRAPHICS_PRESETS[this.career.state.settings.graphics] || GRAPHICS_PRESETS.high;
    if (!preset.shadows && this.career.state.settings.graphics === 'low') return; // low preset: static mirror tint
    this.truckMesh.updateMatrixWorld(true);
    this.mirrorFrame++;
    if (this.mirrorFrame % 3 !== 0) return;
    const ud = this.truckMesh.userData;
    const p = this.physics;
    const fwd = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    const right = new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const v = new THREE.Vector3();
    for (const side of ['L', 'R']) {
      const pane = ud.mirrors[side];
      if (!pane) continue;
      pane.getWorldPosition(v);
      const cam = this.mirrorCam[side];
      cam.position.copy(v);
      const dir = fwd.clone().multiplyScalar(-1).add(right.clone().multiplyScalar(side === 'L' ? -0.28 : 0.28));
      cam.lookAt(v.x + dir.x * 20, v.y - 2.2, v.z + dir.z * 20);
      const wasVisible = pane.visible;
      pane.visible = false;
      this.renderer.setRenderTarget(this.mirrorRT[side]);
      this.renderer.render(this.scene, cam);
      this.renderer.setRenderTarget(null);
      pane.visible = wasVisible;
    }
  }

  _updateLights(dt, p) {
    const ud = this.truckMesh.userData;
    const lit = this.lightsOn || this.weather.isNight;
    this.headlights.forEach((h) => (h.intensity = lit ? 6 : 0));
    ud.lightMat.emissiveIntensity = lit ? 3 : 0.6;
    ud.brakeMat.emissiveIntensity = p.brake > 0.1 || this.keys.Space ? 3 : 0.15;
    ud.tailMat.emissiveIntensity = lit ? 2.5 : 0.3;
    if (ud.reverseMat) ud.reverseMat.emissiveIntensity = p.gear === -1 ? 2.5 : 0.05;
    // indicators: blink at 1.4 Hz
    const blinkOn = (this.time * 1.4) % 1 < 0.5;
    const ind = this.indicator || { left: false, right: false, hazard: false };
    const leftOn = (ind.left || ind.hazard) && blinkOn;
    const rightOn = (ind.right || ind.hazard) && blinkOn;
    if ((leftOn || rightOn) && !this._blinkPrev) this.audio.indicatorTick();
    this._blinkPrev = leftOn || rightOn;
    if (ud.amberL) ud.amberL.emissiveIntensity = leftOn ? 3.5 : 0.1;
    if (ud.amberR) ud.amberR.emissiveIntensity = rightOn ? 3.5 : 0.1;
    // wipers when it rains or snows
    const wet = (this.weather.def.rain || 0) > 0.1 || (this.weather.def.snow || 0) > 0.2;
    if (ud.wipers) {
      const ang = wet ? Math.sin(this.time * 5.5) * 0.75 : 0;
      ud.wipers.forEach((w, i) => (w.rotation.z = i === 0 ? ang : ang * 0.95));
    }
  }

  _restoreJob() {
    const job = this.career.state.activeJob;
    if (!job) return;
    const trailer = TRAILERS.find((t) => t.id === job.trailerId) || TRAILERS[0];
    const cargo = { id: job.cargoId, name: job.cargoName, fragile: job.fragile };
    this.physics.attachTrailer(trailer, cargo, job.weight);
    this._buildTrailerMesh(trailer, cargo, job.weight);
    this._setDestination(job.stops[0], job);
    this.jobProgress = { stopIndex: 0, distanceStart: job.distanceKm };
  }

  // -------------------------------------------------------------------------
  // Jobs
  // -------------------------------------------------------------------------
  startJob(job) {
    const s = this.career.state;
    if (s.activeJob) {
      this.ui.toast('Finish or cancel your current job first');
      return;
    }
    // teleport player to origin depot
    const city = cityById(job.from);
    const depot = this.world.depots.find((d) => d.city === city.id) || { x: city.x, z: city.z, ex: city.x, ez: city.z };
    this.physics.x = depot.ex;
    this.physics.z = depot.ez;
    this.physics.yaw = 0;
    this.physics.speed = 0;
    this.physics.trailerAngle = 0;
    s.lastCity = job.from;
    if (!s.discovered.includes(job.from)) s.discovered.push(job.from);

    s.activeJob = job;
    job.status = 'active';
    const trailer = TRAILERS.find((t) => t.id === job.trailerId) || TRAILERS[0];
    const cargo = { id: job.cargoId, name: job.cargoName, fragile: job.fragile };
    this.physics.attachTrailer(trailer, cargo, job.weight);
    this._buildTrailerMesh(trailer, cargo, job.weight);
    this.jobProgress = { stopIndex: 0, distanceStart: job.distanceKm };
    this._setDestination(job.stops[0], job);
    this.ui.closeAllPanels();
    this.ui.toast(`Job accepted: ${job.cargoName} → ${cityById(job.stops[0]).name}`);
    this.career.save();
  }

  _buildTrailerMesh(trailerSpec, cargoSpec, mass) {
    if (this.trailerMesh) this.scene.remove(this.trailerMesh);
    this.trailerMesh = buildTrailerModel(trailerSpec, cargoSpec, mass);
    this.scene.add(this.trailerMesh);
  }

  cancelJob() {
    const s = this.career.state;
    if (!s.activeJob) return;
    s.activeJob = null;
    this.physics.detachTrailer();
    if (this.trailerMesh) {
      this.scene.remove(this.trailerMesh);
      this.trailerMesh = null;
    }
    this.clearDestination();
    this.ui.toast('Job cancelled');
    this.career.save();
  }

  _setDestination(cityId, job) {
    const city = cityById(cityId);
    const depot = this.world.depots.find((d) => d.city === city.id) || { x: city.x, z: city.z, ex: city.x, ez: city.z };
    this.dest = { x: depot.ex, z: depot.ez, city: cityId, name: city.name };
    this.clearDestination();
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(14, 1.1, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0x35e0ff })
    );
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(3.5, 3.5, 120, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x35e0ff, transparent: true, opacity: 0.16, side: THREE.DoubleSide })
    );
    beam.position.y = 60;
    g.add(beam);
    g.position.set(depot.ex, groundHeight(depot.ex, depot.ez) + 1, depot.ez);
    this.marker = g;
    this.scene.add(g);

    // route on the road network
    const fromNode = this.world.nearestNode(this.physics.x, this.physics.z);
    const toNode = this.world.nearestNode(depot.ex, depot.ez);
    if (fromNode && toNode) {
      const r = this.world.route(fromNode.id, toNode.id);
      this.currentRoute = r;
      this.world.showRoute(r);
      this.routeLength = r ? r.length : 0;
    } else {
      this.currentRoute = null;
    }
  }

  clearDestination() {
    if (this.marker) {
      this.scene.remove(this.marker);
      this.marker = null;
    }
    this.world.clearRoute();
  }

  _completeJob() {
    const s = this.career.state;
    const job = s.activeJob;
    if (!job) return;
    const late = job.hoursLeft < 0;
    const dmg = this.physics.cargoDamage;
    let pay = job.pay;
    const lines = [];
    if (late) {
      pay -= Math.round(job.pay * ECONOMY.latePenalty);
      lines.push(['Late delivery penalty', -Math.round(job.pay * ECONOMY.latePenalty)]);
    }
    if (dmg > 1) {
      const pen = Math.round(job.pay * ECONOMY.damagePenalty * (dmg / 100));
      pay -= pen;
      lines.push(['Cargo damage penalty (' + Math.round(dmg) + '%)', -pen]);
    }
    pay = Math.max(0, Math.round(pay));
    this.career.addMoney(pay);
    this.career.addXp(ECONOMY.xpPerDelivery + Math.round(job.distanceKm * ECONOMY.xpPerKm));
    s.completedJobs++;
    s.stats.deliveries++;
    s.stats.km += job.distanceKm;
    s.reputation = Math.min(100, s.reputation + (late ? 1 : 3));
    lines.push(['Delivery payment', pay]);
    s.activeJob = null;
    this.physics.detachTrailer();
    if (this.trailerMesh) {
      this.scene.remove(this.trailerMesh);
      this.trailerMesh = null;
    }
    this.clearDestination();
    this.ui.showResult('DELIVERY COMPLETE', lines, job);
    this.career.save();
    this.ui.refreshMenu();
  }

  // -------------------------------------------------------------------------
  // Special modes
  // -------------------------------------------------------------------------
  _startParkingChallenge() {
    const city = cityById(this.career.state.lastCity || 'veltora');
    const depot = this.world.depots.find((d) => d.city === city.id) || { x: city.x, z: city.z, ex: city.x, ez: city.z };
    this.physics.x = depot.ex;
    this.physics.z = depot.ez - 90;
    this.physics.yaw = 0;
    this.physics.speed = 0;
    const trailer = TRAILERS.find((t) => t.id === 'box');
    this.physics.attachTrailer(trailer, { id: 'food', name: 'Food & Drink', fragile: 0.2 }, 12000);
    this._buildTrailerMesh(trailer, { id: 'food' }, 12000);
    this.objective = {
      type: 'park',
      x: depot.x + 30,
      z: depot.z,
      radius: 10,
      label: 'Reverse the trailer into the marked bay and stop',
      hold: 0,
    };
    this._placeObjectiveMarker(this.objective.x, this.objective.z);
    this.ui.toast('PARKING CHALLENGE — reverse into the bay');
  }

  _startSchool() {
    const c = cityById('veltora');
    const pts = [
      { x: c.x + 120, z: c.z + 120, radius: 22, label: '1 · Drive to the first marker' },
      { x: c.x + 40, z: c.z - 140, radius: 22, label: '2 · Follow the street to the second marker' },
      { x: c.x - 160, z: c.z - 60, radius: 22, label: '3 · Stop inside the final zone' },
    ];
    this.schoolObjectives = pts;
    this.schoolIndex = 0;
    this.objective = { ...pts[0], type: 'reach', hold: 0 };
    this._placeObjectiveMarker(pts[0].x, pts[0].z);
    this.ui.toast('DRIVING SCHOOL — ' + pts[0].label);
  }

  _startConvoy() {
    this.convoy = [];
    const colors = [0x2f6b3a, 0xb3171f];
    for (let i = 0; i < 2; i++) {
      const mesh = buildTruckModel(TRUCKS[0], colors[i]);
      this.scene.add(mesh);
      this.convoy.push({ mesh, offset: 16 + i * 16, speed: 0 });
    }
    this.ui.toast('CONVOY MODE — two company trucks follow your lead');
  }

  _placeObjectiveMarker(x, z) {
    this.clearDestination();
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.8, 8, 28), new THREE.MeshBasicMaterial({ color: 0x39d98a }));
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
    g.position.set(x, groundHeight(x, z) + 1, z);
    this.marker = g;
    this.scene.add(g);
  }

  // -------------------------------------------------------------------------
  // Camera
  // -------------------------------------------------------------------------
  cycleCamera() {
    const modes = ['chase', 'cockpit', 'cinematic', 'passenger'];
    this.camMode = modes[(modes.indexOf(this.camMode) + 1) % modes.length];
    this.ui.toast('Camera: ' + this.camMode.toUpperCase());
  }

  _updateCamera(dt) {
    const p = this.physics;
    const y = groundHeight(p.x, p.z);
    const fx = Math.sin(p.yaw);
    const fz = Math.cos(p.yaw);
    const cam = this.camera;

    if (this.camMode === 'cockpit' || this.camMode === 'passenger') {
      const offX = this.camMode === 'cockpit' ? -0.42 : 0.62;
      const offZ = this.camMode === 'cockpit' ? 2.85 : 2.95;
      const offY = this.camMode === 'cockpit' ? 3.02 : 3.02;
      const wx = p.x + fx * offZ + Math.cos(p.yaw) * offX;
      const wz = p.z + fz * offZ - Math.sin(p.yaw) * offX;
      cam.position.set(wx, y + offY + p.bob * 0.3, wz);
      cam.lookAt(p.x + fx * 60, y + 2.9, p.z + fz * 60);
      cam.fov = this.career.state.settings.fov || 70;
    } else if (this.camMode === 'cinematic') {
      const t = this.time * 0.12;
      const r = 26;
      cam.position.set(p.x + Math.sin(t) * r, y + 9 + Math.sin(t * 0.7) * 3, p.z + Math.cos(t) * r);
      cam.lookAt(p.x, y + 2.5, p.z);
      cam.fov = 55;
    } else {
      const dist = 17 + Math.min(6, Math.abs(p.speed) * 0.22);
      const h = 7.2;
      const tx = p.x - fx * dist;
      const tz = p.z - fz * dist;
      const targetY = groundHeight(tx, tz) + h;
      cam.position.x += (tx - cam.position.x) * Math.min(1, dt * 4);
      cam.position.z += (tz - cam.position.z) * Math.min(1, dt * 4);
      cam.position.y += (targetY - cam.position.y) * Math.min(1, dt * 3);
      cam.lookAt(p.x + fx * 8, y + 3.2, p.z + fz * 8);
      cam.fov = this.career.state.settings.fov || 70;
    }
    cam.updateProjectionMatrix();
  }

  // -------------------------------------------------------------------------
  // Main loop
  // -------------------------------------------------------------------------
  _loop() {
    requestAnimationFrame(() => this._loop());
    const raw = Math.min(0.1, this.clock.getDelta());
    if (!this.ready) return;

    if (this.state === 'playing' && !this.paused) {
      // fixed timestep accumulator: simulation is frame-rate independent
      this.acc = (this.acc || 0) + raw;
      const STEP = 1 / 60;
      let steps = 0;
      while (this.acc >= STEP && steps < 5) {
        this.time += STEP;
        this._update(STEP);
        this.acc -= STEP;
        steps++;
      }
      if (steps === 5) this.acc = 0;
    }
    this.renderer.render(this.scene, this.camera);
  }

  _update(dt) {
    const p = this.physics;
    const s = this.career.state;

    // --- input ---
    const k = this.keys;
    const inp = {
      throttle: k.KeyW || k.ArrowUp ? 1 : 0,
      brake: k.KeyS || k.ArrowDown ? 1 : 0,
      steer: (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0),
      clutch: k.ShiftLeft ? 1 : 0,
      retarder: k.KeyB ? 1 : 0,
      handbrake: !!k.Space,
      shiftUp: !!k.KeyR,
      shiftDown: !!k.KeyQ,
      reverse: !!k.KeyT,
    };
    this._gamepadInput(inp);
    if (s.settings.mouseSteer && this.mouseX !== undefined) {
      inp.steer = THREE.MathUtils.clamp(this.mouseX, -1, 1);
    }

    const surface = this.weather.surface;
    p.update(dt, inp, this.world, surface);

    // --- truck mesh ---
    const y = groundHeight(p.x, p.z);
    this.truckMesh.position.set(p.x, y + p.bob * 0.2, p.z);
    this.truckMesh.rotation.y = p.yaw;
    this.truckMesh.rotation.x = p.pitch * 0.4;
    this.truckMesh.rotation.z = p.roll * 0.4;

    const wheels = this.truckMesh.userData.wheels;
    const spin = (p.speed / p.spec.wheelRadius) * dt;
    for (const w of wheels) w.rotation.x += spin;
    for (const w of this.truckMesh.userData.steerWheels) w.rotation.y = p.steer;
    if (this.truckMesh.userData.steerWheel) this.truckMesh.userData.steerWheel.rotation.z = -p.steer * 6;

    // lights, indicators, wipers
    this._updateLights(dt, p);

    // --- trailer ---
    if (p.trailer && this.trailerMesh) {
      const hitchX = p.x - Math.sin(p.yaw) * 0.6;
      const hitchZ = p.z - Math.cos(p.yaw) * 0.6;
      const ty = p.yaw + p.trailerAngle;
      this.trailerMesh.position.set(hitchX, groundHeight(hitchX, hitchZ) + 0.0, hitchZ);
      this.trailerMesh.rotation.y = ty;
      for (const w of this.trailerMesh.userData.wheels) w.rotation.x += spin;
    }

    // --- world systems ---
    this.weather.update(dt, new THREE.Vector3(p.x, y, p.z));
    this.traffic.speedFactor = this.weather.speedFactor;
    this.traffic.update(dt, p);
    this.audio.updateEngine(p.rpm, p.throttle, p.kmh, this.camMode === 'cockpit' || this.camMode === 'passenger');
    this.audio.setRain(this.weather.def.rain || 0);
    document.getElementById('windshield').style.opacity = String(Math.min(0.9, (this.weather.def.rain || 0) * 0.8 + (this.weather.def.snow || 0) * 0.4));

    // day / hour sync
    s.hour = this.weather.hour;
    if (Math.floor(this.weather.hour) === 0 && this.lastHour !== 0) {
      this._newDay();
    }
    this.lastHour = Math.floor(this.weather.hour);

    // --- collision ---
    this._checkCollisions(dt);

    // --- job / objective ---
    this._updateObjective(dt);

    // --- convoy followers ---
    if (this.convoy) this._updateConvoy(dt);

    // --- camera ---
    this._updateCamera(dt);
    this._updateMirrors();

    // auto-cancel indicators after a turn
    if (this.indicator) {
      if (this.indicator.left && p.steer < -0.12) this.indicator.left = false;
      if (this.indicator.right && p.steer > 0.12) this.indicator.right = false;
    }

    // --- HUD ---
    this.ui.updateHud(dt);

    // --- autosave ---
    this.autosaveTimer += dt;
    if (this.autosaveTimer > 30) {
      this.autosaveTimer = 0;
      this._syncTruckRecord();
      this.career.save();
    }
  }

  _gamepadInput(inp) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      const ax = gp.axes[0] || 0;
      if (Math.abs(ax) > 0.12) inp.steer = -ax;
      inp.throttle = Math.max(inp.throttle, gp.buttons[7]?.value || 0);
      inp.brake = Math.max(inp.brake, gp.buttons[6]?.value || 0);
      if (gp.buttons[0]?.pressed) inp.handbrake = true;
      break;
    }
  }

  _checkCollisions(dt) {
    const p = this.physics;
    // buildings (AABB)
    for (const b of this.world.buildings) {
      const dx = Math.abs(p.x - b.x);
      const dz = Math.abs(p.z - b.z);
      const margin = 1.4;
      if (dx < b.hw + margin && dz < b.hd + margin) {
        // push out along the smaller penetration axis
        const px = b.hw + margin - dx;
        const pz = b.hd + margin - dz;
        if (px < pz) p.x += Math.sign(p.x - b.x) * px;
        else p.z += Math.sign(p.z - b.z) * pz;
        this._onCollision(Math.abs(p.speed));
      }
    }
    // traffic vehicles (circle)
    for (const v of this.traffic.vehicles) {
      if (v.active === false) continue;
      const d = Math.hypot(v.mesh.position.x - p.x, v.mesh.position.z - p.z);
      const minD = 2.6 + (v.kind.id === 'truck' ? 5 : 1.5);
      if (d < minD) {
        const nx = (p.x - v.mesh.position.x) / (d || 1);
        const nz = (p.z - v.mesh.position.z) / (d || 1);
        p.x += nx * (minD - d);
        p.z += nz * (minD - d);
        this._onCollision(Math.abs(p.speed));
        v.speed = Math.max(0, v.speed * 0.3);
      }
    }
    // off-road penalty
    const near = this.world.nearestEdge(p.x, p.z, 40);
    if (!near && Math.abs(p.speed) > 8) {
      p.speed *= 1 - dt * 0.35;
      p.applyDamage('suspension', dt * 0.08);
    }
  }

  _onCollision(speed) {
    if (this.time - (this.lastCrash || 0) < 1.2) return;
    this.lastCrash = this.time;
    const dmg = Math.min(25, 1 + speed * 0.8);
    this.physics.applyDamage('body', dmg);
    this.physics.applyDamage('engine', dmg * 0.25);
    this.physics.stats.collisions++;
    this.physics.speed *= 0.15;
    this.audio.crash();
    this.ui.toast('Collision! Body damage +' + dmg.toFixed(0) + '%');
  }

  _updateObjective(dt) {
    const p = this.physics;
    const s = this.career.state;

    // job
    if (s.activeJob) {
      const job = s.activeJob;
      job.hoursLeft = Math.max(-99, job.hoursLeft - dt * (this.weather.timeScale / 60));
      const target = job.stops[this.jobProgress.stopIndex];
      const city = cityById(target);
      const depot = this.world.depots.find((d) => d.city === city.id) || { x: city.x, z: city.z, ex: city.x, ez: city.z };
      const d = Math.hypot(p.x - depot.ex, p.z - depot.ez);
      this.distToTarget = d;
      if (d < 26 && Math.abs(p.speed) < 1.2) {
        this.holdTimer += dt;
        if (this.holdTimer > 1.2) {
          this.holdTimer = 0;
          this.jobProgress.stopIndex++;
          if (this.jobProgress.stopIndex >= job.stops.length) {
            this._completeJob();
          } else {
            const next = job.stops[this.jobProgress.stopIndex];
            this._setDestination(next, job);
            this.ui.toast('Stop complete. Next: ' + cityById(next).name);
          }
        }
      } else this.holdTimer = 0;
      return;
    }

    // school / parking objectives
    if (this.objective) {
      const o = this.objective;
      const d = Math.hypot(p.x - o.x, p.z - o.z);
      this.distToTarget = d;
      if (d < o.radius && Math.abs(p.speed) < 1.5) {
        o.hold += dt;
        if (o.hold > 1.5) {
          o.hold = 0;
          if (o.type === 'reach' && this.schoolObjectives) {
            this.schoolIndex++;
            if (this.schoolIndex >= this.schoolObjectives.length) {
              this.ui.showResult('DRIVING SCHOOL COMPLETE', [['Lessons passed', 3], ['XP', 250]], null);
              this.career.addXp(250);
              this.objective = null;
              this.clearDestination();
            } else {
              this.objective = { ...this.schoolObjectives[this.schoolIndex], type: 'reach', hold: 0 };
              this._placeObjectiveMarker(this.objective.x, this.objective.z);
              this.ui.toast('Lesson ' + this.schoolIndex + ' complete');
            }
          } else if (o.type === 'park') {
            this.ui.showResult('PARKING CHALLENGE COMPLETE', [['Parked', 'Perfect'], ['XP', 150]], null);
            this.career.addXp(150);
            this.objective = null;
            this.clearDestination();
            this.physics.detachTrailer();
            if (this.trailerMesh) {
              this.scene.remove(this.trailerMesh);
              this.trailerMesh = null;
            }
          }
        }
      } else o.hold = 0;
    }
  }

  _updateConvoy(dt) {
    const p = this.physics;
    for (let i = 0; i < this.convoy.length; i++) {
      const c = this.convoy[i];
      // target = point behind the player along the truck heading
      const tx = p.x - Math.sin(p.yaw) * c.offset;
      const tz = p.z - Math.cos(p.yaw) * c.offset;
      const dx = tx - c.mesh.position.x;
      const dz = tz - c.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      const speed = Math.min(28, dist * 0.7);
      if (dist > 1.5) {
        c.mesh.position.x += (dx / dist) * speed * dt;
        c.mesh.position.z += (dz / dist) * speed * dt;
      }
      c.mesh.position.y = groundHeight(c.mesh.position.x, c.mesh.position.z);
      c.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  _newDay() {
    this._syncTruckRecord();
    const lines = this.career.endOfDay();
    const s = this.career.state;
    this.ui.toast('Day ' + s.day + ' — daily costs settled');
    this.career.save();
    return lines;
  }

  _syncTruckRecord() {
    if (!this.currentRec || !this.physics) return;
    this.currentRec.fuel = this.physics.fuel;
    this.currentRec.odometer = this.physics.odometer;
    this.currentRec.condition = { ...this.physics.condition };
  }

  togglePause() {
    if (this.state !== 'playing') return;
    this.paused = !this.paused;
    const panel = document.getElementById('panel-pause');
    if (this.paused) {
      this._syncTruckRecord();
      this.career.save();
      panel.classList.remove('hidden');
      document.getElementById('pause-info').textContent =
        `${formatMoney(this.career.state.money)} · Level ${this.career.state.level} · ${this.career.state.completedJobs} deliveries`;
    } else {
      panel.classList.add('hidden');
      this.ui.closeAllPanels();
      this.clock.getDelta();
    }
  }

  toMenu() {
    this._syncTruckRecord();
    this.career.save();
    this.state = 'menu';
    this.paused = false;
    this.ui.closeAllPanels();
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('menu').classList.remove('hidden');
    this.ui.refreshMenu();
    this.audio.stopEngine();
    if (this.convoy) {
      for (const c of this.convoy) this.scene.remove(c.mesh);
      this.convoy = null;
    }
  }
}

const game = new Game();
window.__game = game;
game.boot();
