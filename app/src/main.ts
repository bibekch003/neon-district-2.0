/**
 * NEON DISTRICT 2.0 — bootstrap and main loop.
 * Wires: renderer, city, physics (Rapier), player, vehicles, AI, missions,
 * HUD, phone, audio, weather and save/load.
 */
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

import { CITY, PHYS, PLAYER, COLLISION, collisionGroups } from './config';
import { PhysicsWorldManager } from './physics/PhysicsWorldManager';
import { ChunkStreamer } from './physics/ChunkStreamer';
import { buildCity } from './world/city';
import { SkySystem } from './world/sky';
import { VisualStreamer } from './world/visualStreamer';
import { makeCarMesh, VEHICLE_TYPES, VEHICLE_IDS, LAND_IDS, WATER_IDS, AIR_IDS, quatFromYaw, type Car } from './vehicles/vehicles';
import { createPeds, updatePeds, makeHuman, PED_LINES } from './ai/pedestrians';
import { Input } from './core/input';
import { PerfMonitor } from './core/perf';
import { PostFX } from './core/postfx';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { AudioSystem } from './audio/audio';
import { Hud, makeMarker } from './ui/hud';
import { Phone } from './ui/phone';
import { MissionManager, MISSIONS, MISSIONS_BY_ID, type MissionDef } from './missions/missions';
import { SaveManager, defaultSave, xpForLevel, type SaveData } from './core/save';
import { WeaponSystem } from './combat/weapons';
import { PoliceSystem } from './ai/police';
import { Radio } from './audio/radio';
import { CheckpointSystem } from './missions/checkpoints';

/* ------------------------------------------------------------------ */
/* renderer / scene                                                    */
/* ------------------------------------------------------------------ */
const canvas = document.getElementById('gl') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8fb4d6);
scene.fog = new THREE.Fog(0x8fb4d6, 150, 520);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2500);

const hemi = new THREE.HemisphereLight(0xcfe4ff, 0x2a2f36, 1.2);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2d6, 2.2);
sun.position.set(80, 140, 60);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -110;
sun.shadow.camera.right = 110;
sun.shadow.camera.top = 110;
sun.shadow.camera.bottom = -110;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 420;
sun.shadow.bias = -0.0006;
scene.add(sun);
scene.add(sun.target);
const fill = new THREE.DirectionalLight(0x6f8bb0, 0.5);
fill.position.set(-60, 40, -80);
scene.add(fill);

/* image-based lighting: a neutral room PMREM gives PBR materials something to reflect */
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.12;
  pmrem.dispose();
}

renderer.info.autoReset = false;   // accumulate draw calls across composer passes
const postfx = new PostFX(renderer, scene, camera);
const perf = new PerfMonitor(renderer, () => Math.min(window.devicePixelRatio || 1, 1.5));

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  postfx.resize(window.innerWidth, window.innerHeight);
});

/* ------------------------------------------------------------------ */
/* world                                                               */
/* ------------------------------------------------------------------ */
const city = buildCity(scene);
const sky = new SkySystem(scene, sun, hemi, city.buildingMats, city.lampBulbMat);
const hud = new Hud();
const audio = new AudioSystem();
const input = new Input(canvas);
const missions = new MissionManager();
const saves = new SaveManager();
const weapons = new WeaponSystem(scene);
const police = new PoliceSystem(scene);
const radio = new Radio();
const checkpoints = new CheckpointSystem(scene);

const marker = makeMarker();
scene.add(marker);

/* ------------------------------------------------------------------ */
/* player                                                              */
/* ------------------------------------------------------------------ */
const PLAYER_HALF = PLAYER.capsuleHalf + PLAYER.capsuleRadius;   // 0.9
const PLAYER_REST = PLAYER_HALF + PLAYER.skin;

const playerMesh = makeHuman(0x4fd0e0, 0x1d2733, 0xd7a982);
playerMesh.group.traverse((o) => { (o as THREE.Mesh).castShadow = true; });
scene.add(playerMesh.group);

const player = { x: 0, z: 30, y: 0, vy: 0, yaw: 0, onGround: true, inCar: null as Car | null };
let money = 0;
let xp = 0;
let level = 1;

let health = 100;
let camRear = false;          // C — manual rear view
let bigMapOpen = false;       // M — full-screen map (pauses the sim)
let btnFlyUp = false;         // on-screen buttons held down
let btnFlyDown = false;
const deadPeds: Array<{ ped: any; t: number }> = [];

/* ------------------------------------------------------------------ */
/* vehicles + peds (visual, bodies attached after physics is ready)     */
/* ------------------------------------------------------------------ */
const cars: Car[] = [];
let carSeq = 0;

function addCar(x: number, z: number, heading: number, typeId: string, npc: boolean): Car {
  const type = VEHICLE_TYPES[typeId];
  const mesh = makeCarMesh(type);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = heading;
  scene.add(mesh);
  const car: Car = { id: 'car' + carSeq++, type, mesh, x, z, heading, speed: 0, npc };
  mesh.userData.car = car;
  cars.push(car);
  return car;
}

const blockedAt = (x: number, z: number, r: number): boolean => {
  for (const b of city.buildings) {
    if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
  }
  return false;
};

/* parked cars */
{
  const types = LAND_IDS;
  let placed = 0;
  for (let attempt = 0; attempt < 400 && placed < 26; attempt++) {
    const road = city.roadCenters[(Math.random() * city.roadCenters.length) | 0];
    const along = (Math.random() * 2 - 1) * (city.radius - 20);
    const side = Math.random() < 0.5 ? -1 : 1;
    const off = side * (CITY.block / 2 + 1.6);
    let x: number, z: number, heading: number;
    if (Math.random() < 0.5) { x = along; z = road + off; heading = side > 0 ? 0 : Math.PI; }
    else { x = road + off; z = along; heading = side > 0 ? Math.PI / 2 : -Math.PI / 2; }
    if (blockedAt(x, z, 2.4)) continue;
    if (cars.some((c) => Math.hypot(c.x - x, c.z - z) < 6)) continue;
    addCar(x, z, heading, types[placed % types.length], false);
    placed++;
  }
}

/* traffic */
const npcCars: Car[] = [];
{
  for (let i = 0; i < 12; i++) {
    const axis: 'x' | 'z' = Math.random() < 0.5 ? 'x' : 'z';
    const road = city.roadCenters[(Math.random() * city.roadCenters.length) | 0];
    const dir = Math.random() < 0.5 ? 1 : -1;
    const along = (Math.random() * 2 - 1) * city.radius;
    let x: number, z: number, heading: number;
    if (axis === 'x') { x = along; z = road + dir * 3.2; heading = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
    else { z = along; x = road - dir * 3.2; heading = dir > 0 ? 0 : Math.PI; }
    const car = addCar(x, z, heading, LAND_IDS[i % LAND_IDS.length], true);
    car.axis = axis; car.dir = dir; car.road = road; car.cruise = 7 + Math.random() * 5;
    car.speed = car.cruise;
    npcCars.push(car);
  }
}

const peds = createPeds(scene, 1);

/* ---------- waterfront: water plane + boats ---------- */
let visualStreamer: VisualStreamer | null = null;
{
  const waterGeo = new THREE.PlaneGeometry(900, 2600);
  const waterMat = new THREE.MeshStandardMaterial({ color: 0x1c4a66, roughness: 0.25, metalness: 0.4 });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(CITY.waterX + 450, -0.35, 0);
  scene.add(water);

  // quay wall along the shore
  const quay = new THREE.Mesh(new THREE.BoxGeometry(6, 1.4, 2600), new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: 0.9 }));
  quay.position.set(CITY.waterX + 2, 0.2, 0);
  scene.add(quay);

  // boats
  const boatTypes = WATER_IDS;
  for (let i = 0; i < 9; i++) {
    const t = boatTypes[i % boatTypes.length];
    const bz = -400 + i * 95 + Math.random() * 30;
    const bx = i < 3 ? CITY.waterX + 6 : CITY.waterX + 25 + (i % 3) * 30;
    const car = addCar(bx, bz, Math.random() * Math.PI * 2, t, false);
    car.y = 0.15;
    car.mesh.position.y = 0.15;
  }

  // airfield strip + aircraft
  const strip = new THREE.Mesh(new THREE.BoxGeometry(24, 0.06, 300), new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.9 }));
  strip.position.set(CITY.waterX - 40, 0.03, 0);
  scene.add(strip);
  const airTypes = AIR_IDS;
  for (let i = 0; i < airTypes.length; i++) {
    const car = addCar(CITY.waterX - 46 + i * 14, -60 + i * 55, Math.PI, airTypes[i], false);
    car.y = 0;
  }
}

/* ------------------------------------------------------------------ */
/* physics (Rapier)                                                    */
/* ------------------------------------------------------------------ */
let physReady = false;
const crateEntries: any[] = [];          // destructible crates
let debrisId = 0;
const debrisGeo = new THREE.BoxGeometry(0.55, 0.55, 0.55);
const debrisMat = new THREE.MeshStandardMaterial({ color: 0x9a7b4f, flatShading: true });

/** A crate that takes a hard hit breaks into four smaller physics pieces. */
function smashCrate(e: any): void {
  const px = e.curPos.x, py = e.curPos.y, pz = e.curPos.z;
  mgr.removeDynamic(e.id);
  scene.remove(e.mesh);
  for (let k = 0; k < 4; k++) {
    const m = new THREE.Mesh(debrisGeo, debrisMat);
    m.castShadow = true;
    scene.add(m);
    const d = mgr.addDynamic('debris' + (debrisId++), m, {
      shape: { kind: 'box', halfExtents: [0.27, 0.27, 0.27] },
      mass: 4, ccd: true, farBehavior: 'unload', friction: 0.9,
      collisionGroups: collisionGroups(COLLISION.PROP, COLLISION.WORLD | COLLISION.VEHICLE | COLLISION.PROP | COLLISION.PLAYER),
    }, new THREE.Vector3(px + (Math.random() - 0.5) * 0.7, py + 0.3, pz + (Math.random() - 0.5) * 0.7));
    d.body?.setLinvel({ x: (Math.random() - 0.5) * 9, y: 3 + Math.random() * 3, z: (Math.random() - 0.5) * 9 }, true);
  }
  audio.chime([180, 120], 0.05);
}
let mgr: PhysicsWorldManager;
let streamer: ChunkStreamer;
let charCtrl: any;
let playerBody: any;
let playerCollider: any;

const _qy = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
const _tv = new THREE.Vector3();

async function initPhysics(): Promise<void> {
  await RAPIER.init();
  mgr = new PhysicsWorldManager(RAPIER);
  const world = mgr.world;

  /* ground */
  const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  const landSpan = (CITY.grid * 2 + 4) * CITY.cell;
  const gx0 = -landSpan / 2, gx1 = CITY.waterX;
  world.createCollider(
    RAPIER.ColliderDesc.cuboid((gx1 - gx0) / 2, 0.5, landSpan / 2)
      .setTranslation((gx0 + gx1) / 2, -0.5, 0)
      .setCollisionGroups(collisionGroups(COLLISION.WORLD, COLLISION.ALL)),
    groundBody,
  );

  /* buildings streamed per chunk */
  streamer = new ChunkStreamer(world, scene, {
    build(cx, cz) {
      const colliders = [];
      for (const b of city.buildings) {
        if (Math.floor(b.cx / PHYS.chunkSize) !== cx || Math.floor(b.cz / PHYS.chunkSize) !== cz) continue;
        colliders.push(RAPIER.ColliderDesc
          .cuboid((b.x1 - b.x0) / 2, b.h / 2, (b.z1 - b.z0) / 2)
          .setTranslation(b.cx, b.h / 2 + 0.3, b.cz)
          .setCollisionGroups(collisionGroups(COLLISION.WORLD, COLLISION.ALL)));
      }
      if (!colliders.length) return null;
      return { object: new THREE.Group(), colliders };
    },
  }, RAPIER);

  /* player capsule + character controller */
  playerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(player.x, PLAYER_REST + 0.05, player.z),
  );
  playerCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(PLAYER.capsuleHalf, PLAYER.capsuleRadius)
      .setCollisionGroups(collisionGroups(COLLISION.PLAYER, COLLISION.WORLD | COLLISION.VEHICLE | COLLISION.PROP)),
    playerBody,
  );
  charCtrl = world.createCharacterController(PLAYER.skin);
  charCtrl.setApplyImpulsesToDynamicBodies(true);
  charCtrl.enableAutostep(0.45, 0.2, true);
  charCtrl.setMaxSlopeClimbAngle(50 * Math.PI / 180);
  charCtrl.setMinSlopeSlideAngle(30 * Math.PI / 180);

  /* cars */
  for (const c of cars) {
    if (c.type.kind === 'boat' || c.type.kind === 'air') continue;   // driven directly
    if (c.npc) {
      c.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(c.x, 0, c.z));
      world.createCollider(
        RAPIER.ColliderDesc.cuboid(c.type.halfExtents[0], c.type.halfExtents[1], c.type.halfExtents[2])
          .setTranslation(0, c.type.halfExtents[1], 0)
          .setCollisionGroups(collisionGroups(COLLISION.VEHICLE, COLLISION.WORLD | COLLISION.VEHICLE | COLLISION.PROP | COLLISION.PLAYER)),
        c.body);
    } else {
      const entry = mgr.addDynamic('car' + c.id, c.mesh, {
        shape: { kind: 'box', halfExtents: c.type.halfExtents },
        offsetY: c.type.halfExtents[1],
        lockUpright: true,
        mass: c.type.mass,
        friction: 0.02,
        restitution: 0,
        ccd: true,
        farBehavior: 'unload',
        collisionGroups: collisionGroups(COLLISION.VEHICLE, COLLISION.WORLD | COLLISION.VEHICLE | COLLISION.PROP | COLLISION.PLAYER),
      }, new THREE.Vector3(c.x, 0, c.z), quatFromYaw(c.heading));
      c.entry = entry;
      Object.defineProperty(c, 'body', { get: () => entry.body, configurable: true });
    }
  }

  /* loose crates */
  const crateGeo = new THREE.BoxGeometry(1, 1, 1);
  const crateCols = [0x9a7b4f, 0x6b7a8a, 0x8a5a5a];
  for (let i = 0; i < 24; i++) {
    const road = city.roadCenters[(Math.random() * city.roadCenters.length) | 0];
    const along = (Math.random() * 2 - 1) * (city.radius - 30);
    const side = Math.random() < 0.5 ? -1 : 1;
    const off = side * (CITY.block / 2 + 3);
    const x = Math.random() < 0.5 ? along : road + off;
    const z = Math.random() < 0.5 ? road + off : along;
    if (blockedAt(x, z, 1.2)) continue;
    const mesh = new THREE.Mesh(crateGeo, new THREE.MeshStandardMaterial({ color: crateCols[i % 3], flatShading: true }));
    scene.add(mesh);
    const entry = mgr.addDynamic('crate' + i, mesh, {
      shape: { kind: 'box', halfExtents: [0.5, 0.5, 0.5] },
      mass: 18, ccd: true, farBehavior: 'unload',
      collisionGroups: collisionGroups(COLLISION.PROP, COLLISION.WORLD | COLLISION.VEHICLE | COLLISION.PROP | COLLISION.PLAYER),
    }, new THREE.Vector3(x, 0.8, z));
    crateEntries.push(entry);
  }

  visualStreamer = new VisualStreamer(scene, (cx, cz) => city.buildChunk(cx, cz), 2, 2);
  physReady = true;
}

/* ------------------------------------------------------------------ */
/* state helpers                                                       */
/* ------------------------------------------------------------------ */
let started = false;
let gameTime = 0;
const camPos = new THREE.Vector3(0, 8, 40);
const waypoint: { x: number; z: number; car: Car | null } | null = null;
let wp: { x: number; z: number; car: Car | null } | null = null;
let wpMarker: THREE.Mesh | null = null;
let fPressed = false;
let steerSmoothed = 0;

/* waypoint ring */
{
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.12, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0x5fe3f5 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.35;
  ring.visible = false;
  scene.add(ring);
  wpMarker = ring;
}

function setWaypoint(x: number, z: number, car: Car | null): void {
  wp = { x, z, car };
  if (wpMarker) { wpMarker.visible = true; wpMarker.position.set(x, 0, z); }
}
function clearWaypoint(): void {
  wp = null;
  if (wpMarker) wpMarker.visible = false;
}

/* ------------------------------------------------------------------ */
/* missions <-> HUD <-> save                                           */
/* ------------------------------------------------------------------ */
function setObjectiveText(): void {
  const m = missions.active;
  if (!m) { hud.setObjective('No active job — open the phone (Tab) for work.'); return; }
  const step = missions.objective;
  hud.setObjective(`${m.title} — ${step?.text ?? ''}`);
}

function updateMarker(): void {
  const step = missions.objective;
  if (step && step.x !== undefined && step.z !== undefined) {
    marker.visible = true;
    marker.position.set(step.x, 0, step.z);
  } else marker.visible = false;
}

function completeMission(m: MissionDef): void {
  money += m.reward.money;
  xp += m.reward.xp;
  level = Math.max(1, Math.floor((xp / 80) ** 0.74) + 1);
  hud.setMoney(money);
  audio.chime([523, 659, 784]);
  hud.toast(`Job complete +$${m.reward.money} · +${m.reward.xp} XP`);
  setObjectiveText();
  updateMarker();
  autosave();
}

missions.onStart = (m) => { setObjectiveText(); updateMarker(); hud.toast(`Job started: ${m.title}`); };
missions.onStep = () => { setObjectiveText(); updateMarker(); audio.chime([660]); };
missions.onComplete = (m) => completeMission(m);

/* ------------------------------------------------------------------ */
/* save / load                                                         */
/* ------------------------------------------------------------------ */
function buildSave(): SaveData {
  const s = defaultSave();
  s.player = { x: player.x, z: player.z, yaw: player.yaw, money, xp, level };
  s.mission = missions.state;
  s.world = { timeOfDay: sky.timeOfDay, weather: sky.weather };
  s.settings = { preset: settingsPreset, volume: audio.volume, sensitivity: input.sensitivity };
  return s;
}

function autosave(): void { saves.save(buildSave()); }

function applySave(s: SaveData): void {
  money = s.player.money; xp = s.player.xp; level = s.player.level;
  hud.setMoney(money);
  missions.state = s.mission;
  sky.timeOfDay = s.world.timeOfDay;
  sky.setWeather(s.world.weather as any);
  input.sensitivity = s.settings.sensitivity;
  audio.setVolume(s.settings.volume);
  player.x = s.player.x; player.z = s.player.z; player.yaw = s.player.yaw;
  if (playerBody) playerBody.setTranslation({ x: player.x, y: PLAYER_REST + 0.05, z: player.z }, true);
  setObjectiveText();
  updateMarker();
}

let settingsPreset = 'balanced';

function applyPreset(p: string): void {
  settingsPreset = p;
  perf.resetScale();
  if (p === 'performance') { postfx.setEnabled(false); renderer.shadowMap.enabled = false; }
  else if (p === 'ultra') { postfx.setEnabled(true); postfx.setBloom(0.28); renderer.shadowMap.enabled = true; }
  else { postfx.setEnabled(true); postfx.setBloom(0.22); renderer.shadowMap.enabled = true; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * perf.scale);
}

/* ------------------------------------------------------------------ */
/* phone                                                               */
/* ------------------------------------------------------------------ */
const phone = new Phone({
  getPlayer: () => ({ x: player.x, z: player.z }),
  getMissionState: () => missions.state,
  startMission: (id) => { missions.start(id); },
  cancelMission: () => { missions.cancel(); setObjectiveText(); updateMarker(); },
  setWeather: (w) => sky.setWeather(w as any),
  setPreset: (p) => applyPreset(p),
  setVolume: (v) => audio.setVolume(v),
  setSensitivity: (v) => { input.sensitivity = v; },
  getStats: () => ({ money, xp, level }),
  getSettings: () => ({ preset: settingsPreset, volume: audio.volume, sensitivity: input.sensitivity, weather: sky.weather }),
  setWaypoint: (x, z) => setWaypoint(x, z, null),
});

/* ------------------------------------------------------------------ */
/* interaction: clicks                                                 */
/* ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function pickCarAt(clientX: number, clientY: number): Car | null {
  ndc.x = (clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  for (const h of hits) {
    let o: any = h.object;
    while (o) {
      if (o.userData && o.userData.car) return o.userData.car as Car;
      o = o.parent;
    }
  }
  return null;
}

function pickPedAt(clientX: number, clientY: number): any | null {
  ndc.x = (clientX / window.innerWidth) * 2 - 1;
  ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  for (const h of hits) {
    let o: any = h.object;
    while (o) {
      if (o.userData && o.userData.ped) return o.userData.ped;
      o = o.parent;
    }
  }
  return null;
}

input.onWorldClick = (cx, cy) => {
  if (!started) return;
  if (input.locked) { tryFire(); return; }      // captured mouse = shooting
  const ped = pickPedAt(cx, cy);
  if (ped && !player.inCar) {
    const line = PED_LINES[(Math.abs(Math.floor(ped.from.x + ped.from.z)) % PED_LINES.length)];
    hud.toast('“' + line + '”');
    audio.click();
    return;
  }
  const car = pickCarAt(cx, cy);
  if (car && !player.inCar) {
    if (Math.hypot(player.x - car.x, player.z - car.z) < 6) enterCar(car);
    else setWaypoint(car.x, car.z, car);
    return;
  }
  // ground click → waypoint
  ndc.x = (cx / window.innerWidth) * 2 - 1;
  ndc.y = -(cy / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(scene.children, true);
  if (hits.length) setWaypoint(hits[0].point.x, hits[0].point.z, null);
};

/* ------------------------------------------------------------------ */
/* car enter / exit                                                    */
/* ------------------------------------------------------------------ */
function enterCar(car: Car): void {
  if (!car || player.inCar) return;
  if (!car.npc && !(car as any).stolen) {
    (car as any).stolen = true;
    police.addWanted(1);
  }
  player.inCar = car;
  playerMesh.group.visible = false;
  steerSmoothed = 0;
  clearWaypoint();
  if (playerCollider) playerCollider.setEnabled(false);
  player.x = car.x; player.z = car.z; player.y = 0;
}

function exitCar(): void {
  const c = player.inCar;
  if (!c) return;
  if (c.type.kind === 'boat' && c.x > CITY.waterX + 14) { hud.toast('Sail closer to the shore to get out'); return; }
  if (c.type.kind === 'air' && (c.y ?? 0) > 4) { hud.toast('Land first'); return; }
  player.inCar = null;
  player.x = c.x + Math.cos(c.heading) * 2.6;
  player.z = c.z - Math.sin(c.heading) * 2.6;
  player.y = 0;
  if (c.type.kind === 'boat') { player.x = CITY.waterX - 6; }
  playerMesh.group.visible = true;
  if (playerBody) playerBody.setTranslation({ x: player.x, y: PLAYER_REST + 0.05, z: player.z }, true);
  if (playerCollider) playerCollider.setEnabled(true);
  if (c.body) c.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  c.speed = 0;
  steerSmoothed = 0;
}

function minimapInput() {
  const step = missions.objective;
  return {
    player: { x: player.x, z: player.z, yaw: player.yaw },
    marker: step && step.x !== undefined && step.z !== undefined ? { x: step.x, z: step.z } : null,
    waypoint: wp ? { x: wp.x, z: wp.z } : null,
    checkpoints: checkpoints.markers.filter((m) => m.visible).map((m) => ({ x: m.position.x, z: m.position.z })),
    police: police.positions(),
    missionTarget: checkpoints.targetPos(),
  };
}

/* ------------------------------------------------------------------ */
/* combat, police, checkpoints, map                                    */
/* ------------------------------------------------------------------ */
function damagePlayer(dmg: number): void {
  health = Math.max(0, health - dmg);
  hud.setHealth(health);
  if (health <= 0) {
    health = 100; hud.setHealth(100);
    if (player.inCar) exitCar();
    player.x = 0; player.z = 30; player.y = 0; player.vy = 0;
    if (playerBody) playerBody.setTranslation({ x: 0, y: PLAYER_REST + 0.05, z: 30 }, true);
    police.clearWanted();
    hud.setWanted(0);
    hud.toast('You were taken down — back at the safe house');
  }
}

function killPed(ped: any): void {
  if (ped.dead) return;
  ped.dead = true;
  ped.mesh.visible = false;
  deadPeds.push({ ped, t: gameTime + 25 });
  audio.chime([180, 120], 0.05);
}

const _fireOrigin = new THREE.Vector3();
const _fireDir = new THREE.Vector3();
let lastWantedAt = -10;

function tryFire(): void {
  if (!started || bigMapOpen) return;
  if (!weapons.canFire()) return;

  camera.getWorldPosition(_fireOrigin);
  camera.getWorldDirection(_fireDir);
  const muzzle = _fireOrigin.clone().addScaledVector(_fireDir, 0.7);
  muzzle.y -= 0.22;

  ndc.set(0, 0);
  raycaster.setFromCamera(ndc, camera);
  raycaster.far = weapons.def.range;
  const targets: THREE.Object3D[] = [
    ...peds.filter((p: any) => !p.dead).map((p) => p.mesh),
    ...cars.map((c) => c.mesh),
    ...police.cars.map((c) => c.mesh),
  ];
  const hits = raycaster.intersectObjects(targets, true);
  raycaster.far = Infinity;

  const hit = hits[0];
  const end = hit ? hit.point.clone() : _fireOrigin.clone().addScaledVector(_fireDir, weapons.def.range);
  weapons.fire(muzzle, end);
  audio.chime([320, 180], 0.05);

  if (hit) {
    let o: any = hit.object;
    while (o && !(o.userData && (o.userData.ped || o.userData.car || o.userData.police))) o = o.parent;
    if (o?.userData.ped) killPed(o.userData.ped);
    else if (o?.userData.police) o.userData.police.hp -= weapons.def.damage;
    else if (o?.userData.car) (o.userData.car as any).hp = ((o.userData.car as any).hp ?? 100) - weapons.def.damage;
  }

  if (gameTime - lastWantedAt > 1.5) {
    lastWantedAt = gameTime;
    police.addWanted(1);
  }
}

/* a car that hits a pedestrian at speed kills them and raises the wanted level */
function runOverCheck(car: Car): void {
  if (Math.abs(car.speed) < 6) return;
  for (const p of peds as any[]) {
    if (p.dead) continue;
    const dx = p.mesh.position.x - car.x, dz = p.mesh.position.z - car.z;
    if (dx * dx + dz * dz < 5) {
      killPed(p);
      police.addWanted(1);
    }
  }
}

police.onRam = (dmg) => damagePlayer(dmg);
checkpoints.onStart = (d) => { hud.toast('Mission started — ' + d.name); audio.chime([660]); };
checkpoints.onComplete = (d) => {
  money += d.reward;
  hud.setMoney(money);
  hud.toast('Mission complete  +$' + d.reward);
  audio.chime([523, 659, 784]);
};
checkpoints.onFail = (d) => hud.toast('Mission failed — ' + d.name);

/* ------------------------------------------------------------------ */
/* main loop                                                           */
/* ------------------------------------------------------------------ */
const clock = new THREE.Clock();
let frames = 0;

function updateCamera(dt: number, idle: boolean): void {
  const inCar = !!player.inCar;
  const dist = inCar ? 12 : 8;
  const height = inCar ? 4.4 : 3.8;
  const px = player.x, pz = player.z, py = player.y;
  const cosP = Math.cos(input.camPitch), sinP = Math.sin(input.camPitch);

  let d = dist, tx = px, tz = pz;
  for (let i = 0; i < 5; i++) {
    tx = px + Math.sin(input.camYaw) * d * cosP;
    tz = pz + Math.cos(input.camYaw) * d * cosP;
    if (!blockedAt(tx, tz, 1.0)) break;
    d *= 0.7;
  }
  const ty = py + height + sinP * d;
  const k = idle ? 1 : (1 - Math.exp(-dt * 12));
  camPos.x += (tx - camPos.x) * k;
  camPos.y += (ty - camPos.y) * k;
  camPos.z += (tz - camPos.z) * k;
  camera.position.copy(camPos);
  camera.lookAt(px, py + 1.5, pz);
}

function animate(): void {
  requestAnimationFrame(animate);
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.08);
  gameTime += dt;
  perf.update(rawDt);          // reads last frame's counters …
  renderer.info.reset();       // … then clears them for this frame's passes

  /* full-screen map (M) pauses the simulation while it is open */
  if (bigMapOpen) {
    const bm = document.getElementById('bigMapCanvas') as HTMLCanvasElement | null;
    if (bm) hud.drawBigMap(bm, minimapInput());
    postfx.render(dt, () => renderer.render(scene, camera));
    return;
  }

  if (!started) {
    input.camYaw += dt * 0.06;
    updateCamera(dt, true);
    sky.update(dt, camera.position);
    postfx.render(dt, () => renderer.render(scene, camera));
    return;
  }

  sky.update(dt, camera.position);
  // traffic lights cycle together: 8 s green, 1.5 s amber, rest red
  {
    const phase = gameTime % 15.5;
    city.traffic.green.emissiveIntensity = phase < 8 ? 2.4 : 0.05;
    city.traffic.amber.emissiveIntensity = phase >= 8 && phase < 9.5 ? 2.6 : 0.05;
    city.traffic.red.emissiveIntensity = phase >= 9.5 ? 2.4 : 0.05;
  }
  if (visualStreamer) visualStreamer.update(_tv);
  audio.setRain(sky.wetnessLevel);
  hud.setClock(sky.timeOfDay, sky.weather);

  /* keep the shadow camera centred on the player */
  sun.position.set(player.x + 80, 140, player.z + 60);
  sun.target.position.set(player.x, 0, player.z);
  sun.target.updateMatrixWorld();

  /* ---- on foot ---- */
  if (!player.inCar) {
    const fwdX = -Math.sin(input.camYaw), fwdZ = -Math.cos(input.camYaw);
    const rightX = Math.cos(input.camYaw), rightZ = -Math.sin(input.camYaw);
    let mx = 0, mz = 0;
    if (input.keys.KeyW) { mx += fwdX; mz += fwdZ; }
    if (input.keys.KeyS) { mx -= fwdX; mz -= fwdZ; }
    if (input.keys.KeyD) { mx += rightX; mz += rightZ; }
    if (input.keys.KeyA) { mx -= rightX; mz -= rightZ; }

    if (mx !== 0 || mz !== 0) clearWaypoint();

    if (mx === 0 && mz === 0 && wp) {
      const dx = wp.x - player.x, dz = wp.z - player.z;
      const d = Math.hypot(dx, dz);
      if (d < (wp.car ? 2.4 : 1.0)) {
        const target = wp.car;
        clearWaypoint();
        if (target && !player.inCar) enterCar(target);
      } else { mx = dx / d; mz = dz / d; }
    }

    const len = Math.hypot(mx, mz);
    const moving = len > 0.001;
    if (moving) { mx /= len; mz /= len; }
    const speed = (input.keys.ShiftLeft || input.keys.ShiftRight) ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (moving) player.yaw = Math.atan2(mx, mz);

    if (input.keys.Space && player.onGround) { player.vy = PLAYER.jumpSpeed; player.onGround = false; }
    /* jetpack — Page Up / Page Down or the on-screen buttons */
    if (input.keys.PageUp || btnFlyUp) { player.vy = 9; player.onGround = false; }
    if (input.keys.PageDown || btnFlyDown) { player.vy = -9; }
    player.vy -= PLAYER.gravity * dt;
    if (player.vy < -30) player.vy = -30;

    if (physReady) {
      charCtrl.computeColliderMovement(playerCollider, {
        x: mx * speed * dt,
        y: Math.max(player.vy * dt, -0.35),
        z: mz * speed * dt,
      });
      const mv = charCtrl.computedMovement();
      const t = playerBody.translation();
      playerBody.setNextKinematicTranslation({ x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z });
      player.onGround = charCtrl.computedGrounded();
      if (player.onGround && player.vy < 0) player.vy = 0;
    }

    const sw = moving ? Math.sin(gameTime * 9) * 0.55 : 0;
    playerMesh.legL.rotation.x = sw;
    playerMesh.legR.rotation.x = -sw;
    playerMesh.armL.rotation.x = -sw * 0.8;
    playerMesh.armR.rotation.x = sw * 0.8;
  }

  /* ---- driving ---- */
  if (player.inCar) {
    const car = player.inCar;
    const throttle = (input.keys.KeyW ? 1 : 0) - (input.keys.KeyS ? 1 : 0);
    const steerInput = (input.keys.KeyA ? 1 : 0) - (input.keys.KeyD ? 1 : 0);
    steerSmoothed += (steerInput - steerSmoothed) * Math.min(1, dt * 7);

    const MAX = car.type.topSpeed;
    if (throttle > 0) car.speed += car.type.accel * (1 - Math.max(0, car.speed) / MAX) * dt;
    else if (throttle < 0) {
      if (car.speed > 0.4) car.speed -= car.type.brake * dt;
      else car.speed -= 10 * dt;
    } else {
      car.speed -= car.speed * 1.3 * dt;
      if (Math.abs(car.speed) < 0.12) car.speed = 0;
    }
    car.speed = Math.max(-car.type.reverseSpeed, Math.min(MAX, car.speed));

    if (Math.abs(car.speed) > 0.15) {
      const grip = Math.min(1, Math.abs(car.speed) / 7);
      car.heading += steerSmoothed * dt * car.type.steerRate * grip * Math.sign(car.speed);
    }

    if (car.type.kind === 'boat' || car.type.kind === 'air') {
      /* boats and aircraft move directly (no rigid body) */
      const fwX = Math.sin(car.heading), fwZ = Math.cos(car.heading);
      car.x += fwX * car.speed * dt;
      car.z += fwZ * car.speed * dt;

      if (car.type.kind === 'air') {
        if (input.keys.Space) car.y = (car.y ?? 0) + 9 * dt;
        if (input.keys.ShiftLeft || input.keys.ShiftRight) car.y = Math.max(0, (car.y ?? 0) - 9 * dt);
        car.y = Math.min(140, car.y ?? 0);
      } else {
        car.y = 0.15;
        car.x = Math.max(CITY.waterX + 4, car.x);      // stay off the land
        car.z = Math.max(-1200, Math.min(1200, car.z));
      }

      car.mesh.position.set(car.x, car.y ?? 0, car.z);
      car.mesh.rotation.y = car.heading;
      player.x = car.x; player.z = car.z; player.y = car.type.kind === 'air' ? (car.y ?? 0) : 0;
    } else if (car.body) {
      const fwX = Math.sin(car.heading), fwZ = Math.cos(car.heading);
      const lv = car.body.linvel();
      car.body.setLinvel({ x: fwX * car.speed, y: lv.y, z: fwZ * car.speed }, true);
      _qy.setFromAxisAngle(_up, car.heading);
      car.body.setRotation({ x: _qy.x, y: _qy.y, z: _qy.z, w: _qy.w }, true);
    }

    runOverCheck(car);
    audio.setEngine(car.speed, true);

    /* chase camera sits behind the car; reversing (S) or the C key flips to a front-facing rear view */
    const reversing = car.speed < -0.5;
    const rear = camRear || reversing;
    const want = car.heading + (rear ? 0 : Math.PI);
    let diff = want - input.camYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    input.camYaw += diff * Math.min(1, dt * 3);
  } else {
    audio.setEngine(0, false);
  }

  /* ---- traffic ---- */
  for (const nc of npcCars) {
    const d = nc.dir ?? 1;
    let blockedAhead = false;
    const aheadX = nc.x + (nc.axis === 'x' ? d * 7 : 0);
    const aheadZ = nc.z + (nc.axis === 'z' ? d * 7 : 0);
    if (player.inCar && Math.hypot(player.inCar.x - aheadX, player.inCar.z - aheadZ) < 5.5) blockedAhead = true;
    for (const other of npcCars) {
      if (other === nc) continue;
      if (Math.hypot(other.x - aheadX, other.z - aheadZ) < 5) { blockedAhead = true; break; }
    }
    const targetSpeed = blockedAhead ? 0 : (nc.cruise ?? 8);
    nc.speed += (targetSpeed - nc.speed) * Math.min(1, dt * 2.4);
    if (nc.axis === 'x') {
      nc.x += d * nc.speed * dt;
      if (nc.x > city.radius + 25) nc.x = -(city.radius + 25);
      if (nc.x < -(city.radius + 25)) nc.x = city.radius + 25;
    } else {
      nc.z += d * nc.speed * dt;
      if (nc.z > city.radius + 25) nc.z = -(city.radius + 25);
      if (nc.z < -(city.radius + 25)) nc.z = city.radius + 25;
    }
    nc.mesh.position.set(nc.x, 0, nc.z);
    if (nc.body) {
      nc.body.setNextKinematicTranslation({ x: nc.x, y: 0, z: nc.z });
      _qy.setFromAxisAngle(_up, nc.heading);
      nc.body.setNextKinematicRotation({ x: _qy.x, y: _qy.y, z: _qy.z, w: _qy.w });
    }
  }

  /* ---- pedestrians ---- */
  updatePeds(peds, dt, gameTime);

  /* ---- physics step ---- */
  if (physReady) {
    _tv.set(player.x, player.y + PLAYER_HALF, player.z);
    mgr.step(dt, _tv);

    if (!player.inCar) {
      let pt = playerBody.translation();
      if (player.onGround && pt.y < PLAYER_REST - 0.001) {
        playerBody.setTranslation({ x: pt.x, y: PLAYER_REST, z: pt.z }, true);
        pt = playerBody.translation();
      }
      player.x = pt.x; player.z = pt.z; player.y = pt.y - PLAYER_REST;
      player.x = Math.max(-city.radius, Math.min(CITY.waterX - 1, player.x));
      player.z = Math.max(-city.radius, Math.min(city.radius, player.z));
      playerMesh.group.position.set(player.x, player.y, player.z);
      playerMesh.group.rotation.y = player.yaw;
    } else if (player.inCar.body) {
      const cb = player.inCar.body;
      const ct = cb.translation(), cr = cb.rotation(), clv = cb.linvel();
      const ccar = player.inCar;
      ccar.x = ct.x; ccar.z = ct.z;
      ccar.heading = 2 * Math.atan2(cr.y, cr.w);
      ccar.speed = clv.x * Math.sin(ccar.heading) + clv.z * Math.cos(ccar.heading);
      player.x = ccar.x; player.z = ccar.z; player.yaw = ccar.heading;
    }

    /* destructible props: a hard impact (car hit, long fall) shatters a crate */
    for (const e of crateEntries) {
      if (!e.body || e.unloaded) continue;
      const lv = e.body.linvel();
      const sp2 = lv.x * lv.x + lv.y * lv.y + lv.z * lv.z;
      if (sp2 > 49) smashCrate(e);
    }

    mgr.syncMeshes();
    streamer.update(_tv);
    streamer.flush();
  }

  /* ---- interaction prompt ---- */
  let near: Car | null = null;
  let nearScore = Infinity;
  if (!player.inCar) {
    for (const c of cars) {
      if (c.npc) continue;
      const reach = (c.type.kind === 'boat' || c.type.kind === 'air') ? 11 : 4.2;
      const d2 = (c.x - player.x) ** 2 + (c.z - player.z) ** 2;
      if (d2 < reach * reach) {
        const score = d2 / (reach * reach);
        if (score < nearScore) { nearScore = score; near = c; }
      }
    }
  }
  if (player.inCar) hud.prompt('F — get out');
  else if (near) hud.prompt('F — get in the car');
  else hud.prompt(null);

  if (input.keys.KeyF && !fPressed) {
    fPressed = true;
    if (player.inCar) exitCar();
    else if (near) enterCar(near);
  }
  if (!input.keys.KeyF) fPressed = false;

  /* ---- speedometer ---- */
  hud.speed(player.inCar ? Math.abs(player.inCar.speed) * 3.6 : null);

  /* ---- mission ---- */
  missions.update({ x: player.x, z: player.z }, !!player.inCar);
  updateMarker();
  marker.rotation.y += dt * 0.8;
  if (wpMarker && wpMarker.visible) wpMarker.rotation.y += dt * 1.6;

  /* ---- combat, police, checkpoints, radio ---- */
  weapons.update(dt);
  if (input.locked && input.mouseDown && weapons.def.auto) tryFire();

  police.update(dt, player.x, player.z, gameTime);
  hud.setWanted(police.wanted);

  checkpoints.update(dt, player.x, player.z);
  const cpActive = checkpoints.active;
  hud.missionBanner(cpActive ? cpActive.def.name : null, cpActive ? cpActive.timeLeft : null);

  radio.update(dt);

  for (let i = deadPeds.length - 1; i >= 0; i--) {
    if (gameTime > deadPeds[i].t) {
      deadPeds[i].ped.dead = false;
      deadPeds[i].ped.mesh.visible = true;
      deadPeds.splice(i, 1);
    }
  }

  /* ---- camera + minimap ---- */
  updateCamera(dt, false);
  frames++;
  if (frames % 3 === 0) {
    const step = missions.objective;
    hud.drawMinimap(minimapInput());
  }

  postfx.render(dt, () => renderer.render(scene, camera));
}

/* ------------------------------------------------------------------ */
/* UI wiring                                                           */
/* ------------------------------------------------------------------ */
const startEl = document.getElementById('start')!;
const pauseEl = document.getElementById('pause')!;
const continueBtn = document.getElementById('continueBtn') as HTMLButtonElement;

function beginPlay(): void {
  started = true;
  startEl.classList.add('hidden');
  audio.start();
  if (audio.context && audio.masterOut) radio.attach(audio.context, audio.masterOut);
  // the mouse stays free so the toolbar / phone are clickable; clicking the
  // canvas captures the pointer for look control (Esc releases it again)
  setTimeout(() => document.getElementById('hint')?.classList.add('fade'), 14000);
  setObjectiveText();
  updateMarker();
}

document.getElementById('playBtn')!.addEventListener('click', () => {
  if (!physReady) return;
  missions.state = { activeId: null, stepIndex: 0, completed: [] };
  missions.start(MISSIONS[0].id);
  beginPlay();
});

continueBtn.addEventListener('click', () => {
  if (!physReady) return;
  const s = saves.load();
  if (s) applySave(s);
  beginPlay();
});
if (!saves.hasSave()) continueBtn.disabled = true;

document.getElementById('resumeBtn')!.addEventListener('click', () => {
  pauseEl.classList.add('hidden');
});
document.getElementById('saveBtn')!.addEventListener('click', () => {
  autosave();
  hud.toast('Game saved');
});
document.getElementById('phoneBtn')!.addEventListener('click', () => phone.toggle());

input.onLockChange = (locked) => {
  if (!started) return;
  if (locked) pauseEl.classList.add('hidden');
  else if (!phone.open) pauseEl.classList.remove('hidden');
  document.getElementById('cross')?.classList.toggle('on', locked);
};

function toggleBigMap(): void {
  bigMapOpen = !bigMapOpen;
  document.getElementById('bigMap')?.classList.toggle('hidden', !bigMapOpen);
  if (bigMapOpen && document.pointerLockElement) document.exitPointerLock();
}

function cycleRadio(): void {
  const label = radio.cycle();
  hud.toast('Radio: ' + label);
  const btn = document.getElementById('btnRadio');
  if (btn) (btn.querySelector('small') as HTMLElement).textContent = 'RADIO · ' + label;
}

function toggleCam(): void {
  camRear = !camRear;
  document.getElementById('btnCam')?.classList.toggle('on', camRear);
  hud.toast(camRear ? 'Camera: rear view' : 'Camera: chase view');
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') { e.preventDefault(); if (started) phone.toggle(); }
  if (e.code === 'Escape' && phone.open) phone.toggle();
  if (e.code === 'KeyM' && started) { e.preventDefault(); toggleBigMap(); }
  if (e.code === 'KeyC' && started) toggleCam();
  if (e.code === 'KeyR' && started) cycleRadio();
  if (e.code === 'Digit1' && started) selectWeapon('pistol');
  if (e.code === 'Digit2' && started) selectWeapon('rifle');
  if (e.code === 'KeyE' && started) { /* same as F */ input.keys.KeyF = true; setTimeout(() => { input.keys.KeyF = false; }, 80); }
});

function selectWeapon(id: 'pistol' | 'rifle'): void {
  weapons.select(id);
  document.getElementById('btnPistol')?.classList.toggle('on', id === 'pistol');
  document.getElementById('btnRifle')?.classList.toggle('on', id === 'rifle');
  hud.toast('Weapon: ' + weapons.def.name);
}

/* ---------- on-screen action bar ---------- */
const bindClick = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener('click', fn);
bindClick('btnMap', toggleBigMap);
document.getElementById('bigMap')?.addEventListener('click', () => { if (bigMapOpen) toggleBigMap(); });
bindClick('btnCam', toggleCam);
bindClick('btnPistol', () => selectWeapon('pistol'));
bindClick('btnRifle', () => selectWeapon('rifle'));
bindClick('btnFire', () => tryFire());
bindClick('btnRadio', cycleRadio);
bindClick('btnClear', () => { police.clearWanted(); hud.setWanted(0); hud.toast('Wanted level cleared'); });
bindClick('btnCar', () => { input.keys.KeyF = true; setTimeout(() => { input.keys.KeyF = false; }, 80); });
bindClick('btnNext', () => {
  const target = checkpoints.nearestStart(player.x, player.z);
  if (target) {
    if (player.inCar) exitCar();
    player.x = target.x; player.z = target.z;
    if (playerBody) playerBody.setTranslation({ x: target.x, y: PLAYER_REST + 0.05, z: target.z }, true);
    hud.toast('Teleported to the nearest mission checkpoint');
  } else hud.toast('No mission checkpoints left');
});
{
  const up = document.getElementById('btnFlyUp');
  const down = document.getElementById('btnFlyDown');
  up?.addEventListener('pointerdown', () => { btnFlyUp = true; up.classList.add('on'); });
  up?.addEventListener('pointerup', () => { btnFlyUp = false; up.classList.remove('on'); });
  up?.addEventListener('pointerleave', () => { btnFlyUp = false; up.classList.remove('on'); });
  down?.addEventListener('pointerdown', () => { btnFlyDown = true; down.classList.add('on'); });
  down?.addEventListener('pointerup', () => { btnFlyDown = false; down.classList.remove('on'); });
  down?.addEventListener('pointerleave', () => { btnFlyDown = false; down.classList.remove('on'); });
}

document.getElementById('soundBtn')?.addEventListener('click', () => {
  audio.setEnabled(!audio.enabled);
  document.getElementById('soundBtn')!.classList.toggle('off', !audio.enabled);
});

/* on-screen toolbar: phone, map, sound, pause — so nothing needs a keyboard */
document.getElementById('tbPhone')?.addEventListener('click', () => { audio.click(); phone.toggle(); });
document.getElementById('tbMap')?.addEventListener('click', () => {
  audio.click();
  if (!phone.open) phone.toggle();
  phone.showTab('map');
});
document.getElementById('tbSound')?.addEventListener('click', () => {
  audio.setEnabled(!audio.enabled);
  document.getElementById('tbSound')?.classList.toggle('off', !audio.enabled);
});
document.getElementById('tbMenu')?.addEventListener('click', () => {
  audio.click();
  if (document.pointerLockElement) document.exitPointerLock();
  pauseEl.classList.toggle('hidden');
});

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */
hud.setMoney(0);
hud.setHealth(100);
hud.setWanted(0);
hud.setObjective('Loading the city…');
animate();

initPhysics().then(() => {
  hud.setObjective('No active job — open the phone (Tab) for work.');
  // first mission auto-starts so there is always something to do
  missions.start(MISSIONS[0].id);
}).catch((err) => {
  console.error('[NEON] physics init failed', err);
  hud.setObjective('Physics failed to load: ' + err);
});

/* debug handle (used by the test harness) */
(window as any).__neon = {
  player, cars, missions, get money() { return money; },
  phys: () => ({ ready: physReady, bodies: mgr ? mgr.size : 0, chunks: streamer ? streamer.stats.loadedChunks : 0, tiers: mgr ? { ...mgr.stats } : null }),
  visual: () => (visualStreamer ? { ...visualStreamer.stats } : null),
  teleport: (x: number, z: number) => { player.x = x; player.z = z; if (playerBody) playerBody.setTranslation({ x, y: PLAYER_REST + 0.05, z }, true); },
  enter: () => { const c = cars.find((c) => !c.npc); if (c) enterCar(c); },
  exit: exitCar,
  save: () => autosave(),
  phone, sky, input,
  MISSIONS_BY_ID,
  weapons, police, checkpoints, radio,
  get health() { return health; },
  fire: tryFire,
  bigMap: () => bigMapOpen,
  selectWeapon,
  toggleBigMap, toggleCam, cycleRadio,
};
