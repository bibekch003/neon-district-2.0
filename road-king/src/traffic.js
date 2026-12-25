import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { groundHeight } from './world.js';

const KINDS = [
  { id: 'car', w: 1.9, l: 4.4, h: 1.45, speed: 1.0, weight: 0.55, colors: [0xc23b3b, 0x2f5fa8, 0xe0e2e5, 0x2b2d31, 0x3f7f4f, 0xd0a020] },
  { id: 'van', w: 2.1, l: 5.4, h: 2.3, speed: 0.95, weight: 0.2, colors: [0xe8eaee, 0x4a4f57] },
  { id: 'bus', w: 2.5, l: 11.5, h: 3.1, speed: 0.85, weight: 0.08, colors: [0x2f7fd0, 0xd8d8d8] },
  { id: 'truck', w: 2.5, l: 13.0, h: 3.6, speed: 0.85, weight: 0.12, colors: [0x9aa2ab, 0x7d5a3c, 0x3d5a80] },
  { id: 'moto', w: 0.8, l: 2.1, h: 1.3, speed: 1.05, weight: 0.05, colors: [0x222222, 0xb03030] },
];

function pickKind(r) {
  let acc = 0;
  for (const k of KINDS) {
    acc += k.weight;
    if (r <= acc) return k;
  }
  return KINDS[0];
}

const lightMatHead = new THREE.MeshStandardMaterial({ color: 0xfff3c0, emissive: 0xffe9a0, emissiveIntensity: 1.2 });
const lightMatTail = new THREE.MeshStandardMaterial({ color: 0x7a0a0a, emissive: 0xff2020, emissiveIntensity: 1.0 });
const vehicleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 });

function coloredBox(w, h, d, x, y, z, color) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

// one merged, vertex-coloured mesh per vehicle (keeps draw calls low)
function makeVehicleMesh(kind, color) {
  const g = new THREE.Group();
  const parts = [];
  const dark = 0x0c0c0d;
  if (kind.id === 'moto') {
    parts.push(coloredBox(0.6, 0.5, 1.7, 0, 0.85, 0, color));
    parts.push(coloredBox(0.5, 0.3, 0.5, 0, 1.15, -0.2, dark));
  } else {
    parts.push(coloredBox(kind.w, kind.h, kind.l, 0, kind.h / 2 + 0.35, 0, color));
    parts.push(coloredBox(kind.w * 0.92, kind.h * 0.32, kind.l * 0.5, 0, kind.h * 0.78 + 0.35, 0.05, 0x1c2a33));
  }
  const wz = kind.l * 0.32;
  const wr = kind.id === 'moto' ? 0.3 : 0.36;
  for (const sx of [-kind.w / 2, kind.w / 2]) {
    for (const z of [-wz, wz]) {
      const wheel = new THREE.CylinderGeometry(wr, wr, 0.24, 8);
      wheel.rotateZ(Math.PI / 2);
      wheel.translate(sx, wr, z);
      const c = new THREE.Color(dark);
      const n = wheel.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      wheel.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      parts.push(wheel);
    }
  }
  const merged = mergeGeometries(parts, false);
  const body = new THREE.Mesh(merged, vehicleMat);
  body.castShadow = true;
  g.add(body);

  const head = new THREE.Mesh(new THREE.BoxGeometry(kind.w * 0.6, 0.16, 0.08), lightMatHead);
  head.position.set(0, kind.id === 'moto' ? 1.0 : 0.9, kind.l / 2 + 0.02);
  g.add(head);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(kind.w * 0.6, 0.14, 0.08), lightMatTail);
  tail.position.set(0, kind.id === 'moto' ? 0.9 : 0.85, -kind.l / 2 - 0.02);
  g.add(tail);
  return g;
}

export class TrafficSystem {
  constructor(scene, world, count = 70) {
    this.scene = scene;
    this.world = world;
    this.vehicles = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.maxCount = count;
    this.lights = new Map(); // nodeId -> {phase, timer}
    this._initLights();
    this._spawn(count);
  }

  _initLights() {
    for (const n of this.world.nodes.values()) {
      if (n.city && n.id.includes('_')) {
        this.lights.set(n.id, { phase: Math.random() < 0.5 ? 0 : 1, timer: Math.random() * 20 });
      }
    }
  }

  _spawn(count) {
    const edges = this.world.edges.filter((e) => e.kind !== 'street');
    for (let i = 0; i < count; i++) {
      const e = edges[Math.floor(Math.random() * edges.length)];
      const kind = pickKind(Math.random());
      const color = kind.colors[Math.floor(Math.random() * kind.colors.length)];
      const mesh = makeVehicleMesh(kind, color);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const v = {
        kind,
        mesh,
        edge: e,
        s: Math.random() * e.len,
        dir,
        speed: 0,
        target: e.limit / 3.6 * kind.speed * (0.85 + Math.random() * 0.2),
        laneOffset: e.width * 0.22 * dir,
        laneTarget: e.width * 0.22 * dir,
        laneChange: 0,
        yaw: 0,
        stuck: 0,
      };
      this.group.add(mesh);
      this.vehicles.push(v);
    }
  }

  setDensity(fraction) {
    const n = Math.floor(this.maxCount * fraction);
    this.vehicles.forEach((v, i) => {
      v.mesh.visible = i < n;
      v.active = i < n;
    });
  }

  _nextEdge(v) {
    const w = this.world;
    const nodeId = v.dir > 0 ? v.edge.b : v.edge.a;
    const node = w.nodes.get(nodeId);
    const options = node.edges.filter((eid) => eid !== v.edge.id);
    if (!options.length) {
      v.dir *= -1;
      v.s = v.dir > 0 ? 0 : v.edge.len;
      return;
    }
    const eid = options[Math.floor(Math.random() * options.length)];
    const e = w.edges[eid];
    v.edge = e;
    v.dir = e.a === nodeId ? 1 : -1;
    v.s = v.dir > 0 ? 0 : e.len;
    v.laneOffset = e.width * 0.22 * v.dir;
    v.laneTarget = v.laneOffset;
    v.laneChange = 0;
    v.target = e.limit / 3.6 * v.kind.speed * (0.85 + Math.random() * 0.2);
  }

  update(dt, player) {
    const w = this.world;
    const speedFactor = this.speedFactor ?? 1;
    for (const v of this.vehicles) {
      if (v.active === false) continue;

      // far-away vehicles: cheap update only (LOD)
      const pdx = player ? player.x - v.mesh.position.x : 0;
      const pdz = player ? player.z - v.mesh.position.z : 0;
      const nearPlayer = player ? pdx * pdx + pdz * pdz < 900 * 900 : true;

      // lane change on multi-lane roads
      if (v.laneChange > 0) {
        v.laneChange -= dt;
        v.laneOffset += (v.laneTarget - v.laneOffset) * Math.min(1, dt * 1.2);
      } else if (nearPlayer && v.edge.lanes >= 4 && Math.random() < dt * 0.02) {
        v.laneChange = 3;
        const base = v.edge.width * 0.22 * v.dir;
        v.laneTarget = Math.random() < 0.5 ? base : -base;
      }
      // traffic light check at end of edge
      const remaining = v.dir > 0 ? v.edge.len - v.s : v.s;
      const endNodeId = v.dir > 0 ? v.edge.b : v.edge.a;
      const tl = this.lights.get(endNodeId);
      let stopForLight = false;
      if (tl) {
        tl.timer += dt;
        if (tl.timer > 16) {
          tl.timer = 0;
          tl.phase = 1 - tl.phase;
        }
        if (tl.phase === 0 && remaining < 22 && remaining > 1) stopForLight = true;
      }
      // gap to vehicle ahead on same edge & dir (skipped for distant vehicles)
      let gap = 999;
      if (nearPlayer) {
        for (const o of this.vehicles) {
          if (o === v || o.active === false) continue;
          if (o.edge === v.edge && o.dir === v.dir) {
            const d = (o.s - v.s) * v.dir;
            if (d > 0 && d < gap) gap = d;
          }
        }
      }
      // player proximity ahead
      if (player) {
        const dx = player.x - v.mesh.position.x;
        const dz = player.z - v.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 26) {
          const fx = Math.sin(v.yaw);
          const fz = Math.cos(v.yaw);
          const dot = (dx * fx + dz * fz) / (dist || 1);
          if (dot > 0.5) gap = Math.min(gap, dist);
        }
      }
      const safeGap = 8 + v.speed * 1.5;
      let target = v.target * speedFactor;
      if (stopForLight && remaining < 22) target = Math.max(0, (remaining - 4) * 0.45);
      if (gap < safeGap) target = Math.min(target, Math.max(0, (gap - 5) * 0.7));
      v.speed += (target - v.speed) * Math.min(1, dt * 1.6);
      v.speed = Math.max(0, v.speed);
      v.s += v.speed * v.dir * dt;

      if (v.s > v.edge.len) {
        this._nextEdge(v);
      } else if (v.s < 0) {
        this._nextEdge(v);
      } else {
        const p = w.edgePoint(v.edge, v.s);
        const tx = p.tx * v.dir;
        const tz = p.tz * v.dir;
        // lateral offset to keep to the right of the centre line
        const ox = -tz * Math.sign(v.laneOffset) * Math.abs(v.laneOffset);
        const oz = tx * Math.sign(v.laneOffset) * Math.abs(v.laneOffset);
        const px = p.x + ox;
        const pz = p.z + oz;
        v.mesh.position.set(px, groundHeight(px, pz) + 0.05, pz);
        v.yaw = Math.atan2(tx, tz);
        v.mesh.rotation.y = v.yaw;
      }
    }
  }
}
