import * as THREE from 'three';
import { groundHeight } from './world.js';

const GEAR_RATIOS = {
  8: [9.6, 7.2, 5.4, 4.1, 3.1, 2.3, 1.7, 1.0],
  12: [14.2, 11.2, 8.8, 6.9, 5.4, 4.3, 3.4, 2.7, 2.1, 1.65, 1.3, 1.0],
  16: [16.2, 13.4, 11.2, 9.4, 7.8, 6.5, 5.4, 4.5, 3.7, 3.05, 2.5, 2.05, 1.68, 1.38, 1.14, 1.0],
};

const G = 9.81;

function torqueAt(rpm, peak) {
  if (rpm < 500) return peak * 0.55;
  if (rpm < 1100) return peak * (0.55 + 0.45 * ((rpm - 500) / 600));
  if (rpm < 1500) return peak;
  if (rpm < 2400) return peak * (1 - 0.45 * ((rpm - 1500) / 900));
  return peak * 0.15;
}

// ---------------------------------------------------------------------------
// Truck physics (heavy-vehicle model, deterministic per call: frame-rate safe)
// ---------------------------------------------------------------------------
export class TruckPhysics {
  constructor(spec, opts = {}) {
    this.spec = spec;
    this.x = opts.x ?? 0;
    this.z = opts.z ?? 0;
    this.yaw = opts.yaw ?? 0;
    this.speed = 0;
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
    this.clutch = 0;
    this.retarder = 0;
    this.rpm = 600;
    this.gear = 1;
    this.transmission = 'auto';
    this.shiftTimer = 0;
    this.airPressure = 8.5;
    this.trailerAngle = 0;
    this.trailer = null;
    this.mass = spec.mass;
    this.fuel = spec.fuelTank;
    this.fuelUsed = 0;
    this.odometer = 0;
    this.condition = { engine: 100, tires: 100, brakes: 100, suspension: 100, body: 100 };
    this.cargoDamage = 0;
    this.jackknifed = false;
    this.engineOn = true;
    this.wheelSpin = 0;      // 0..1 traction loss indicator
    this.wheelSlip = 0;
    this.brakeTemp = 20;     // deg C, for brake fade
    this.grind = 0;          // clutch grind timer (manual)
    this.pitch = 0;
    this.roll = 0;
    this.bob = 0;
    this.gforceLong = 0;
    this.gforceLat = 0;
    this.lastCollision = 0;
    this.upgrades = { engine: 0, transmission: 0, tires: 0, chassis: 0 };
    this.stats = { harshBrakes: 0, maxSpeed: 0, collisions: 0, shifts: 0 };
    this._suspVel = 0;
    this.gearRatios = GEAR_RATIOS[spec.gears] || GEAR_RATIOS[12];
  }

  applyUpgrades(u) {
    if (!u) return;
    this.upgrades = { engine: 0, transmission: 0, tires: 0, chassis: 0, ...u };
  }

  get powerMul() { return 1 + this.upgrades.engine * 0.12; }
  get gripMul() { return 1 + this.upgrades.tires * 0.07; }
  get shiftSpeedMul() { return 1 + this.upgrades.transmission * 0.35; }

  attachTrailer(trailerSpec, cargoSpec, cargoMass) {
    this.trailer = {
      spec: trailerSpec,
      cargo: cargoSpec,
      cargoMass: cargoMass,
      mass: trailerSpec.tare + cargoMass,
      length: trailerSpec.shape === 'low' ? 11.5 : 12.2,
      yaw: this.yaw,
    };
    this.trailerAngle = 0;
    this.mass = this.spec.mass + this.trailer.mass;
  }

  detachTrailer() {
    this.trailer = null;
    this.mass = this.spec.mass;
    this.trailerAngle = 0;
  }

  get kmh() { return Math.abs(this.speed) * 3.6; }

  get gearRatio() {
    if (this.gear === 0) return 0;
    if (this.gear === -1) return -this.gearRatios[0] * 0.85;
    return this.gearRatios[Math.min(this.gear - 1, this.gearRatios.length - 1)];
  }

  shiftUp() {
    if (this.shiftTimer > 0) return;
    if (this.transmission === 'manual' && this.clutch < 0.5) { this._grind(); return; }
    if (this.gear < this.gearRatios.length) {
      this.gear = Math.max(1, this.gear) + 1;
      this.shiftTimer = 0.45 / this.shiftSpeedMul;
      this.stats.shifts++;
    }
  }
  shiftDown() {
    if (this.shiftTimer > 0) return;
    if (this.transmission === 'manual' && this.clutch < 0.5) { this._grind(); return; }
    if (this.gear > 1) {
      this.gear -= 1;
      this.shiftTimer = 0.35 / this.shiftSpeedMul;
      this.stats.shifts++;
    }
  }
  toggleReverse() {
    if (this.shiftTimer > 0) return;
    if (this.transmission === 'manual' && this.clutch < 0.5) { this._grind(); return; }
    if (this.gear === -1) this.gear = 1;
    else if (Math.abs(this.speed) < 1.2) this.gear = -1;
    this.shiftTimer = 0.4;
  }
  _grind() {
    this.grind = 0.5;
    this.applyDamage('engine', 0.4);
  }

  /** input: {throttle, brake, steer, clutch, retarder, handbrake, shiftUp, shiftDown, reverse} */
  update(dt, input, world, surface) {
    const spec = this.spec;
    dt = Math.min(dt, 0.05);

    this.throttle = input.throttle;
    this.brake = input.brake;
    this.clutch = input.clutch;
    this.retarder = input.retarder;

    // --- steering: speed sensitive, self centring ---
    const speedFactor = 1 - Math.min(0.72, Math.abs(this.speed) / 55);
    const maxSteer = spec.steerLock * speedFactor;
    const target = input.steer * maxSteer;
    const steerRate = (input.steer !== 0 ? 2.2 : 4.5) * dt;
    this.steer += THREE.MathUtils.clamp(target - this.steer, -steerRate, steerRate);

    // --- gearbox ---
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    if (this.grind > 0) this.grind -= dt;
    if (input.shiftUp) this.shiftUp();
    if (input.shiftDown) this.shiftDown();
    if (input.reverse) this.toggleReverse();

    const ratio = this.gearRatio;
    const wheelR = spec.wheelRadius;
    const finalDrive = spec.finalDrive;
    const wheelOmega = this.speed / wheelR;
    let targetRpm = Math.abs(wheelOmega) * Math.abs(ratio) * finalDrive * (60 / (2 * Math.PI));
    targetRpm = THREE.MathUtils.clamp(targetRpm, 600, 2500);

    if (this.transmission === 'auto' && this.shiftTimer <= 0) {
      if (targetRpm > 1750 && this.gear > 0 && this.gear < this.gearRatios.length) this.shiftUp();
      else if (targetRpm < 1050 && this.gear > 1) this.shiftDown();
    }

    const engaged = this.clutch < 0.35;
    const idleRpm = 600;
    const desiredRpm = engaged ? Math.max(idleRpm, targetRpm) : idleRpm + this.throttle * 900;
    this.rpm += (desiredRpm - this.rpm) * Math.min(1, dt * 6);

    // --- engine force ---
    let engineForce = 0;
    let wantedForce = 0;
    if (this.engineOn && ratio !== 0 && engaged) {
      const tq = torqueAt(this.rpm, spec.torque) * this.powerMul * this.throttle;
      wantedForce = (tq * Math.abs(ratio) * finalDrive * 0.9) / wheelR;
      if (ratio < 0) wantedForce = -wantedForce;
      wantedForce *= 0.55 + 0.45 * (this.condition.engine / 100);
    }

    // --- traction limit (tyres, load, surface) ---
    const mu = this._grip(surface);
    const driveShare = 0.55 + this.upgrades.chassis * 0.015;
    const maxTraction = mu * this.mass * G * driveShare;
    engineForce = THREE.MathUtils.clamp(wantedForce, -maxTraction, maxTraction);
    const slipNow = Math.abs(wantedForce) > maxTraction && Math.abs(wantedForce) > 1000 ? 1 : 0;
    this.wheelSpin += (slipNow - this.wheelSpin) * Math.min(1, dt * 8);
    this.wheelSlip = this.wheelSpin;

    // --- resistances ---
    const drag = 0.5 * 1.2 * 0.72 * 9.5 * this.speed * Math.abs(this.speed);
    const rolling = 0.0072 * this.mass * G * Math.sign(this.speed);
    const grade = this._grade(world, this.x, this.z, this.yaw);
    const gradeForce = this.mass * G * Math.sin(grade);

    // --- brakes (air pressure, ABS clamp, brake fade) ---
    let brakeForce = 0;
    const brakeInput = input.handbrake ? 1 : this.brake;
    if (brakeInput > 0) {
      const cond = 0.5 + 0.5 * (this.condition.brakes / 100);
      const fade = 1 - THREE.MathUtils.clamp((this.brakeTemp - 75) / 120, 0, 0.45);
      const absLimit = mu * this.mass * G * 0.92;
      brakeForce = Math.min(brakeInput * this.mass * G * 0.62 * cond * fade, absLimit);
      this.airPressure -= brakeInput * dt * 0.28;
      if (this.airPressure < 4.5) brakeForce *= 0.5;
      this.brakeTemp += brakeInput * Math.abs(this.speed) * dt * 0.9;
    } else {
      this.airPressure = Math.min(8.5, this.airPressure + dt * 0.9);
    }
    this.brakeTemp = Math.max(20, this.brakeTemp - dt * (1.2 + Math.abs(this.speed) * 0.25));

    // --- engine brake + retarder ---
    const retarderForce = this.retarder * this.mass * G * 0.12 * (this.condition.brakes / 100);
    const engineBrake = this.throttle < 0.05 && this.speed > 1 ? this.mass * G * 0.03 * (this.rpm / 1500) : 0;

    let accel = (engineForce - drag - rolling - gradeForce - Math.sign(this.speed) * (brakeForce + retarderForce + engineBrake)) / this.mass;
    if (Math.abs(this.speed) < 0.15 && (this.brake > 0 || input.handbrake) && this.throttle < 0.05) {
      this.speed = 0;
      accel = 0;
    }
    this.gforceLong = accel / G;
    this.speed += accel * dt;

    // --- yaw (trailer mass adds understeer) ---
    const understeer = this.trailer ? 1 / (1 + this.trailer.mass / this.mass * 0.35) : 1;
    const yawRate = (this.speed * Math.tan(this.steer) / spec.wheelbase) * understeer;
    this.yaw += yawRate * dt;
    this.gforceLat = (this.speed * yawRate) / G;

    this.x += Math.sin(this.yaw) * this.speed * dt;
    this.z += Math.cos(this.yaw) * this.speed * dt;

    // --- trailer articulation ---
    if (this.trailer) {
      const L = this.trailer.length;
      const trYawRate = (-this.speed / L) * Math.sin(this.trailerAngle);
      this.trailerAngle += (trYawRate - yawRate) * dt;
      this.trailer.yaw = this.yaw + this.trailerAngle;
      if (Math.abs(this.trailerAngle) > 1.35) {
        this.jackknifed = true;
        this.speed *= 0.96;
      } else if (Math.abs(this.trailerAngle) < 0.8) {
        this.jackknifed = false;
      }
    }

    // --- fuel ---
    const dist = Math.abs(this.speed) * dt;
    this.odometer += dist;
    const lPerM = (spec.consumption / 100) * (0.7 + 0.5 * this.throttle + (this.trailer ? 0.25 : 0));
    const burn = (dist * lPerM) / 1000 + dt * 0.0006 * (this.rpm / 600);
    this.fuel = Math.max(0, this.fuel - burn);
    this.fuelUsed += burn;

    // --- suspension / body attitude ---
    this._suspVel += (-this.gforceLong * 0.55 - this.bob) * dt * 12;
    this._suspVel *= Math.max(0, 1 - dt * 5);
    this.bob += this._suspVel * dt * 0.6;
    this.pitch += (-this.gforceLong * 0.02 - this.pitch) * dt * 4;
    this.roll += (this.gforceLat * 0.025 - this.roll) * dt * 4;

    this.stats.maxSpeed = Math.max(this.stats.maxSpeed, this.kmh);
    if (this.brake > 0.8 && this.speed > 10) this.stats.harshBrakes += dt;

    if (this.trailer && this.trailer.cargo) {
      const frag = this.trailer.cargo.fragile ?? 0.3;
      const harsh = Math.max(0, Math.abs(this.gforceLong) - 0.45) * frag;
      this.cargoDamage = Math.min(100, this.cargoDamage + harsh * dt * 22);
    }

    return { accel, yawRate };
  }

  _grip(surface) {
    let mu = 0.85;
    if (surface === 'wet') mu = 0.68;
    if (surface === 'snow') mu = 0.42;
    if (surface === 'ice') mu = 0.28;
    if (surface === 'grass') mu = 0.55;
    return mu * (0.65 + 0.35 * (this.condition.tires / 100)) * this.gripMul;
  }

  _grade(world, x, z, yaw) {
    const ahead = 6;
    const h1 = groundHeight(x + Math.sin(yaw) * ahead, z + Math.cos(yaw) * ahead);
    const h0 = groundHeight(x - Math.sin(yaw) * ahead, z - Math.cos(yaw) * ahead);
    return Math.atan2(h1 - h0, ahead * 2);
  }

  applyDamage(kind, amount) {
    this.condition[kind] = Math.max(0, this.condition[kind] - amount);
  }

  repairAll() {
    for (const k in this.condition) this.condition[k] = 100;
    this.cargoDamage = 0;
    this.airPressure = 8.5;
    this.brakeTemp = 20;
  }
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------
function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.45, metalness: opts.metal ?? 0.35, ...opts });
}

function box(w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function cyl(r1, r2, h, seg, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  return mesh;
}

// instrument cluster texture (speed + rpm dials drawn on a canvas)
function makeClusterTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#05090d';
  g.fillRect(0, 0, 256, 96);
  for (const cx of [64, 192]) {
    g.strokeStyle = '#2fd0ff';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, 48, 34, Math.PI * 0.75, Math.PI * 2.25);
    g.stroke();
    g.fillStyle = '#2fd0ff';
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
      g.fillRect(cx + Math.cos(a) * 30 - 1, 48 + Math.sin(a) * 30 - 1, 3, 3);
    }
  }
  g.fillStyle = '#f5b942';
  g.font = 'bold 13px sans-serif';
  g.textAlign = 'center';
  g.fillText('km/h', 64, 90);
  g.fillText('x1000 rpm', 192, 90);
  const t = new THREE.CanvasTexture(c);
  return t;
}

// ---------------------------------------------------------------------------
// Truck model builder (detailed, original low-poly art from primitives)
// ---------------------------------------------------------------------------
export function buildTruckModel(spec, paintHex) {
  const g = new THREE.Group();
  const paint = mat(paintHex ?? spec.paint, { rough: 0.25, metal: 0.55 });
  const paintDark = mat(new THREE.Color(paintHex ?? spec.paint).multiplyScalar(0.75), { rough: 0.35, metal: 0.5 });
  const dark = mat(0x14161a, { rough: 0.6, metal: 0.3 });
  const chrome = mat(0xc9ced6, { rough: 0.18, metal: 0.95 });
  const rubber = mat(0x0e0f11, { rough: 0.95, metal: 0.0 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.06, metalness: 0.85, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff0b0, emissiveIntensity: 1.5 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8b0f0f, emissive: 0xff1a1a, emissiveIntensity: 0.2 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0x8a5a00, emissive: 0xffa500, emissiveIntensity: 0.1 });
  const amberL = amberMat.clone();
  const amberR = amberMat.clone();
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x7a0a0a, emissive: 0xff2020, emissiveIntensity: 0.15 });
  const reverseMat = new THREE.MeshStandardMaterial({ color: 0xdddddd, emissive: 0xffffff, emissiveIntensity: 0.05 });
  const interiorDark = mat(0x1b1f25, { rough: 0.9, metal: 0.05 });

  const r = spec.wheelRadius;
  const cabZ = 3.1;
  const cabW = 2.5;
  const cabL = 2.4;
  const cabH = 2.5;
  const cabBottom = 1.5;

  // ---- chassis ----
  g.add(box(0.14, 0.3, 7.9, dark, -0.45, 0.98, -0.2));
  g.add(box(0.14, 0.3, 7.9, dark, 0.45, 0.98, -0.2));
  for (const z of [-3.6, -2.2, -0.6, 1.4]) g.add(box(1.05, 0.12, 0.18, dark, 0, 0.98, z));
  g.add(box(2.5, 0.16, 8.0, dark, 0, 1.2, -0.2));

  // ---- cab ----
  g.add(box(cabW, cabH, cabL, paint, 0, cabBottom + cabH / 2, cabZ));
  g.add(box(cabW * 0.97, 0.14, cabL * 0.96, paintDark, 0, cabBottom + cabH + 0.05, cabZ));
  // sleeper / roof fairing
  g.add(box(cabW * 0.96, 0.95, 1.9, paint, 0, cabBottom + cabH + 0.5, cabZ - 0.55));
  g.add(box(cabW * 0.86, 0.5, 0.9, paintDark, 0, cabBottom + cabH + 1.2, cabZ - 1.15));
  // roof deflector
  const deflector = box(cabW * 0.9, 0.08, 1.4, paint, 0, cabBottom + cabH + 1.55, cabZ - 0.9);
  deflector.rotation.x = -0.28;
  g.add(deflector);

  // windshield (tilted) + wipers
  const ws = box(cabW * 0.9, 0.98, 0.06, glass, 0, cabBottom + cabH * 0.72, cabZ + cabL / 2 + 0.02);
  ws.rotation.x = -0.13;
  g.add(ws);
  const wiperPivots = [];
  for (const sx of [-0.55, 0.55]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, cabBottom + cabH * 0.72 - 0.5, cabZ + cabL / 2 + 0.09);
    const arm = box(0.05, 0.62, 0.04, dark, 0, 0.31, 0);
    pivot.add(arm);
    g.add(pivot);
    wiperPivots.push(pivot);
  }

  // side windows + doors + handles + steps
  for (const sx of [-1, 1]) {
    g.add(box(0.05, 0.72, 1.0, glass, sx * (cabW / 2 + 0.005), cabBottom + cabH * 0.7, cabZ + 0.3));
    g.add(box(0.03, 1.5, 1.05, paintDark, sx * (cabW / 2 + 0.01), cabBottom + 1.0, cabZ + 0.25));
    g.add(box(0.05, 0.06, 0.22, chrome, sx * (cabW / 2 + 0.03), cabBottom + 1.45, cabZ + 0.55));
    g.add(box(0.42, 0.06, 0.5, dark, sx * (cabW / 2 - 0.05), 0.62, cabZ + 0.25));
    g.add(box(0.42, 0.06, 0.5, dark, sx * (cabW / 2 - 0.05), 1.0, cabZ + 0.25));
  }

  // grille + bars + bumper + lights
  g.add(box(cabW * 0.72, 0.8, 0.1, dark, 0, 2.25, cabZ + cabL / 2 + 0.05));
  for (let i = 0; i < 4; i++) g.add(box(cabW * 0.66, 0.07, 0.06, chrome, 0, 1.98 + i * 0.18, cabZ + cabL / 2 + 0.12));
  g.add(box(cabW * 1.02, 0.44, 0.4, mat(0x2a2d31, { rough: 0.7 }), 0, 1.12, cabZ + cabL / 2 + 0.18));
  for (const sx of [-0.86, 0.86]) {
    g.add(box(0.46, 0.26, 0.12, lightMat, sx, 1.3, cabZ + cabL / 2 + 0.34));
    g.add(box(0.18, 0.12, 0.1, sx < 0 ? amberL : amberR, sx * 0.6, 1.3, cabZ + cabL / 2 + 0.34));
    g.add(box(0.2, 0.14, 0.1, lightMat, sx * 0.75, 0.95, cabZ + cabL / 2 + 0.36));
  }
  // plate
  g.add(box(0.52, 0.14, 0.03, mat(0xf2f2f2, { rough: 0.7, metal: 0.1 }), 0, 0.92, cabZ + cabL / 2 + 0.4));
  // sun visor + roof marker lights + air horn
  const visor = box(cabW * 0.95, 0.07, 0.45, paintDark, 0, cabBottom + cabH + 0.14, cabZ + cabL / 2 + 0.2);
  visor.rotation.x = 0.35;
  g.add(visor);
  for (let i = -2; i <= 2; i++) g.add(box(0.14, 0.1, 0.08, amberMat, i * 0.36, cabBottom + cabH + 0.26, cabZ + cabL / 2 + 0.05));
  for (const sx of [-0.3, 0.3]) g.add(cyl(0.07, 0.07, 0.5, 8, chrome, sx, cabBottom + cabH + 1.85, cabZ - 1.5, Math.PI / 2));

  // mirrors (glass uses a live render-target texture set up in main.js)
  const mirrorGlassMat = new THREE.MeshBasicMaterial({ color: 0x8fa8b8 });
  const mirrors = {};
  for (const sx of [-1, 1]) {
    const mx = sx * (cabW / 2 + 0.32);
    g.add(box(0.24, 0.52, 0.14, dark, mx, 3.2, cabZ + 1.02));
    g.add(box(0.24, 0.06, 0.06, dark, sx * (cabW / 2 + 0.14), 3.42, cabZ + 1.02));
    g.add(box(0.24, 0.06, 0.06, dark, sx * (cabW / 2 + 0.14), 3.0, cabZ + 1.02));
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.44), mirrorGlassMat);
    glassPane.position.set(mx, 3.2, cabZ + 1.1);
    glassPane.rotation.y = Math.PI;
    g.add(glassPane);
    mirrors[sx < 0 ? 'L' : 'R'] = glassPane;
  }

  // exhaust stacks, fuel tanks, air tanks, fifth wheel, mudguards
  for (const sx of [-1.05, 1.05]) {
    g.add(cyl(0.09, 0.09, 2.7, 10, chrome, sx, 2.85, cabZ - 1.55));
    g.add(cyl(0.11, 0.11, 0.3, 10, dark, sx, 4.2, cabZ - 1.55));
  }
  for (const sx of [-1.0, 1.0]) g.add(cyl(0.42, 0.42, 1.9, 14, chrome, sx, 0.85, 0.9, 0, 0, Math.PI / 2));
  g.add(cyl(0.3, 0.3, 0.9, 10, dark, 0.55, 0.8, -0.5, 0, 0, Math.PI / 2));
  const fw = cyl(0.58, 0.58, 0.16, 14, dark, 0, 1.5, -0.65);
  g.add(fw);
  for (const sx of [-0.95, 0.95]) g.add(box(0.62, 0.1, 1.9, dark, sx, r * 2 + 0.06, -2.5));
  // rear lights + plate
  for (const sx of [-0.9, 0.9]) {
    g.add(box(0.28, 0.18, 0.08, tailMat, sx, 1.05, -4.35));
    g.add(box(0.16, 0.16, 0.08, brakeMat, sx * 0.72, 1.05, -4.35));
    g.add(box(0.14, 0.14, 0.08, sx < 0 ? amberL : amberR, sx * 1.28, 1.05, -4.35));
    g.add(box(0.14, 0.14, 0.08, reverseMat, sx * 1.7, 1.05, -4.35));
  }

  // ---- interior ----
  g.add(box(2.3, 0.42, 0.5, interiorDark, 0, 2.02, cabZ + 0.8));           // dashboard
  g.add(box(2.28, 0.22, 0.95, interiorDark, 0, 1.6, cabZ + 0.45));         // lower console
  const cluster = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.24), new THREE.MeshBasicMaterial({ map: makeClusterTexture() }));
  cluster.position.set(-0.42, 2.24, cabZ + 0.55);
  cluster.rotation.y = Math.PI;
  cluster.rotation.x = 0;
  g.add(cluster);
  // steering wheel: rim + spokes + hub, pivoting on its own group
  const swGroup = new THREE.Group();
  swGroup.position.set(-0.42, 2.36, cabZ + 0.42);
  swGroup.rotation.x = -0.45;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.026, 8, 22), interiorDark);
  swGroup.add(rim);
  swGroup.add(box(0.42, 0.035, 0.035, interiorDark, 0, 0, 0));
  swGroup.add(box(0.035, 0.2, 0.035, interiorDark, 0, -0.11, 0));
  swGroup.add(cyl(0.05, 0.05, 0.04, 10, interiorDark, 0, 0, 0, Math.PI / 2));
  g.add(swGroup);
  // column + gear lever
  g.add(cyl(0.035, 0.035, 0.35, 8, interiorDark, -0.42, 2.3, cabZ + 0.6, Math.PI / 2.6));
  g.add(cyl(0.02, 0.02, 0.35, 6, interiorDark, 0.05, 2.05, cabZ + 0.55));
  g.add(cyl(0.045, 0.045, 0.06, 8, dark, 0.05, 2.24, cabZ + 0.55));
  // seats
  for (const sx of [-0.62, 0.62]) {
    g.add(box(0.56, 0.16, 0.56, interiorDark, sx, 1.95, cabZ - 0.2));
    g.add(box(0.52, 0.8, 0.14, interiorDark, sx, 2.5, cabZ - 0.48));
    g.add(box(0.32, 0.2, 0.12, interiorDark, sx, 2.98, cabZ - 0.48));
  }
  // A-pillars
  for (const sx of [-1, 1]) g.add(box(0.09, 1.1, 0.12, interiorDark, sx * (cabW / 2 - 0.08), cabBottom + cabH * 0.72, cabZ + cabL / 2 - 0.06));

  // ---- wheels ----
  const wheels = [];
  const steerWheels = [];
  const wGeo = new THREE.CylinderGeometry(r, r, 0.36, 22);
  wGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(r * 0.6, r * 0.6, 0.37, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(r * 0.22, r * 0.22, 0.4, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const boltGeo = new THREE.SphereGeometry(0.035, 6, 4);
  const axlePositions = spec.axles === '8x4' ? [3.0, -1.9, -3.1] : spec.axles === '4x2' ? [2.9, -2.4] : [3.0, -1.9, -3.05];
  for (let a = 0; a < axlePositions.length; a++) {
    const az = axlePositions[a];
    for (const sx of [-1.06, 1.06]) {
      const w = new THREE.Mesh(wGeo, rubber);
      w.position.set(sx, r, az);
      const rimM = new THREE.Mesh(rimGeo, chrome);
      w.add(rimM);
      const hub = new THREE.Mesh(hubGeo, dark);
      w.add(hub);
      for (let b = 0; b < 6; b++) {
        const ang = (b / 6) * Math.PI * 2;
        const bolt = new THREE.Mesh(boltGeo, chrome);
        bolt.position.set(sx > 0 ? 0.19 : -0.19, Math.sin(ang) * r * 0.42, Math.cos(ang) * r * 0.42);
        w.add(bolt);
      }
      g.add(w);
      wheels.push(w);
      if (a === 0) steerWheels.push(w);
    }
  }

  g.userData = { wheels, steerWheels, lightMat, tailMat, amberMat, amberL, amberR, brakeMat, reverseMat, paint, steerWheel: swGroup, wipers: wiperPivots, mirrors, mirrorGlassMat };
  return g;
}

export function buildTrailerModel(trailerSpec, cargoSpec, cargoMass) {
  const g = new THREE.Group();
  const dark = mat(0x1a1d21, { rough: 0.7, metal: 0.25 });
  const chrome = mat(0xc9ced6, { rough: 0.2, metal: 0.9 });
  const tyre = mat(0x0e0f11, { rough: 0.95 });
  const white = mat(0xdfe4ea, { rough: 0.5, metal: 0.15 });
  const accent = mat(trailerSpec.id === 'reefer' ? 0x2f7fd0 : trailerSpec.id === 'tanker' ? 0xd0a020 : 0xe0532a);
  const L = trailerSpec.shape === 'low' ? 11.5 : 12.2;

  // chassis rails
  g.add(box(0.16, 0.26, L, dark, -0.9, 0.95, -L / 2));
  g.add(box(0.16, 0.26, L, dark, 0.9, 0.95, -L / 2));
  for (const sx of [-0.8, 0.8]) g.add(box(0.14, 1.0, 0.14, chrome, sx, 0.5, -2.2));
  g.add(box(1.8, 0.1, 0.12, chrome, 0, 0.95, -2.2));

  if (trailerSpec.shape === 'box') {
    const h = 2.7;
    g.add(box(2.55, h, L - 0.3, white, 0, 1.1 + h / 2, -L / 2));
    g.add(box(2.55, 0.12, L - 0.3, mat(0xb9c1ca), 0, 1.1 + h, -L / 2));
    // vertical ribs
    for (let i = 0; i < 8; i++) {
      g.add(box(0.05, h - 0.2, 0.12, mat(0xc4ccd5), 1.28, 1.1 + h / 2, -1.2 - i * 1.4));
      g.add(box(0.05, h - 0.2, 0.12, mat(0xc4ccd5), -1.28, 1.1 + h / 2, -1.2 - i * 1.4));
    }
    // rear doors + handles + hinges
    g.add(box(2.3, 2.45, 0.08, mat(0xcfd6de), 0, 1.1 + h / 2, -L + 0.14));
    g.add(box(0.05, 2.3, 0.05, dark, 0, 1.1 + h / 2, -L + 0.1));
    for (const sx of [-0.45, 0.45]) g.add(box(0.06, 1.9, 0.06, chrome, sx, 1.1 + h / 2, -L + 0.09));
    // stripe
    g.add(box(2.58, 0.3, L - 0.4, accent, 0, 1.6, -L / 2));
    // under-run bar
    g.add(box(2.2, 0.12, 0.12, dark, 0, 0.6, -L + 0.3));
  } else if (trailerSpec.shape === 'tank') {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, L - 1.0, 20), mat(0xcfd5dc, { rough: 0.25, metal: 0.8 }));
    t.rotation.x = Math.PI / 2;
    t.position.set(0, 2.1, -L / 2);
    g.add(t);
    g.add(box(2.4, 0.3, 0.2, dark, 0, 2.1, -1.2));
    for (const z of [-1.5, -L + 1.5]) g.add(box(2.2, 0.2, 0.3, dark, 0, 1.35, z));
  } else if (trailerSpec.shape === 'flat') {
    g.add(box(2.5, 0.18, L, mat(0x5b4a35, { rough: 0.9 }), 0, 1.16, -L / 2));
    for (let i = 0; i < 6; i++) for (const sx of [-1.2, 1.2]) g.add(box(0.1, 1.0, 0.1, dark, sx, 1.7, -1.5 - i * 1.9));
  } else {
    g.add(box(2.5, 0.16, L, mat(0x3d3f43, { rough: 0.85 }), 0, 0.78, -L / 2));
    g.add(box(2.3, 0.5, 3.0, dark, 0, 1.0, -L + 1.4));
  }

  if (cargoSpec && (trailerSpec.shape === 'flat' || trailerSpec.shape === 'low')) {
    const ch = 1.6 + Math.min(1.4, cargoMass / 22000);
    g.add(box(2.2, ch, L * 0.62, mat(0x7d6a4a, { rough: 0.9 }), 0, 1.28 + ch / 2, -L / 2));
  }

  // wheels: 3 axles at rear
  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.36, 16);
  wGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.37, 12);
  rimGeo.rotateZ(Math.PI / 2);
  for (const az of [-L + 1.5, -L + 2.7, -L + 3.9]) {
    for (const sx of [-1.05, 1.05]) {
      const w = new THREE.Mesh(wGeo, tyre);
      w.position.set(sx, 0.5, az);
      w.add(new THREE.Mesh(rimGeo, chrome));
      g.add(w);
      wheels.push(w);
    }
    g.add(box(2.5, 0.08, 0.9, dark, 0, 1.06, az));
  }
  // rear lights, plate, reflective strip
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8b0f0f, emissive: 0xff1a1a, emissiveIntensity: 0.2 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0x8a5a00, emissive: 0xffa500, emissiveIntensity: 0.1 });
  for (const sx of [-0.85, 0.85]) {
    g.add(box(0.28, 0.16, 0.08, tailMat, sx, 0.95, -L + 0.05));
    g.add(box(0.14, 0.14, 0.08, amberMat, sx * 1.3, 0.95, -L + 0.05));
  }
  g.add(box(0.5, 0.13, 0.03, mat(0xf2f2f2, { rough: 0.7 }), 0, 0.75, -L + 0.02));
  g.add(box(2.3, 0.06, 0.05, mat(0xd0d0d0, { rough: 0.4 }), 0, 1.05, -L + 0.06));
  for (const sx of [-1.1, 1.1]) g.add(box(0.1, 0.6, 0.05, dark, sx, 0.75, -L + 0.1));

  g.userData = { wheels, tailMat, amberMat };
  return g;
}
