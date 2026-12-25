/**
 * Street-level detail: crosswalks, traffic lights, benches, bins, hydrants,
 * bus stops and neon shop signs. All static — a handful of draw calls.
 */
import * as THREE from 'three';
import { CITY } from '../config';
import type { CityWorld } from './city';

export interface PropsHandle {
  update(time: number): void;
}

const NEON_WORDS = ['NEON', 'OPEN', 'HOTEL', 'BAR', '24H', 'CITY', 'NOODLES', 'ARCADE'];
const NEON_COLORS = ['#ff4d9d', '#4de1ff', '#ffd24d', '#7dff9a', '#b98cff'];

function makeSignTexture(word: string, color: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(6,10,16,0.92)';
  x.fillRect(0, 0, 256, 64);
  x.strokeStyle = color; x.lineWidth = 4;
  x.strokeRect(4, 4, 248, 56);
  x.font = 'bold 40px monospace';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = color; x.shadowBlur = 18;
  x.fillStyle = color;
  x.fillText(word, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function addCityProps(scene: THREE.Scene, city: CityWorld): PropsHandle {
  const group = new THREE.Group();
  scene.add(group);

  const roads = city.roadCenters;

  /* ---------- crosswalk stripes (one instanced mesh) ---------- */
  {
    const stripes: THREE.Matrix4[] = [];
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (const rx of roads) {
      for (const rz of roads) {
        for (let i = -2; i <= 2; i++) {
          // north / south approaches
          m.compose(new THREE.Vector3(rx + i * 2.0, 0.02, rz - 8.6), q, new THREE.Vector3(0.6, 1, 2.6));
          stripes.push(m.clone());
          m.compose(new THREE.Vector3(rx + i * 2.0, 0.02, rz + 8.6), q, new THREE.Vector3(0.6, 1, 2.6));
          stripes.push(m.clone());
          // east / west approaches
          m.compose(new THREE.Vector3(rx - 8.6, 0.02, rz + i * 2.0), q, new THREE.Vector3(2.6, 1, 0.6));
          stripes.push(m.clone());
          m.compose(new THREE.Vector3(rx + 8.6, 0.02, rz + i * 2.0), q, new THREE.Vector3(2.6, 1, 0.6));
          stripes.push(m.clone());
        }
      }
    }
    const geo = new THREE.BoxGeometry(1, 0.03, 1);
    const mat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.85 });
    const inst = new THREE.InstancedMesh(geo, mat, stripes.length);
    stripes.forEach((mat4, i) => inst.setMatrixAt(i, mat4));
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = true;
    group.add(inst);
  }

  /* ---------- traffic lights at every intersection ---------- */
  const lampMats: { red: THREE.MeshStandardMaterial; amber: THREE.MeshStandardMaterial; green: THREE.MeshStandardMaterial }[] = [];
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.7, metalness: 0.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0x14181e, roughness: 0.8 });
  const poleGeo = new THREE.CylinderGeometry(0.1, 0.12, 4.4, 6);
  const headGeo = new THREE.BoxGeometry(0.5, 1.25, 0.4);
  const bulbGeo = new THREE.SphereGeometry(0.13, 8, 8);

  for (const rx of roads) {
    for (const rz of roads) {
      const corner = new THREE.Group();
      corner.position.set(rx + 5.4, 0, rz + 5.4);

      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.y = 2.2;
      pole.castShadow = true;
      corner.add(pole);

      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 4.6;
      corner.add(head);

      const red = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff2020, emissiveIntensity: 0 });
      const amber = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xffa020, emissiveIntensity: 0 });
      const green = new THREE.MeshStandardMaterial({ color: 0x37e07a, emissive: 0x20ff70, emissiveIntensity: 0 });

      [red, amber, green].forEach((mat, i) => {
        const b = new THREE.Mesh(bulbGeo, mat);
        b.position.set(0, 5.05 - i * 0.42, 0.2);
        corner.add(b);
      });

      lampMats.push({ red, amber, green });
      group.add(corner);
    }
  }

  /* ---------- sidewalk furniture: benches, bins, hydrants ---------- */
  const benchMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.9 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x4a5158, roughness: 0.6, metalness: 0.4 });
  const hydrantMat = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.7 });

  for (let bi = -CITY.grid; bi <= CITY.grid; bi++) {
    for (let bj = -CITY.grid; bj <= CITY.grid; bj++) {
      const cx = bi * CITY.cell, cz = bj * CITY.cell;
      const edge = CITY.block / 2 - 2.6;

      // bench on the north kerb
      const bench = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 0.6), benchMat);
      seat.position.y = 0.62; seat.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 0.12), benchMat);
      back.position.set(0, 0.98, -0.28); back.castShadow = true;
      const legA = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.55), metalMat);
      legA.position.set(-0.9, 0.3, 0);
      const legB = legA.clone(); legB.position.x = 0.9;
      bench.add(seat, back, legA, legB);
      bench.position.set(cx - 7, 0.3, cz - edge);
      group.add(bench);

      // bin
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.9, 8), metalMat);
      bin.position.set(cx + 9, 0.75, cz - edge);
      bin.castShadow = true;
      group.add(bin);

      // hydrant
      const hydrant = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.75, 6), hydrantMat);
      hydrant.position.set(cx + edge, 0.68, cz + 6);
      hydrant.castShadow = true;
      group.add(hydrant);
    }
  }

  /* ---------- neon shop signs on building fronts ---------- */
  const signTextures = NEON_WORDS.map((w, i) => makeSignTexture(w, NEON_COLORS[i % NEON_COLORS.length]));
  const signGeo = new THREE.PlaneGeometry(6.5, 1.6);

  city.buildings.forEach((b, idx) => {
    if (idx % 2 !== 0) return;
    const tex = signTextures[idx % signTextures.length];
    const mat = new THREE.MeshStandardMaterial({
      map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9,
      transparent: true, side: THREE.DoubleSide,
    });
    const sign = new THREE.Mesh(signGeo, mat);
    // put it on the south face, a bit above the pavement
    sign.position.set(b.cx, 4.2, b.z1 + 0.06);
    group.add(sign);
  });

  return {
    update(time: number): void {
      // cycle the traffic lights: 8 s green, 1.5 s amber, 6 s red (offset per junction)
      for (let i = 0; i < lampMats.length; i++) {
        const phase = (time + i * 1.7) % 15.5;
        const l = lampMats[i];
        l.green.emissiveIntensity = phase < 8 ? 2.4 : 0.05;
        l.amber.emissiveIntensity = phase >= 8 && phase < 9.5 ? 2.6 : 0.05;
        l.red.emissiveIntensity = phase >= 9.5 ? 2.4 : 0.05;
      }
    },
  };
}
