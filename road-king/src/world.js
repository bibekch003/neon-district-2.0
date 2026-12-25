import * as THREE from 'three';
import { CITIES, HIGHWAYS } from './config.js';

// ---------------------------------------------------------------------------
// Terrain height field (gentle rolling hills, metres) + local terrain features
// ---------------------------------------------------------------------------
const TERRAIN_MODS = []; // {x, z, amp, sigma} — hills above tunnels, valleys under bridges

export function heightAt(x, z) {
  let h =
    26 +
    15 * Math.sin(x * 0.00028) * Math.cos(z * 0.00031) +
    7 * Math.sin((x + z) * 0.00055) +
    2.2 * Math.sin(x * 0.0013 + z * 0.0009);
  for (const m of TERRAIN_MODS) {
    const dx = x - m.x;
    const dz = z - m.z;
    h += m.amp * Math.exp(-(dx * dx + dz * dz) / (2 * m.sigma * m.sigma));
  }
  return h;
}

// Elevated road structures: bridges (flat deck over a valley) and tunnels (flat floor under a hill)
const BRIDGES = []; // {pts:[{x,z}], y, hw}
const TUNNELS = []; // {pts:[{x,z}], y, hw}

function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function polyDist(x, z, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = segDist(x, z, pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
    if (d < best) best = d;
  }
  return best;
}

/** Height of the drivable surface (terrain + bridges + tunnel floors). */
export function groundHeight(x, z) {
  let h = heightAt(x, z);
  for (const b of BRIDGES) {
    const d = polyDist(x, z, b.pts);
    if (d < b.hw + 80) {
      const t = Math.min(1, Math.max(0, (d - b.hw) / 80));
      const blended = b.y * (1 - t) + h * t;
      if (blended > h) h = blended;
    }
  }
  for (const t of TUNNELS) {
    if (polyDist(x, z, t.pts) < t.hw) h = t.y;
  }
  return h;
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------
function makeRoadTexture(lanes) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#2c2e31';
  g.fillRect(0, 0, 256, 512);
  // asphalt noise
  for (let i = 0; i < 9000; i++) {
    const v = 34 + Math.floor(Math.random() * 30);
    g.fillStyle = `rgba(${v},${v},${v + 3},0.55)`;
    g.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }
  g.fillStyle = '#e9e9e4';
  // edge lines
  g.fillRect(14, 0, 5, 512);
  g.fillRect(237, 0, 5, 512);
  if (lanes >= 4) {
    g.fillRect(125, 0, 6, 512); // solid median
    // dashed lane dividers
    for (let y = 0; y < 512; y += 64) {
      g.fillRect(62, y, 4, 34);
      g.fillRect(190, y, 4, 34);
    }
  } else {
    for (let y = 0; y < 512; y += 64) g.fillRect(125, y, 5, 36); // dashed centre
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function makeGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#7a8a5e';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 90 + Math.floor(Math.random() * 70);
    g.fillStyle = `rgba(${v * 0.72},${v},${v * 0.6},0.35)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

function makeWindowTexture(cols, rows, lit) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3f47';
  g.fillRect(0, 0, 128, 256);
  const cw = 128 / cols;
  const rh = 256 / rows;
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const on = lit && Math.random() < 0.45;
      g.fillStyle = on ? '#ffd98a' : '#1d2630';
      g.fillRect(i * cw + cw * 0.18, j * rh + rh * 0.2, cw * 0.64, rh * 0.55);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------------------------------------------------------------------------
// World: road graph + scenery
// ---------------------------------------------------------------------------
export class World {
  constructor(scene) {
    this.scene = scene;
    this.nodes = new Map(); // id -> {id, x, z, city, edges:[]}
    this.edges = []; // {id, a, b, pts:[{x,z}], width, limit, lanes, kind, len, cum}
    this.buildings = []; // {x,z,hw,hd,h}
    this.roadMesh = null;
    this.streetLights = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.rand = rng(20261225);
    this._buildGraph();
    this._buildTerrain();
    this._buildRoads();
    this._buildCities();
    this._buildScenery();
    this._buildProps();
    this._buildStructures();
    this._buildLandmarks();
    this._buildMountains();
    this._buildRouteHelpers();
  }

  // ---------------- graph ----------------
  addNode(id, x, z, city = null) {
    const n = { id, x, z, city, edges: [] };
    this.nodes.set(id, n);
    return n;
  }

  addEdge(aId, bId, kind) {
    const a = this.nodes.get(aId);
    const b = this.nodes.get(bId);
    const spec = {
      highway: { width: 16, limit: 100, lanes: 4 },
      country: { width: 10, limit: 80, lanes: 2 },
      street: { width: 9, limit: 50, lanes: 2 },
    }[kind];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    const segs = Math.max(6, Math.round(dist / 90));
    const pts = [];
    // gentle lateral wobble so roads are not ruler-straight
    const nx = -dz / dist;
    const nz = dx / dist;
    const wob = kind === 'highway' ? 0.035 : kind === 'country' ? 0.06 : 0;
    const phase = this.rand() * Math.PI * 2;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI);
      const off = Math.sin(t * Math.PI * 2 + phase) * dist * wob * env;
      pts.push({ x: a.x + dx * t + nx * off, z: a.z + dz * t + nz * off });
    }
    const edge = {
      id: this.edges.length,
      a: aId,
      b: bId,
      kind,
      pts,
      width: spec.width,
      limit: spec.limit,
      lanes: spec.lanes,
      len: 0,
      cum: [0],
    };
    for (let i = 1; i < pts.length; i++) {
      const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      edge.len += l;
      edge.cum.push(edge.len);
    }
    this.edges.push(edge);
    a.edges.push(edge.id);
    b.edges.push(edge.id);
    return edge;
  }

  _buildGraph() {
    for (const c of CITIES) this.addNode(c.id, c.x, c.z, c.id);
    for (const [a, b] of HIGHWAYS) {
      const kind = this._edgeKind(a, b);
      this.addEdge(a, b, kind);
    }
    // city street grids
    for (const c of CITIES) {
      const n = c.size > 1200 ? 4 : 3; // grid cells per side
      const span = c.size;
      const step = span / n;
      const x0 = c.x - span / 2;
      const z0 = c.z - span / 2;
      const ids = [];
      for (let i = 0; i <= n; i++) {
        ids.push([]);
        for (let j = 0; j <= n; j++) {
          const id = `${c.id}_${i}_${j}`;
          this.addNode(id, x0 + i * step, z0 + j * step, c.id);
          ids[i].push(id);
        }
      }
      for (let i = 0; i <= n; i++) {
        for (let j = 0; j <= n; j++) {
          if (i < n) this.addEdge(ids[i][j], ids[i + 1][j], 'street');
          if (j < n) this.addEdge(ids[i][j], ids[i][j + 1], 'street');
        }
      }
      c.gridIds = ids;
      c.gridN = n;
    }
    this._planStructures();
  }

  _edgeBetween(a, b) {
    return this.edges.find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  }

  _sampleEdgeRange(edge, s0, s1, step = 15) {
    const pts = [];
    const n = Math.max(2, Math.ceil(Math.abs(s1 - s0) / step));
    for (let i = 0; i <= n; i++) {
      const p = this.edgePoint(edge, s0 + ((s1 - s0) * i) / n);
      pts.push({ x: p.x, z: p.z });
    }
    return pts;
  }

  _planStructures() {
    // Tunnel through a hill on the mountain highway (Steinbach -> Veltora)
    const tunEdge = this._edgeBetween('steinbach', 'veltora');
    if (tunEdge) {
      const s0 = tunEdge.len * 0.5;
      const mid = this.edgePoint(tunEdge, s0);
      TERRAIN_MODS.push({ x: mid.x, z: mid.z, amp: 44, sigma: 60 });
      // tunnel floor = terrain height at the portals (after the hill is applied) so the
      // road runs continuously from the hillside into a flat tunnel
      const portalA = this.edgePoint(tunEdge, s0 - 95);
      const portalB = this.edgePoint(tunEdge, s0 + 95);
      const y = Math.max(heightAt(portalA.x, portalA.z), heightAt(portalB.x, portalB.z));
      const pts = this._sampleEdgeRange(tunEdge, s0 - 95, s0 + 95);
      TUNNELS.push({ pts, y, hw: 11.5, edge: tunEdge, s0: s0 - 95, s1: s0 + 95 });
    }
    // Bridge across a valley on the Aldenbrook -> Port Corvane highway
    const brEdge = this._edgeBetween('aldenbrook', 'corvane');
    if (brEdge) {
      const s0 = brEdge.len * 0.5;
      const mid = this.edgePoint(brEdge, s0);
      const y = heightAt(mid.x, mid.z);
      TERRAIN_MODS.push({ x: mid.x, z: mid.z, amp: -26, sigma: 85 });
      const pts = this._sampleEdgeRange(brEdge, s0 - 150, s0 + 150);
      BRIDGES.push({ pts, y, hw: 10.5, edge: brEdge, s0: s0 - 150, s1: s0 + 150 });
    }
    this.bridges = BRIDGES;
    this.tunnels = TUNNELS;
  }

  _edgeKind(a, b) {
    const ca = CITIES.find((c) => c.id === a);
    const cb = CITIES.find((c) => c.id === b);
    const dist = Math.hypot(ca.x - cb.x, ca.z - cb.z);
    return dist > 800 ? 'highway' : 'country';
  }

  // ---------------- sampling helpers ----------------
  edgePoint(edge, s) {
    // returns {x, z, tx, tz} at distance s along edge
    const L = edge.len;
    s = ((s % L) + L) % L;
    let lo = 0;
    let hi = edge.cum.length - 1;
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1;
      if (edge.cum[mid] <= s) lo = mid;
      else hi = mid;
    }
    const p0 = edge.pts[lo];
    const p1 = edge.pts[Math.min(lo + 1, edge.pts.length - 1)];
    const segLen = edge.cum[lo + 1] - edge.cum[lo] || 1;
    const t = (s - edge.cum[lo]) / segLen;
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const d = Math.hypot(dx, dz) || 1;
    return { x: p0.x + dx * t, z: p0.z + dz * t, tx: dx / d, tz: dz / d };
  }

  // nearest point on any edge to (x,z) — used for speed limits, on-road test
  nearestEdge(x, z, maxDist = 60) {
    let best = null;
    let bestD = maxDist;
    for (const e of this.edges) {
      // coarse: sample every 6th point
      for (let i = 0; i < e.pts.length; i++) {
        const p = e.pts[i];
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
    }
    return best ? { edge: best, dist: bestD } : null;
  }

  // Dijkstra over the node graph
  route(fromId, toId) {
    const dist = new Map();
    const prev = new Map();
    const visited = new Set();
    for (const id of this.nodes.keys()) dist.set(id, Infinity);
    dist.set(fromId, 0);
    while (true) {
      let u = null;
      let best = Infinity;
      for (const [id, d] of dist) {
        if (!visited.has(id) && d < best) {
          best = d;
          u = id;
        }
      }
      if (u === null || u === toId) break;
      visited.add(u);
      const n = this.nodes.get(u);
      for (const eid of n.edges) {
        const e = this.edges[eid];
        const v = e.a === u ? e.b : e.a;
        const nd = best + e.len;
        if (nd < dist.get(v)) {
          dist.set(v, nd);
          prev.set(v, { node: u, edge: eid });
        }
      }
    }
    const path = [];
    let cur = toId;
    let guard = 0;
    while (cur !== fromId && prev.has(cur) && guard++ < 5000) {
      const p = prev.get(cur);
      path.unshift({ edge: this.edges[p.edge], from: p.node, to: cur });
      cur = p.node;
    }
    if (cur !== fromId) return null;
    return { path, length: dist.get(toId) };
  }

  nearestNode(x, z) {
    let best = null;
    let bd = Infinity;
    for (const n of this.nodes.values()) {
      if (n.city === null) continue;
      const d = Math.hypot(n.x - x, n.z - z);
      if (d < bd) {
        bd = d;
        best = n;
      }
    }
    return best;
  }

  // ---------------- terrain ----------------
  _buildTerrain() {
    const S = 30000;
    const seg = 190;
    const geo = new THREE.PlaneGeometry(S, S, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);
      const t = THREE.MathUtils.clamp((h - 4) / 36, 0, 1);
      c.setHSL(0.26 - t * 0.08, 0.34 - t * 0.12, 0.26 + t * 0.16);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const grassTex = makeGrassTexture();
    grassTex.repeat.set(60, 60);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grassTex, roughness: 0.96, metalness: 0 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    this.group.add(mesh);
    this.terrain = mesh;
  }

  // ---------------- roads ----------------
  _buildRoads() {
    const tex2 = makeRoadTexture(2);
    const tex4 = makeRoadTexture(4);
    const mat2 = new THREE.MeshStandardMaterial({ map: tex2, roughness: 0.82, metalness: 0.05 });
    const mat4 = new THREE.MeshStandardMaterial({ map: tex4, roughness: 0.82, metalness: 0.05 });
    this.roadMaterials = [mat2, mat4];

    // one merged geometry per road class keeps draw calls at 2
    const buckets = { 2: { pos: [], uv: [], idx: [] }, 4: { pos: [], uv: [], idx: [] } };
    for (const e of this.edges) {
      const pts = e.pts;
      const b = buckets[e.lanes >= 4 ? 4 : 2];
      const base = b.pos.length / 3;
      const half = e.width / 2;
      let dist = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const pn = pts[Math.min(i + 1, pts.length - 1)];
        const pp = pts[Math.max(i - 1, 0)];
        let tx = pn.x - pp.x;
        let tz = pn.z - pp.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl;
        tz /= tl;
        const nx = -tz;
        const nz = tx;
        if (i > 0) dist += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
        const lx = p.x + nx * half;
        const lz = p.z + nz * half;
        const rx = p.x - nx * half;
        const rz = p.z - nz * half;
        b.pos.push(lx, groundHeight(lx, lz) + 0.08, lz);
        b.pos.push(rx, groundHeight(rx, rz) + 0.08, rz);
        b.uv.push(0, dist / (e.width * 2));
        b.uv.push(1, dist / (e.width * 2));
        if (i < pts.length - 1) {
          const a = base + i * 2;
          b.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
    for (const key of [2, 4]) {
      const b = buckets[key];
      if (!b.pos.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, key === 4 ? mat4 : mat2);
      mesh.receiveShadow = true;
      mesh.name = 'roads_' + key;
      this.group.add(mesh);
    }
  }

  // ---------------- cities ----------------
  _buildCities() {
    const buildingMats = [
      new THREE.MeshStandardMaterial({ color: 0x8d939c, roughness: 0.85 }),
      new THREE.MeshStandardMaterial({ color: 0xa4a09a, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x707a86, roughness: 0.8 }),
    ];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    this.cityGroups = {};
    const entries = [[], [], []]; // per material: {x,y,z,w,h,d}
    this.cityLabels = [];

    for (const c of CITIES) {
      const n = c.gridN;
      const span = c.size;
      const step = span / n;
      const x0 = c.x - span / 2;
      const z0 = c.z - span / 2;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const bx = x0 + (i + 0.5) * step;
          const bz = z0 + (j + 0.5) * step;
          const bw = step - 24;
          const bd = step - 24;
          const count = c.size > 1200 ? 4 : 3;
          for (let k = 0; k < count; k++) {
            const w = 10 + this.rand() * (bw / count) * 0.72;
            const d = 10 + this.rand() * (bd / count) * 0.72;
            const px = bx + (this.rand() - 0.5) * (bw - w);
            const pz = bz + (this.rand() - 0.5) * (bd - d);
            const hBase = c.tier === 'Metropolis' ? 22 : c.tier === 'City' ? 14 : 9;
            const h = hBase + this.rand() * (c.tier === 'Metropolis' ? 95 : 40);
            const mi = Math.floor(this.rand() * 3);
            entries[mi].push({ x: px, y: heightAt(px, pz) + h / 2, z: pz, w, h, d });
            entries[0].push({ x: px, y: heightAt(px, pz) + h + 0.6, z: pz, w: w * 0.7, h: 1.2, d: d * 0.7 });
            this.buildings.push({ x: px, z: pz, hw: w / 2, hd: d / 2, h });
          }
        }
      }
      const label = makeLabel(c.name, c.tier);
      label.position.set(c.x, heightAt(c.x, c.z) + 140, c.z);
      this.group.add(label);
      this.cityLabels.push(label);
    }

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let mi = 0; mi < 3; mi++) {
      const list = entries[mi];
      if (!list.length) continue;
      const inst = new THREE.InstancedMesh(boxGeo, buildingMats[mi], list.length);
      inst.receiveShadow = true;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        m.compose(new THREE.Vector3(e.x, e.y, e.z), q, new THREE.Vector3(e.w, e.h, e.d));
        inst.setMatrixAt(i, m);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false;
      this.group.add(inst);
    }
    this.cityGroups = {};
  }

  // ---------------- scenery: trees, rocks ----------------
  _buildScenery() {
    const treeCount = 9000;
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 4, 5);
    const leafGeo = new THREE.ConeGeometry(2.6, 8, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3626, roughness: 1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x24512c, roughness: 0.95 });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, treeCount);
    trunks.castShadow = false;
    leaves.castShadow = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    let placed = 0;
    let guard = 0;
    while (placed < treeCount && guard++ < treeCount * 6) {
      let x, z;
      if (this.rand() < 0.65) {
        // cluster near roads
        const e = this.edges[Math.floor(this.rand() * this.edges.length)];
        const p = this.edgePoint(e, this.rand() * e.len);
        const side = this.rand() < 0.5 ? 1 : -1;
        const off = e.width / 2 + 12 + this.rand() * 90;
        x = p.x - p.tz * side * off;
        z = p.z + p.tx * side * off;
      } else {
        x = (this.rand() - 0.5) * 29000;
        z = (this.rand() - 0.5) * 29000;
      }
      if (this.nearestEdge(x, z, 30)) continue;
      if (this._inCity(x, z, 40)) continue;
      const h = heightAt(x, z);
      const sc = 0.7 + this.rand() * 1.1;
      p.set(x, h + 2 * sc, z);
      s.set(sc, sc, sc);
      m.compose(p, q, s);
      trunks.setMatrixAt(placed, m);
      p.set(x, h + 6.4 * sc, z);
      m.compose(p, q, s);
      leaves.setMatrixAt(placed, m);
      placed++;
    }
    trunks.count = placed;
    leaves.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    this.group.add(trunks, leaves);
    this.trees = { trunks, leaves };
  }

  _inCity(x, z, pad = 0) {
    for (const c of CITIES) {
      if (Math.abs(x - c.x) < c.size / 2 + pad && Math.abs(z - c.z) < c.size / 2 + pad) return c;
    }
    return null;
  }

  // ---------------- roadside props: street lights, signs, fuel stations ----------------
  _buildProps() {
    const poleGeo = new THREE.CylinderGeometry(0.16, 0.22, 10, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.7, metalness: 0.6 });
    const lampGeo = new THREE.SphereGeometry(0.55, 8, 6);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffe6a8, emissiveIntensity: 2 });
    this.lampMat = lampMat;
    const lightGeo = new THREE.BoxGeometry(2.2, 0.3, 0.9);

    // street lights along highways and city streets every ~140 m (alternating sides)
    let poleCount = 0;
    const poles = [];
    for (const e of this.edges) {
      const spacing = e.kind === 'highway' ? 150 : 120;
      for (let s = spacing / 2; s < e.len; s += spacing) {
        const p = this.edgePoint(e, s);
        const nx = -p.tz;
        const nz = p.tx;
        const side = poleCount % 2 === 0 ? 1 : -1;
        const x = p.x + nx * side * (e.width / 2 + 1.6);
        const z = p.z + nz * side * (e.width / 2 + 1.6);
        poles.push({ x, z, nx, nz, side });
        poleCount++;
      }
    }
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poles.length);
    const lampInst = new THREE.InstancedMesh(lampGeo, lampMat, poles.length);
    const armInst = new THREE.InstancedMesh(lightGeo, poleMat, poles.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3(1, 1, 1);
    poles.forEach((pl, i) => {
      const h = heightAt(pl.x, pl.z);
      m.makeTranslation(pl.x, h + 5, pl.z);
      poleInst.setMatrixAt(i, m);
      m.makeTranslation(pl.x - pl.nx * pl.side * 2.2, h + 10, pl.z - pl.nz * pl.side * 2.2);
      lampInst.setMatrixAt(i, m);
      m.makeTranslation(pl.x - pl.nx * pl.side * 1.1, h + 9.8, pl.z - pl.nz * pl.side * 1.1);
      armInst.setMatrixAt(i, m);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    lampInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    this.group.add(poleInst, lampInst, armInst);
    this.streetLights = poles;

    // speed limit signs at the start of every highway/country edge (instanced)
    const signMat = makeSignMaterial();
    const signGeo = new THREE.PlaneGeometry(2.4, 2.4);
    const postGeo = new THREE.CylinderGeometry(0.07, 0.07, 2.4, 5);
    const signList = [];
    for (const e of this.edges) {
      if (e.kind === 'street') continue;
      const p = this.edgePoint(e, 25);
      const nx = -p.tz;
      const nz = p.tx;
      const x = p.x + nx * (e.width / 2 + 1.2);
      const z = p.z + nz * (e.width / 2 + 1.2);
      signList.push({ x, z, rot: Math.atan2(p.tx, p.tz) + Math.PI, y: heightAt(x, z) });
    }
    const signInst = new THREE.InstancedMesh(signGeo, signMat, signList.length);
    const postInst = new THREE.InstancedMesh(postGeo, poleMat, signList.length);
    const mm = new THREE.Matrix4();
    const qq = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    signList.forEach((sl, i) => {
      qq.setFromEuler(new THREE.Euler(0, sl.rot, 0));
      mm.compose(new THREE.Vector3(sl.x, sl.y + 2.6, sl.z), qq, one);
      signInst.setMatrixAt(i, mm);
      mm.compose(new THREE.Vector3(sl.x, sl.y + 1.2, sl.z), new THREE.Quaternion(), one);
      postInst.setMatrixAt(i, mm);
    });
    signInst.instanceMatrix.needsUpdate = true;
    postInst.instanceMatrix.needsUpdate = true;
    signInst.frustumCulled = false;
    postInst.frustumCulled = false;
    this.group.add(signInst, postInst);

    // fuel stations + depots at cities with the right facility
    this.fuelStations = [];
    this.depots = [];
    for (const c of CITIES) {
      if (c.facilities.includes('fuel')) {
        const x = c.x + c.size / 2 + 50;
        const z = c.z;
        this._makeFuelStation(x, z);
        this.fuelStations.push({ x, z, ex: c.x + c.size / 2, ez: c.z, city: c.id });
      }
      if (c.facilities.includes('warehouse')) {
        const x = c.x - c.size / 2 - 55;
        const z = c.z;
        this._makeDepot(x, z, c);
        // ex/ez is the gate on the street grid next to the depot
        this.depots.push({ x, z, ex: c.x - c.size / 2, ez: c.z, city: c.id, name: c.name + ' Logistics Park' });
      }
    }
  }

  _makeFuelStation(x, z) {
    const g = new THREE.Group();
    const h = heightAt(x, z);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 14), new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.5 }));
    roof.position.set(x, h + 6, z);
    g.add(roof);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 14), new THREE.MeshStandardMaterial({ color: 0xe23b2e, emissive: 0x551008, emissiveIntensity: 0.4 }));
    strip.position.set(x, h + 6.7, z);
    g.add(strip);
    for (const ox of [-10, 0, 10]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 6, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd }));
      col.position.set(x + ox, h + 3, z + 6);
      g.add(col);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2, 0.8), new THREE.MeshStandardMaterial({ color: 0x223344 }));
      pump.position.set(x + ox, h + 1.4, z - 2);
      g.add(pump);
    }
    const sign = makeLabel('FUEL', '24h');
    sign.position.set(x, h + 12, z);
    g.add(sign);
    this.group.add(g);
  }

  _makeDepot(x, z, city) {
    const h = heightAt(x, z);
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.85 });
    for (let i = 0; i < 2; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(70, 14, 34), mat);
      b.position.set(x + i * 78 - 40, h + 7, z);
      g.add(b);
      const door = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.4), new THREE.MeshStandardMaterial({ color: 0x333a42 }));
      door.position.set(x + i * 78 - 40, h + 4, z + 17.2);
      g.add(door);
    }
    const label = makeLabel(city.name + ' Logistics', 'Depot');
    label.position.set(x, h + 26, z);
    g.add(label);
    this.group.add(g);
    this.buildings.push({ x, z, hw: 80, hd: 20, h: 14 });
  }

  // ---------------- bridges and tunnels ----------------
  _buildStructures() {
    const concrete = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.95 });
    const darkConcrete = new THREE.MeshStandardMaterial({ color: 0x30343a, roughness: 0.95, side: THREE.DoubleSide });
    const steel = new THREE.MeshStandardMaterial({ color: 0x8d949c, roughness: 0.5, metalness: 0.7 });
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffe6a8, emissiveIntensity: 2.2 });
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);

    // ---- tunnels ----
    for (const t of TUNNELS) {
      const pts = t.pts;
      const R = 10.2;
      const segs = 12;
      const pos = [];
      const idx = [];
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const a = pts[Math.max(0, i - 1)];
        const b = pts[Math.min(n - 1, i + 1)];
        let tx = b.x - a.x;
        let tz = b.z - a.z;
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl;
        tz /= tl;
        const nx = -tz;
        const nz = tx;
        for (let k = 0; k <= segs; k++) {
          const ang = (k / segs) * Math.PI;
          const off = Math.cos(ang) * R;
          const up = Math.sin(ang) * R * 0.82;
          pos.push(pts[i].x + nx * off, t.y + up - 0.2, pts[i].z + nz * off);
        }
      }
      for (let i = 0; i < n - 1; i++) {
        for (let k = 0; k < segs; k++) {
          const a = i * (segs + 1) + k;
          const b = a + segs + 1;
          idx.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const tube = new THREE.Mesh(geo, darkConcrete);
      tube.name = 'tunnel';
      this.group.add(tube);

      // portals at both ends + ceiling lights
      for (const end of [0, n - 1]) {
        const p = pts[end];
        const q = pts[end === 0 ? 1 : n - 2];
        const yaw = Math.atan2(q.x - p.x, q.z - p.z);
        for (const side of [-1, 1]) {
          const m = new THREE.Mesh(boxGeo, concrete);
          m.position.set(p.x + Math.cos(yaw) * side * (R + 0.4), t.y + 5, p.z - Math.sin(yaw) * side * (R + 0.4));
          m.scale.set(1.6, 12, 2.4);
          m.rotation.y = yaw;
          this.group.add(m);
        }
        const top = new THREE.Mesh(boxGeo, concrete);
        top.position.set(p.x, t.y + 11.2, p.z);
        top.scale.set((R + 1.2) * 2, 1.4, 2.4);
        top.rotation.y = yaw;
        this.group.add(top);
      }
      for (let i = 2; i < n - 2; i += 3) {
        const p = pts[i];
        const lamp = new THREE.Mesh(boxGeo, lampMat);
        lamp.position.set(p.x, t.y + R * 0.78, p.z);
        lamp.scale.set(1.8, 0.18, 0.5);
        this.group.add(lamp);
      }
      // two interior point lights so the tunnel is lit
      for (const f of [0.3, 0.7]) {
        const p = pts[Math.floor((n - 1) * f)];
        const pl = new THREE.PointLight(0xffe6b0, 25, 90, 1.6);
        pl.position.set(p.x, t.y + 7, p.z);
        this.group.add(pl);
      }
    }

    // ---- bridges ----
    for (const b of BRIDGES) {
      const pts = b.pts;
      const n = pts.length;
      for (let i = 0; i < n - 1; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        const dx = q.x - p.x;
        const dz = q.z - p.z;
        const len = Math.hypot(dx, dz) || 1;
        const yaw = Math.atan2(dx, dz);
        const nx = dz / len;
        const nz = -dx / len;
        for (const side of [-1, 1]) {
          const rail = new THREE.Mesh(boxGeo, concrete);
          rail.position.set((p.x + q.x) / 2 + nx * side * (b.hw - 0.5), b.y + 0.75, (p.z + q.z) / 2 + nz * side * (b.hw - 0.5));
          rail.scale.set(0.35, 1.1, len + 0.4);
          rail.rotation.y = yaw;
          rail.castShadow = true;
          this.group.add(rail);
        }
        const girder = new THREE.Mesh(boxGeo, steel);
        girder.position.set((p.x + q.x) / 2, b.y - 0.75, (p.z + q.z) / 2);
        girder.scale.set(b.hw * 2, 1.2, len + 0.4);
        girder.rotation.y = yaw;
        this.group.add(girder);
      }
      for (let i = 2; i < n - 2; i += 3) {
        const p = pts[i];
        const ground = heightAt(p.x, p.z);
        const h = Math.max(2, b.y - 1.2 - ground);
        const pillar = new THREE.Mesh(boxGeo, concrete);
        pillar.position.set(p.x, ground + h / 2, p.z);
        pillar.scale.set(3.2, h, 3.2);
        pillar.castShadow = true;
        this.group.add(pillar);
      }
    }
  }

  // ---------------- landmarks: ports, airport, dealerships, rest stops, villages ----------------
  _buildLandmarks() {
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const concrete = new THREE.MeshStandardMaterial({ color: 0x8f959c, roughness: 0.9 });
    const steel = new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: 0.55, metalness: 0.6 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x7fb4c8, roughness: 0.1, metalness: 0.7 });
    const containerCols = [0xc0392b, 0x2e6da4, 0x2f7d4f, 0xd4a017, 0x8e44ad, 0x6b7b8c];
    const containerMats = containerCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));

    for (const c of CITIES) {
      const h0 = heightAt(c.x, c.z);
      // ---- port ----
      if (c.facilities.includes('port')) {
        const px = c.x + c.size / 2 + 260;
        const pz = c.z - 150;
        const py = heightAt(px, pz);
        const yard = new THREE.Mesh(new THREE.PlaneGeometry(420, 300), new THREE.MeshStandardMaterial({ color: 0x6b6f74, roughness: 0.95 }));
        yard.rotation.x = -Math.PI / 2;
        yard.position.set(px, py + 0.06, pz);
        this.group.add(yard);
        for (let i = 0; i < 26; i++) {
          const row = i % 5;
          const col = Math.floor(i / 5);
          const m = new THREE.Mesh(boxGeo, containerMats[i % containerMats.length]);
          const stack = (i % 3);
          m.position.set(px - 150 + col * 26, py + 1.4 + stack * 2.7, pz - 110 + row * 14);
          m.scale.set(12, 2.6, 2.5);
          m.castShadow = true;
          this.group.add(m);
        }
        // gantry crane
        for (const sx of [-10, 10]) for (const sz of [-14, 14]) {
          const leg = new THREE.Mesh(boxGeo, steel);
          leg.position.set(px + 90 + sx, py + 13, pz + 40 + sz);
          leg.scale.set(1.2, 26, 1.2);
          this.group.add(leg);
        }
        for (const sz of [-14, 14]) {
          const beam = new THREE.Mesh(boxGeo, steel);
          beam.position.set(px + 90, py + 26, pz + 40 + sz);
          beam.scale.set(28, 1.4, 1.4);
          this.group.add(beam);
        }
        const trolley = new THREE.Mesh(boxGeo, steel);
        trolley.position.set(px + 90, py + 22, pz + 40);
        trolley.scale.set(6, 2, 6);
        this.group.add(trolley);
        const sign = makeLabel(c.name + ' PORT', 'Container terminal');
        sign.position.set(px, py + 42, pz);
        this.group.add(sign);
      }
      // ---- airport ----
      if (c.facilities.includes('airport')) {
        const ax = c.x + c.size / 2 + 760;
        const az = c.z + 420;
        const ay = heightAt(ax, az);
        const runway = new THREE.Mesh(new THREE.PlaneGeometry(1800, 46), new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.9 }));
        runway.rotation.x = -Math.PI / 2;
        runway.position.set(ax, ay + 0.08, az);
        this.group.add(runway);
        for (let i = -8; i <= 8; i++) {
          const dash = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0xffffff }));
          dash.position.set(ax + i * 95, ay + 0.14, az);
          dash.scale.set(40, 0.05, 1.6);
          this.group.add(dash);
        }
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 32, 12), concrete);
        tower.position.set(ax - 600, ay + 16, az + 90);
        this.group.add(tower);
        const cab = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 5, 12), glassMat);
        cab.position.set(ax - 600, ay + 34, az + 90);
        this.group.add(cab);
        const terminal = new THREE.Mesh(boxGeo, concrete);
        terminal.position.set(ax - 560, ay + 8, az + 190);
        terminal.scale.set(160, 16, 50);
        this.group.add(terminal);
        const sign = makeLabel(c.name + ' AIRPORT', 'Runway 09/27');
        sign.position.set(ax - 560, ay + 34, az + 190);
        this.group.add(sign);
      }
      // ---- dealership ----
      if (c.facilities.includes('dealer')) {
        const dx = c.x + c.size / 2 + 150;
        const dz = c.z + c.size / 2 - 120;
        const dy = heightAt(dx, dz);
        const showroom = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0xd8dde3, roughness: 0.5, metalness: 0.3 }));
        showroom.position.set(dx, dy + 6, dz);
        showroom.scale.set(60, 12, 34);
        this.group.add(showroom);
        const front = new THREE.Mesh(boxGeo, glassMat);
        front.position.set(dx, dy + 7, dz + 17.4);
        front.scale.set(50, 7, 0.4);
        this.group.add(front);
        const sign = makeLabel(c.name + ' TRUCK CENTRE', 'Dealership');
        sign.position.set(dx, dy + 22, dz);
        this.group.add(sign);
        this.buildings.push({ x: dx, z: dz, hw: 30, hd: 17, h: 12 });
      }
      // ---- rest stop ----
      if (c.facilities.includes('rest')) {
        const rx = c.x - c.size / 2 - 150;
        const rz = c.z - c.size / 2 - 60;
        const ry = heightAt(rx, rz);
        const lot = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), new THREE.MeshStandardMaterial({ color: 0x5d6167, roughness: 0.95 }));
        lot.rotation.x = -Math.PI / 2;
        lot.position.set(rx, ry + 0.06, rz);
        this.group.add(lot);
        const kiosk = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8 }));
        kiosk.position.set(rx - 30, ry + 2.5, rz - 18);
        kiosk.scale.set(16, 5, 10);
        this.group.add(kiosk);
        const sign = makeLabel('REST AREA', 'Parking · 24h');
        sign.position.set(rx, ry + 12, rz);
        this.group.add(sign);
      }
      // ---- village / town houses ----
      if (c.tier === 'Village' || c.tier === 'Town' || c.tier === 'Mountain Town') {
        const houseCols = [0xd9c7a3, 0xc2a27a, 0xe0d6c2, 0xb98b6a, 0xcfd4d9];
        const roofCols = [0x7a3b2e, 0x5b4a3f, 0x8a5a3c];
        const count = c.tier === 'Village' ? 14 : 10;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + this.rand();
          const rad = c.size / 2 + 70 + this.rand() * 180;
          const hx = c.x + Math.cos(ang) * rad;
          const hz = c.z + Math.sin(ang) * rad;
          if (this.nearestEdge(hx, hz, 30)) continue;
          const hy = heightAt(hx, hz);
          const w = 7 + this.rand() * 4;
          const h = 4 + this.rand() * 2;
          const d = 7 + this.rand() * 4;
          const body = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: houseCols[i % houseCols.length], roughness: 0.9 }));
          body.position.set(hx, hy + h / 2, hz);
          body.scale.set(w, h, d);
          this.group.add(body);
          const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 3.2, 4), new THREE.MeshStandardMaterial({ color: roofCols[i % roofCols.length], roughness: 0.9 }));
          roof.position.set(hx, hy + h + 1.6, hz);
          roof.rotation.y = Math.PI / 4;
          this.group.add(roof);
        }
      }
    }

    // ---- highway rest stops (lay-bys) ----
    let restCount = 0;
    for (const e of this.edges) {
      if (e.kind !== 'highway' || e.len < 2500) continue;
      if (restCount >= 6) break;
      if (restCount % 1 === 0 && restCount < 6) {
        const s = e.len * (0.28 + 0.08 * (restCount % 3));
        const p = this.edgePoint(e, s);
        const nx = -p.tz;
        const nz = p.tx;
        const x = p.x + nx * (e.width / 2 + 30);
        const z = p.z + nz * (e.width / 2 + 30);
        if (this._inCity(x, z, 60)) continue;
        const y = heightAt(x, z);
        const lot = new THREE.Mesh(new THREE.PlaneGeometry(46, 30), new THREE.MeshStandardMaterial({ color: 0x5d6167, roughness: 0.95 }));
        lot.rotation.x = -Math.PI / 2;
        lot.rotation.z = Math.atan2(p.tx, p.tz);
        lot.position.set(x, y + 0.07, z);
        this.group.add(lot);
        const kiosk = new THREE.Mesh(boxGeo, new THREE.MeshStandardMaterial({ color: 0xe8e2d4, roughness: 0.8 }));
        kiosk.position.set(x + nx * 12, y + 2.2, z + nz * 12);
        kiosk.scale.set(10, 4.4, 6);
        kiosk.rotation.y = Math.atan2(p.tx, p.tz);
        this.group.add(kiosk);
        restCount++;
      }
    }
    this.restStops = restCount;
  }

  _buildMountains() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x6e7a86, roughness: 1, flatShading: true });
    const rand = rng(99);
    for (let i = 0; i < 46; i++) {
      const ang = (i / 46) * Math.PI * 2;
      const rad = 11800 + rand() * 1800;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const h = 520 + rand() * 900;
      const r = 900 + rand() * 1100;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6, 1), mat);
      cone.position.set(x, h / 2 - 20, z);
      cone.rotation.y = rand() * Math.PI;
      this.group.add(cone);
    }
  }

  _buildRouteHelpers() {
    this.routeLine = null;
  }

  // highlight a route (array of edge objects) in the 3D world
  showRoute(route) {
    this.clearRoute();
    if (!route) return;
    const pts = [];
    for (const step of route.path) {
      for (const p of step.edge.pts) {
        pts.push(new THREE.Vector3(p.x, heightAt(p.x, p.z) + 0.5, p.z));
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0x35e0ff, linewidth: 3 });
    this.routeLine = new THREE.Line(geo, mat);
    this.group.add(this.routeLine);
  }

  clearRoute() {
    if (this.routeLine) {
      this.group.remove(this.routeLine);
      this.routeLine.geometry.dispose();
      this.routeLine = null;
    }
  }
}

function makeSignMaterial() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(64, 64, 62, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#d32020';
  g.lineWidth = 12;
  g.beginPath();
  g.arc(64, 64, 54, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#111111';
  g.font = 'bold 54px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('100', 64, 68);
  const t = new THREE.CanvasTexture(c);
  return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
}

function makeLabel(text, sub) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(8,14,22,0.72)';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#f5b942';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 508, 124);
  g.fillStyle = '#ffffff';
  g.font = 'bold 52px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, sub ? 52 : 66);
  if (sub) {
    g.fillStyle = '#f5b942';
    g.font = '28px sans-serif';
    g.fillText(sub, 256, 98);
  }
  const t = new THREE.CanvasTexture(c);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
  sp.scale.set(80, 20, 1);
  return sp;
}
