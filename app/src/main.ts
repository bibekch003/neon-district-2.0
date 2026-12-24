import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import './styles.css';
import { Input } from './core/input';
import { City } from './world/city';
import { Environment, type WeatherType } from './world/environment';
import { Player } from './player/player';
import { Vehicle } from './vehicles/vehicle';
import { Traffic } from './vehicles/traffic';
import { Pedestrians } from './ai/pedestrians';
import { MissionSystem } from './missions/missionSystem';
import { UI } from './ui/ui';
import { GameAudio } from './audio/audio';
import { addXp, defaultState, xpForLevel, type GameState } from './game/state';
import { missionById, nextMainMission, type MissionDef } from './data/missions';
import { CHARACTERS, resolveEnding } from './data/story';
import { vehicleDef } from './data/vehicles';
import { districtAt } from './data/districts';
import { exportState, importState, loadSlot, saveSlot } from './save/save';

interface Interactable {
  x: number;
  z: number;
  radius: number;
  label: string;
  run: () => void;
}

const QUALITY = {
  performance: { dpr: 1, shadows: false, drawDistance: 380 },
  balanced: { dpr: 1.4, shadows: true, drawDistance: 520 },
  ultra: { dpr: 2, shadows: true, drawDistance: 650 },
} as const;

class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private world!: RAPIER.World;
  private input: Input;
  private ui = new UI();
  private audio = new GameAudio();
  private city!: City;
  private env!: Environment;
  private player!: Player;
  private traffic!: Traffic;
  private peds!: Pedestrians;
  private missions!: MissionSystem;
  private vehicles: Vehicle[] = [];
  private driving: Vehicle | null = null;
  private state: GameState = defaultState();
  private clock = new THREE.Clock();
  private beacon!: THREE.Mesh;
  private characterMeshes = new Map<string, THREE.Group>();
  private interactables: Interactable[] = [];
  private paused = true;
  private inMenu = true;
  private lastAutoSave = 0;
  private fpsFrames = 0;
  private fpsTime = 0;
  private spawn = { x: 0, y: 1.2, z: 120 };

  constructor() {
    const canvas = document.getElementById('game') as HTMLCanvasElement;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, QUALITY.balanced.dpr));
    this.camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 800);
    this.camera.position.set(0, 6, 130);
    this.input = new Input(canvas);

    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });

    this.ui.bind({
      newGame: () => void this.newGame(),
      continueGame: () => void this.continueGame(),
      loadSlot: (slot) => void this.loadFromSlot(slot),
      saveSlot: (slot) => void this.saveToSlot(slot),
      resume: () => this.resume(),
      quit: () => this.quitToMenu(),
      setQuality: (q) => this.applyQuality(q),
      setSensitivity: (v) => { this.state.settings.sensitivity = v; },
      setVolume: (v) => { this.state.settings.volume = v; this.audio.setVolume(v); },
      setMute: (m) => { this.state.settings.muted = m; this.audio.setMuted(m); },
      startMission: (id) => this.startMission(id),
      buyVehicle: (id) => this.buyVehicle(id),
      openShop: () => this.ui.showShop(),
      exportSave: () => this.exportSave(),
      importSave: (text) => this.importSave(text),
      modal: (open) => {
        if (open) this.input.releaseLock();
      },
    });
  }

  async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;

    this.city = new City(this.scene, this.world);
    this.env = new Environment(this.scene);
    this.player = new Player(this.scene, this.world, this.camera, this.spawn);
    this.traffic = new Traffic(this.scene, this.city, 26);
    this.peds = new Pedestrians(this.scene, this.city, 44);

    // objective beacon
    const beaconGeo = new THREE.CylinderGeometry(1.1, 1.1, 6, 16, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    this.beacon = new THREE.Mesh(beaconGeo, beaconMat);
    this.beacon.visible = false;
    this.scene.add(this.beacon);

    this.buildCharacters();
    this.buildInteractables();

    this.missions = new MissionSystem({
      onObjectiveChange: (mission, objective, index) => {
        this.state.objectiveIndex = index;
        this.ui.setActiveMission(mission, index);
        this.updateBeacon(objective);
        this.ui.toast(`Objective: ${objective.text}`);
      },
      onComplete: (mission) => this.completeMission(mission),
      onFail: (_mission, reason) => {
        this.ui.toast(`Mission failed: ${reason}`);
        this.state.missionId = null;
        this.beacon.visible = false;
        this.ui.setActiveMission(null, 0);
      },
    });

    // starter vehicle beside the spawn point
    this.spawnVehicle('vortex', this.spawn.x + 6, this.spawn.z - 4, Math.PI);

    this.applyQuality(this.state.settings.quality);
    this.ui.setState(this.state);
    this.ui.showScreen('menu');
    this.ui.setHudVisible(false);

    // UI keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') this.togglePause();
      if (e.code === 'KeyP' && !this.paused) this.ui.togglePhone();
    });

    this.clock.start();
    this.loop();
  }

  private buildCharacters(): void {
    for (const c of CHARACTERS) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9, 4, 8), new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.6, emissive: c.color, emissiveIntensity: 0.25 }));
      body.position.y = 1.05;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 10), new THREE.MeshStandardMaterial({ color: 0xe0b48a }));
      head.position.y = 1.75;
      g.add(body, head);
      g.position.set(c.x, 0, c.z);
      this.scene.add(g);
      this.characterMeshes.set(c.id, g);
    }
  }

  private buildInteractables(): void {
    this.interactables = [
      { x: -30, z: 100, radius: 4, label: 'Repair and refuel your car', run: () => this.repairVehicles() },
      { x: 30, z: 90, radius: 4, label: 'Browse the dealership', run: () => { this.paused = true; this.ui.showShop(); } },
      { x: 30, z: 150, radius: 4, label: 'Rest at the apartment (advance 6 hours)', run: () => { this.env.time = (this.env.time + 6) % 24; this.state.time = this.env.time; this.ui.toast('You rest for six hours.'); } },
    ];
    for (const i of this.interactables) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.2, 8), new THREE.MeshBasicMaterial({ color: 0x18e0ff, toneMapped: false }));
      post.position.set(i.x, 1.6, i.z);
      this.scene.add(post);
    }
  }

  /* ------------------------------------------------------------- vehicles */

  private spawnVehicle(defId: string, x: number, z: number, yaw: number, color?: number): Vehicle {
    const v = new Vehicle(this.scene, this.world, vehicleDef(defId), x, z, yaw, color);
    this.vehicles.push(v);
    return v;
  }

  private nearestVehicle(): Vehicle | null {
    const p = this.player.position;
    let best: Vehicle | null = null;
    let bestD = 3.6;
    for (const v of this.vehicles) {
      const vp = v.position();
      const d = Math.hypot(vp.x - p.x, vp.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private enterVehicle(v: Vehicle): void {
    this.driving = v;
    this.player.mesh.visible = false;
    this.player.collider.setEnabled(false);
    this.audio.setEngine(0.2);
    this.ui.toast(`Driving ${v.def.name}`);
  }

  private exitVehicle(): void {
    if (!this.driving) return;
    const point = this.driving.exitPoint();
    this.player.teleport(point.x, Math.max(1.2, point.y), point.z, this.player.yaw);
    this.player.collider.setEnabled(true);
    this.driving = null;
    this.audio.setEngine(null);
    this.player.mesh.visible = true;
  }

  private repairVehicles(): void {
    for (const v of this.vehicles) v.repair();
    this.ui.toast('Vehicles repaired and refuelled.');
  }

  private buyVehicle(id: string): void {
    const def = vehicleDef(id);
    if (this.state.money < def.price) {
      this.ui.toast('Not enough money.');
      return;
    }
    this.state.money -= def.price;
    this.state.ownedVehicles.push(id);
    const angle = Math.random() * Math.PI * 2;
    this.spawnVehicle(id, 30 + Math.cos(angle) * 8, 90 + Math.sin(angle) * 8, angle);
    this.ui.toast(`${def.name} delivered to the dealership lot.`);
    this.ui.renderPhone();
  }

  /* ------------------------------------------------------------- missions */

  private startMission(id: string): void {
    const mission = missionById(id);
    if (!mission) return;
    this.state.missionId = id;
    this.state.objectiveIndex = 0;
    this.missions.start(mission);
    this.ui.setActiveMission(mission, 0);
    this.ui.togglePhone(false);
    this.ui.dialogue(mission.intro);
    this.updateBeacon(mission.objectives[0]);
    this.ui.toast(`Mission started: ${mission.title}`);
  }

  private updateBeacon(objective: { x: number; z: number } | null): void {
    if (!objective) {
      this.beacon.visible = false;
      return;
    }
    this.beacon.position.set(objective.x, 3, objective.z);
    this.beacon.visible = true;
  }

  private completeMission(mission: MissionDef): void {
    this.state.completed.push(mission.id);
    this.state.missionId = null;
    this.state.objectiveIndex = 0;
    this.state.money += mission.reward.money;
    const { leveled } = addXp(this.state, mission.reward.xp);
    this.beacon.visible = false;
    this.ui.setActiveMission(null, 0);
    this.ui.toast(`Mission complete: ${mission.title} · +$${mission.reward.money} · +${mission.reward.xp} XP`);
    if (leveled) this.ui.toast(`Level up! You are now level ${this.state.level}.`);

    const finish = (): void => {
      if (mission.id === 'm23') this.finishStory();
      else void this.autoSave();
    };

    if (mission.choice) {
      this.ui.choice(
        mission.choice.prompt,
        mission.choice.options.map((o) => ({
          label: o.label,
          run: () => {
            this.state.flags[o.flag] = o.value;
            if (o.rel) {
              if (o.rel.marcus) this.state.relationships.marcus += o.rel.marcus;
              if (o.rel.elena) this.state.relationships.elena += o.rel.elena;
              if (o.rel.victor) this.state.relationships.victor += o.rel.victor;
            }
            this.ui.dialogue(o.reply ? [{ speaker: 'system', text: o.reply }, ...mission.outro] : mission.outro, finish);
          },
        })),
      );
    } else {
      this.ui.dialogue(mission.outro, finish);
    }
  }

  private finishStory(): void {
    const ending = resolveEnding(this.state.flags, this.state.relationships);
    this.state.ending = ending.id;
    this.ui.dialogue([{ speaker: 'system', text: `${ending.title} — ${ending.subtitle} ${ending.text}` }], () => {
      this.ui.toast(`Ending unlocked: ${ending.title}`);
      void this.autoSave();
    });
  }

  /* ------------------------------------------------------------ lifecycle */

  private applyState(state: GameState): void {
    this.state = state;
    this.ui.setState(state);
    this.player.teleport(state.position.x, state.position.y, state.position.z, state.yaw);
    this.player.yaw = state.yaw;
    this.env.time = state.time;
    this.env.setWeather(state.weather);
    this.state.settings.sensitivity = state.settings.sensitivity;
    this.audio.setVolume(state.settings.volume);
    this.audio.setMuted(state.settings.muted);
    this.applyQuality(state.settings.quality);
    if (state.missionId) {
      const mission = missionById(state.missionId);
      if (mission) {
        this.missions.start(mission);
        this.state.objectiveIndex = 0;
        this.ui.setActiveMission(mission, 0);
        this.updateBeacon(mission.objectives[0]);
      }
    } else {
      this.beacon.visible = false;
    }
  }

  private async newGame(): Promise<void> {
    this.audio.init();
    this.applyState(defaultState());
    this.paused = false;
    this.inMenu = false;
    this.ui.showScreen('none');
    this.ui.setHudVisible(true);
    this.ui.togglePhone(false);
    const first = nextMainMission(this.state.completed);
    if (first) {
      this.ui.dialogue(first.intro, () => {
        this.startMission(first.id);
      });
    }
  }

  private async continueGame(): Promise<void> {
    this.audio.init();
    const state = (await loadSlot('auto')) ?? (await loadSlot('slot1'));
    if (!state) {
      this.ui.toast('No save found — starting a new game.');
      await this.newGame();
      return;
    }
    this.applyState(state);
    this.paused = false;
    this.inMenu = false;
    this.ui.showScreen('none');
    this.ui.setHudVisible(true);
    this.input.requestLock();
    this.ui.toast('Save loaded.');
  }

  private async loadFromSlot(slot: string): Promise<void> {
    const state = await loadSlot(slot);
    if (!state) return;
    this.applyState(state);
    this.paused = false;
    this.inMenu = false;
    this.ui.showScreen('none');
    this.ui.setHudVisible(true);
    this.input.requestLock();
    this.ui.toast(`Loaded ${slot}`);
  }

  private async saveToSlot(slot: string): Promise<void> {
    this.syncStateFromWorld();
    await saveSlot(slot, this.state);
  }

  private async autoSave(): Promise<void> {
    this.syncStateFromWorld();
    await saveSlot('auto', this.state);
  }

  private syncStateFromWorld(): void {
    const p = this.driving ? this.driving.position() : this.player.position;
    this.state.position = { x: p.x, y: p.y, z: p.z };
    this.state.yaw = this.player.yaw;
    this.state.time = this.env.time;
    this.state.weather = this.env.getWeather();
  }

  private exportSave(): void {
    this.syncStateFromWorld();
    const blob = new Blob([exportState(this.state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'neon-district-save.json';
    a.click();
    URL.revokeObjectURL(url);
    this.ui.toast('Save exported.');
  }

  private importSave(text: string): void {
    const state = importState(text);
    if (!state) {
      this.ui.toast('That file is not a Neon District save.');
      return;
    }
    this.applyState(state);
    this.ui.toast('Save imported.');
  }

  private resume(): void {
    this.paused = false;
    this.ui.showScreen('none');
    this.ui.setHudVisible(true);
    this.input.requestLock();
  }

  private quitToMenu(): void {
    this.paused = true;
    this.inMenu = true;
    this.ui.showScreen('menu');
    this.ui.setHudVisible(false);
    this.ui.togglePhone(false);
    this.input.releaseLock();
  }

  private togglePause(): void {
    if (this.inMenu) return;
    if (this.paused) this.resume();
    else {
      this.paused = true;
      this.ui.showScreen('pause');
      this.input.releaseLock();
    }
  }

  private applyQuality(q: 'performance' | 'balanced' | 'ultra'): void {
    this.state.settings.quality = q;
    const preset = QUALITY[q];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.dpr));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.camera.far = preset.drawDistance;
    this.camera.updateProjectionMatrix();
  }

  /* ------------------------------------------------------------- loop */

  private loop = (): void => {
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.paused) {
      this.renderer.render(this.scene, this.camera);
      return;
    }

    // interactions
    let prompt = '';
    let interactPressed = false;
    const playerPos = this.player.position;
    const modalOpen = this.ui.dialogueOpen;

    if (modalOpen) {
      // freeze control while a dialogue or choice is on screen
    } else if (this.driving) {
      const d = this.driving;
      const throttle = (this.input.isDown('KeyW') || this.input.isDown('ArrowUp') ? 1 : 0) - (this.input.isDown('KeyS') || this.input.isDown('ArrowDown') ? 1 : 0);
      const steer = (this.input.isDown('KeyA') || this.input.isDown('ArrowLeft') ? 1 : 0) - (this.input.isDown('KeyD') || this.input.isDown('ArrowRight') ? 1 : 0);
      const brake = this.input.isDown('Space');
      d.drive(dt, { throttle, steer, brake });
      if (this.input.wasPressed('KeyF') || this.input.wasPressed('KeyE')) {
        this.exitVehicle();
      }
      const fwd = d.forward();
      const p = d.position();
      const camTarget = new THREE.Vector3(p.x - fwd.x * 9, p.y + 4.2, p.z - fwd.z * 9);
      this.camera.position.lerp(camTarget, Math.min(1, dt * 4));
      this.camera.lookAt(p.x + fwd.x * 3, p.y + 1.2, p.z + fwd.z * 3);
      this.audio.setEngine(Math.min(1, d.speed / d.def.maxSpeed));
      this.input.takeMouse();
      prompt = '';
    } else {
      this.player.update(dt, this.input, this.state.settings.sensitivity);
      const near = this.nearestVehicle();
      if (near) {
        prompt = 'Press <kbd>F</kbd> to drive the ' + near.def.name;
        if (this.input.wasPressed('KeyF')) this.enterVehicle(near);
      }
      // interactables (garage, dealership, apartment)
      for (const i of this.interactables) {
        if (Math.hypot(playerPos.x - i.x, playerPos.z - i.z) < i.radius) {
          prompt = `Press <kbd>F</kbd> — ${i.label}`;
          if (this.input.wasPressed('KeyF')) i.run();
          break;
        }
      }
      // characters
      for (const c of CHARACTERS) {
        if (Math.hypot(playerPos.x - c.x, playerPos.z - c.z) < 3.2) {
          prompt = `Press <kbd>F</kbd> to talk to ${c.name}`;
          if (this.input.wasPressed('KeyF')) {
            this.ui.dialogue([{ speaker: c.id, text: c.bio }]);
          }
          break;
        }
      }
      interactPressed = this.input.wasPressed('KeyF');
    }

    const missionPos = this.driving ? this.driving.position() : playerPos;
    this.missions.update(dt, missionPos, !!this.driving, interactPressed);

    // vehicles
    for (const v of this.vehicles) v.update(dt);
    if (this.driving) {
      const p = this.driving.position();
      this.state.position = { x: p.x, y: p.y, z: p.z };
    } else {
      const p = this.player.position;
      this.state.position = { x: p.x, y: p.y, z: p.z };
    }

    // world streaming + ambient systems
    const focus = this.driving ? this.driving.position() : playerPos;
    this.city.update(focus);
    this.traffic.update(dt, focus);
    this.peds.update(dt, focus);
    this.env.update(dt, this.camera.position);
    this.state.time = this.env.time;
    this.audio.setRain(this.env.getWeather() === 'rain' ? 1 : 0);

    // weather drift every ~90 s
    if (Math.random() < dt / 90) {
      const options: WeatherType[] = ['clear', 'clear', 'cloudy', 'rain', 'fog'];
      this.env.setWeather(options[Math.floor(Math.random() * options.length)]);
      this.state.weather = this.env.getWeather();
    }

    // physics
    this.world.timestep = dt;
    this.world.step();

    // HUD
    const district = districtAt(this.state.position.x, this.state.position.z);
    const objective = this.missions.current();
    const inVehicle = !!this.driving;
    this.ui.updateHUD({
      money: this.state.money,
      level: this.state.level,
      xpPct: Math.min(1, this.state.xp / xpForLevel(this.state.level)),
      district: district.name,
      clock: this.ui.clockString(this.env.time),
      weather: this.env.getWeather(),
      objective: objective ? objective.text : 'No active mission — open the phone (P)',
      objectiveLabel: this.missions.active ? `Mission ${this.missions.active.index}/23` : 'Free roam',
      speedKmh: this.driving ? this.driving.speed * 3.6 : 0,
      fuel: this.driving ? this.driving.fuel : 100,
      health: this.state.health,
      prompt,
      inVehicle,
    });
    this.ui.drawMinimap({ x: this.state.position.x, z: this.state.position.z, yaw: this.player.yaw }, objective);
    if (this.ui.phoneVisible) this.ui.renderPhone();

    // autosave every 30 s
    this.lastAutoSave += dt;
    if (this.lastAutoSave > 30) {
      this.lastAutoSave = 0;
      void this.autoSave();
    }

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime > 1) {
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }

    this.input.endFrame();
    this.renderer.render(this.scene, this.camera);
  };
}

const game = new Game();
void game.init();

// expose a tiny debug surface for automated checks
(window as unknown as { __neon?: unknown }).__neon = { game };
