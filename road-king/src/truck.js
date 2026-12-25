import * as THREE from 'three';
import { heightAt } from './world.js';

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
// Truck physics (heavy-vehicle model)
// ---------------------------------------------------------------------------
export class TruckPhysics {
  constructor(spec, opts = {}) {
    this.spec = spec;
    this.x = opts.x ?? 0;
    this.z = opts.z ?? 0;
    this.yaw = opts.yaw ?? 0;
    this.speed = 0; // m/s along forward
    this.steer = 0; // rad, + = left
    this.throttle = 0;
    this.brake = 0;
    this.clutch = 0;
    this.retarder = 0;
    this.rpm = 600;
    this.gear = 1; // 1..N, 0 = neutral, -1 = reverse
    this.transmission = 'auto';
    this.shiftTimer = 0;
    this.airPressure = 8.5; // bar
    this.trailerAngle = 0; // rad relative to truck
    this.trailer = null; // {spec, cargo, mass, length}
    this.mass = spec.mass;
    this.fuel = spec.fuelTank; // litres
    this.fuelUsed = 0;
    this.odometer = 0;
    this.condition = { engine: 100, tires: 100, brakes: 100, suspension: 100, body: 100 };
    this.cargoDamage = 0;
    this.jackknifed = false;
    this.engineOn = true;
    this.wheelSpin = 0;
    this.pitch = 0;
    this.roll = 0;
    this.bob = 0;
    this.gforceLong = 0;
    this.gforceLat = 0;
    this.lastCollision = 0;
    this.stats = { harshBrakes: 0, maxSpeed: 0, collisions: 0 };
    this._suspVel = 0;
    this.gearRatios = GEAR_RATIOS[spec.gears] || GEAR_RATIOS[12];
  }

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

  get kmh() {
    return Math.abs(this.speed) * 3.6;
  }

  get gearRatio() {
    if (this.gear === 0) return 0;
    if (this.gear === -1) return -this.gearRatios[0] * 0.85;
    return this.gearRatios[Math.min(this.gear - 1, this.gearRatios.length - 1)];
  }

  shiftUp() {
    if (this.gear < this.gearRatios.length && this.shiftTimer <= 0) {
      this.gear = Math.max(1, this.gear) + 1;
      this.shiftTimer = 0.45;
    }
  }
  shiftDown() {
    if (this.gear > 1 && this.shiftTimer <= 0) {
      this.gear -= 1;
      this.shiftTimer = 0.35;
    }
  }
  toggleReverse() {
    if (this.shiftTimer > 0) return;
    if (this.gear === -1) {
      this.gear = 1;
    } else if (Math.abs(this.speed) < 1.2) {
      this.gear = -1;
    }
    this.shiftTimer = 0.4;
  }

  /** input: {throttle 0..1, brake 0..1, steer -1..1, clutch 0..1, retarder 0..1, handbrake bool, shiftUp, shiftDown, reverse} */
  update(dt, input, world, surface) {
    const spec = this.spec;
    dt = Math.min(dt, 0.05);

    this.throttle = input.throttle;
    this.brake = input.brake;
    this.clutch = input.clutch;
    this.retarder = input.retarder;

    // steering with speed sensitivity
    const speedFactor = 1 - Math.min(0.72, Math.abs(this.speed) / 55);
    const maxSteer = spec.steerLock * speedFactor;
    const target = input.steer * maxSteer;
    const steerRate = 2.6 * dt;
    this.steer += THREE.MathUtils.clamp(target - this.steer, -steerRate, steerRate);

    // --- gearbox ---
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    if (input.shiftUp) this.shiftUp();
    if (input.shiftDown) this.shiftDown();
    if (input.reverse) this.toggleReverse();

    const ratio = this.gearRatio;
    const wheelR = spec.wheelRadius;
    const finalDrive = spec.finalDrive;
    // wheel rpm -> engine rpm
    const wheelOmega = this.speed / wheelR; // rad/s
    let targetRpm = Math.abs(wheelOmega) * Math.abs(ratio) * finalDrive * (60 / (2 * Math.PI));
    targetRpm = THREE.MathUtils.clamp(targetRpm, 600, 2500);

    if (this.transmission === 'auto' && this.shiftTimer <= 0) {
      if (targetRpm > 1750 && this.gear > 0 && this.gear < this.gearRatios.length) this.shiftUp();
      else if (targetRpm < 1050 && this.gear > 1) this.shiftDown();
    }

    // engine rpm follows wheels when clutch engaged, else idle
    const engaged = this.clutch < 0.6;
    const idleRpm = 600;
    const desiredRpm = engaged ? Math.max(idleRpm, targetRpm) : idleRpm + this.throttle * 900;
    this.rpm += (desiredRpm - this.rpm) * Math.min(1, dt * 6);

    // --- engine force ---
    let engineForce = 0;
    if (this.engineOn && ratio !== 0 && engaged) {
      const tq = torqueAt(this.rpm, spec.torque) * this.throttle;
      engineForce = (tq * Math.abs(ratio) * finalDrive * 0.9) / wheelR;
      if (ratio < 0) engineForce = -engineForce;
      // engine condition reduces power
      engineForce *= 0.55 + 0.45 * (this.condition.engine / 100);
    }

    // traction limit
    const mu = this._grip(surface);
    const driveShare = 0.55;
    const maxTraction = mu * this.mass * G * driveShare;
    engineForce = THREE.MathUtils.clamp(engineForce, -maxTraction, maxTraction);

    // --- resistances ---
    const drag = 0.5 * 1.2 * 0.72 * 9.5 * this.speed * Math.abs(this.speed);
    const rolling = 0.0072 * this.mass * G * Math.sign(this.speed);
    const grade = this._grade(world, this.x, this.z, this.yaw);
    const gradeForce = this.mass * G * Math.sin(grade);

    // --- braking ---
    let brakeForce = 0;
    if (this.brake > 0 || input.handbrake) {
      // air pressure builds/falls
      const b = input.handbrake ? 1 : this.brake;
      const cond = 0.5 + 0.5 * (this.condition.brakes / 100);
      const maxBrake = this.mass * G * 0.62 * cond;
      brakeForce = b * maxBrake;
      this.airPressure -= b * dt * 0.28;
      if (this.airPressure < 4.5) brakeForce *= 0.5;
    } else {
      this.airPressure = Math.min(8.5, this.airPressure + dt * 0.9);
    }

    // engine brake + retarder
    const retarderForce = this.retarder * this.mass * G * 0.12 * (this.condition.brakes / 100);
    const engineBrake = this.throttle < 0.05 && this.speed > 1 ? this.mass * G * 0.035 : 0;

    let accel = (engineForce - drag - rolling - gradeForce - Math.sign(this.speed) * (brakeForce + retarderForce + engineBrake)) / this.mass;
    // stop at zero if braking
    if (Math.abs(this.speed) < 0.15 && (this.brake > 0 || input.handbrake) && this.throttle < 0.05) {
      this.speed = 0;
      accel = 0;
    }
    this.gforceLong = accel / G;
    this.speed += accel * dt;

    // --- yaw ---
    const yawRate = (this.speed * Math.tan(this.steer)) / spec.wheelbase;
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

    // cargo damage from harsh handling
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
    return mu * (0.65 + 0.35 * (this.condition.tires / 100));
  }

  _grade(world, x, z, yaw) {
    const ahead = 6;
    const h1 = heightAt(x + Math.sin(yaw) * ahead, z + Math.cos(yaw) * ahead);
    const h0 = heightAt(x - Math.sin(yaw) * ahead, z - Math.cos(yaw) * ahead);
    return Math.atan2(h1 - h0, ahead * 2);
  }

  applyDamage(kind, amount) {
    this.condition[kind] = Math.max(0, this.condition[kind] - amount);
  }

  repairAll() {
    for (const k in this.condition) this.condition[k] = 100;
    this.cargoDamage = 0;
    this.airPressure = 8.5;
  }
}

// ---------------------------------------------------------------------------
// Truck model builder (primitives only — original low-poly art)
// ---------------------------------------------------------------------------
function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: opts.rough ?? 0.45, metalness: opts.metal ?? 0.35, ...opts });
}

function box(w, h, d, m, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildTruckModel(spec, paintHex) {
  const g = new THREE.Group();
  const paint = mat(paintHex ?? spec.paint, { rough: 0.28, metal: 0.6 });
  const dark = mat(0x14161a, { rough: 0.6, metal: 0.3 });
  const chrome = mat(0xc9ced6, { rough: 0.18, metal: 0.95 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.06, metalness: 0.85, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const tyre = mat(0x0e0f11, { rough: 0.95, metal: 0.0 });
  const hub = mat(0xb9bfc7, { rough: 0.3, metal: 0.9 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff0b0, emissiveIntensity: 1.5 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8b0f0f, emissive: 0xff1a1a, emissiveIntensity: 0.2 });
  const amberMat = new THREE.MeshStandardMaterial({ color: 0x8a5a00, emissive: 0xffa500, emissiveIntensity: 0.1 });
  const brakeMat = new THREE.MeshStandardMaterial({ color: 0x7a0a0a, emissive: 0xff2020, emissiveIntensity: 0.15 });

  // chassis
  g.add(box(1.05, 0.3, 8.4, dark, 0, 1.05, -0.2));
  g.add(box(2.5, 0.28, 8.4, dark, 0, 1.28, -0.2));

  // cab (front at +z)
  const cabW = 2.5;
  const cabH = 2.55;
  const cabL = 2.35;
  const cabZ = 3.1;
  g.add(box(cabW, cabH, cabL, paint, 0, 1.45 + cabH / 2, cabZ));
  // sleeper / roof fairing
  g.add(box(cabW * 0.98, 0.9, 1.9, paint, 0, 1.45 + cabH + 0.42, cabZ - 0.5));
  g.add(box(cabW * 0.9, 0.55, 0.7, paint, 0, 1.45 + cabH + 1.05, cabZ - 1.1));
  // windshield
  g.add(box(cabW * 0.9, 0.95, 0.08, glass, 0, 1.45 + cabH * 0.72, cabZ + cabL / 2 + 0.02));
  // side windows
  g.add(box(0.06, 0.72, 1.1, glass, cabW / 2 + 0.01, 1.45 + cabH * 0.72, cabZ + 0.25));
  g.add(box(0.06, 0.72, 1.1, glass, -cabW / 2 - 0.01, 1.45 + cabH * 0.72, cabZ + 0.25));
  // grille
  g.add(box(cabW * 0.72, 0.85, 0.12, dark, 0, 2.25, cabZ + cabL / 2 + 0.05));
  for (let i = 0; i < 4; i++) {
    g.add(box(cabW * 0.68, 0.08, 0.06, chrome, 0, 1.95 + i * 0.19, cabZ + cabL / 2 + 0.12));
  }
  // bumper
  g.add(box(cabW * 1.02, 0.42, 0.34, mat(0x2a2d31, { rough: 0.7 }), 0, 1.0, cabZ + cabL / 2 + 0.16));
  // headlights
  for (const sx of [-0.85, 0.85]) {
    g.add(box(0.5, 0.26, 0.1, lightMat, sx, 1.15, cabZ + cabL / 2 + 0.3));
    g.add(box(0.2, 0.14, 0.1, amberMat, sx * 0.62, 1.15, cabZ + cabL / 2 + 0.3));
  }
  // mirrors
  for (const sx of [-1, 1]) {
    g.add(box(0.1, 0.42, 0.22, dark, sx * (cabW / 2 + 0.32), 2.85, cabZ + 1.0));
    g.add(box(0.24, 0.06, 0.06, dark, sx * (cabW / 2 + 0.16), 3.0, cabZ + 1.0));
  }
  // interior: dashboard, steering wheel, seats, instrument cluster
  const interiorDark = mat(0x1b1f25, { rough: 0.9, metal: 0.05 });
  g.add(box(2.3, 0.42, 0.45, interiorDark, 0, 2.02, cabZ + 0.82));
  g.add(box(2.25, 0.2, 0.9, interiorDark, 0, 1.62, cabZ + 0.5));
  const clusterMat = new THREE.MeshStandardMaterial({ color: 0x0a1a22, emissive: 0x2fd0ff, emissiveIntensity: 0.55 });
  g.add(box(0.55, 0.22, 0.05, clusterMat, -0.42, 2.2, cabZ + 0.6));
  const sw = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 8, 18), interiorDark);
  sw.position.set(-0.42, 2.32, cabZ + 0.5);
  sw.rotation.x = -0.42;
  g.add(sw);
  g.add(box(0.2, 0.04, 0.04, interiorDark, -0.42, 2.32, cabZ + 0.6));
  for (const sx of [-0.62, 0.62]) {
    g.add(box(0.55, 1.1, 0.55, interiorDark, sx, 2.05, cabZ - 0.35));
    g.add(box(0.5, 0.75, 0.12, interiorDark, sx, 2.72, cabZ - 0.62));
  }
  g.userData = { steerWheel: sw };

  // exhaust stacks
  for (const sx of [-1.05, 1.05]) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 8), chrome);
    st.position.set(sx, 3.1, cabZ - 1.4);
    g.add(st);
  }
  // fuel tanks
  for (const sx of [-1.0, 1.0]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.9, 12), chrome);
    t.rotation.z = Math.PI / 2;
    t.position.set(sx, 0.85, 0.9);
    g.add(t);
  }
  // fifth wheel
  const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.16, 12), dark);
  fw.position.set(0, 1.5, -0.6);
  g.add(fw);
  // tail lights
  for (const sx of [-0.9, 0.9]) {
    g.add(box(0.3, 0.18, 0.08, tailMat, sx, 1.05, -4.4));
    g.add(box(0.18, 0.16, 0.08, brakeMat, sx * 0.7, 1.05, -4.4));
    g.add(box(0.14, 0.14, 0.08, amberMat, sx * 1.25, 1.05, -4.4));
  }
  // mudguards
  for (const sx of [-0.95, 0.95]) {
    g.add(box(0.6, 0.12, 1.9, dark, sx, 1.32, -2.5));
  }

  // wheels
  const wheels = [];
  const steerWheels = [];
  const wGeo = new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, 0.34, 16);
  wGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(spec.wheelRadius * 0.5, spec.wheelRadius * 0.5, 0.36, 12);
  hubGeo.rotateZ(Math.PI / 2);
  const axlePositions = spec.axles === '8x4' ? [3.0, -1.9, -3.1] : spec.axles === '4x2' ? [2.9, -2.4] : [3.0, -1.9, -3.05];
  for (let a = 0; a < axlePositions.length; a++) {
    const az = axlePositions[a];
    const isSteer = a === 0;
    for (const sx of [-1.05, 1.05]) {
      const w = new THREE.Mesh(wGeo, tyre);
      w.position.set(sx, spec.wheelRadius, az);
      const h = new THREE.Mesh(hubGeo, hub);
      w.add(h);
      g.add(w);
      wheels.push(w);
      if (isSteer) steerWheels.push(w);
    }
  }

  g.userData = { ...g.userData, wheels, steerWheels, lightMat, tailMat, amberMat, brakeMat, paint };
  return g;
}

export function buildTrailerModel(trailerSpec, cargoSpec, cargoMass) {
  const g = new THREE.Group();
  const dark = mat(0x1a1d21, { rough: 0.7, metal: 0.25 });
  const chrome = mat(0xc9ced6, { rough: 0.2, metal: 0.9 });
  const tyre = mat(0x0e0f11, { rough: 0.95 });
  const white = mat(0xdfe4ea, { rough: 0.5, metal: 0.15 });
  const L = trailerSpec.shape === 'low' ? 11.5 : 12.2;

  // chassis rails
  g.add(box(2.3, 0.24, L, dark, 0, 0.95, -L / 2));
  // landing gear
  for (const sx of [-0.8, 0.8]) g.add(box(0.14, 1.0, 0.14, chrome, sx, 0.5, -2.2));

  if (trailerSpec.shape === 'box') {
    const h = 2.7;
    g.add(box(2.55, h, L - 0.3, white, 0, 1.1 + h / 2, -L / 2));
    // roof and doors
    g.add(box(2.55, 0.12, L - 0.3, mat(0xb9c1ca), 0, 1.1 + h, -L / 2));
    g.add(box(2.3, 2.4, 0.1, mat(0xc9d0d8), 0, 1.1 + h / 2, -L + 0.15));
    // stripe
    g.add(box(2.58, 0.3, L - 0.4, mat(trailerSpec.id === 'reefer' ? 0x2f7fd0 : 0xe0532a), 0, 1.6, -L / 2));
  } else if (trailerSpec.shape === 'tank') {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, L - 1.0, 18), mat(0xcfd5dc, { rough: 0.25, metal: 0.8 }));
    t.rotation.x = Math.PI / 2;
    t.position.set(0, 2.1, -L / 2);
    g.add(t);
    g.add(box(2.4, 0.3, 0.2, dark, 0, 2.1, -1.2));
  } else if (trailerSpec.shape === 'flat') {
    g.add(box(2.5, 0.18, L, mat(0x5b4a35, { rough: 0.9 }), 0, 1.16, -L / 2));
    // stakes
    for (let i = 0; i < 6; i++) {
      for (const sx of [-1.2, 1.2]) g.add(box(0.1, 1.0, 0.1, dark, sx, 1.7, -1.5 - i * 1.9));
    }
  } else {
    // low loader
    g.add(box(2.5, 0.16, L, mat(0x3d3f43, { rough: 0.85 }), 0, 0.78, -L / 2));
    g.add(box(2.3, 0.5, 3.0, dark, 0, 1.0, -L + 1.4));
  }

  // cargo block on deck (visual)
  if (cargoSpec && (trailerSpec.shape === 'flat' || trailerSpec.shape === 'low')) {
    const ch = 1.6 + Math.min(1.4, cargoMass / 22000);
    g.add(box(2.2, ch, L * 0.62, mat(0x7d6a4a, { rough: 0.9 }), 0, 1.28 + ch / 2, -L / 2));
  }

  // wheels: 3 axles at rear
  const wheels = [];
  const wGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.36, 14);
  wGeo.rotateZ(Math.PI / 2);
  for (const az of [-L + 1.5, -L + 2.7, -L + 3.9]) {
    for (const sx of [-1.05, 1.05]) {
      const w = new THREE.Mesh(wGeo, tyre);
      w.position.set(sx, 0.5, az);
      g.add(w);
      wheels.push(w);
    }
  }
  // rear lights
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x8b0f0f, emissive: 0xff1a1a, emissiveIntensity: 0.2 });
  for (const sx of [-0.85, 0.85]) g.add(box(0.28, 0.16, 0.08, tailMat, sx, 0.95, -L + 0.05));
  g.userData = { wheels, tailMat };
  return g;
}
