export interface DistrictDef {
  id: string;
  name: string;
  x: number;
  z: number;
  /** half-extents of the district zone */
  w: number;
  d: number;
  palette: number;
  height: [number, number];
  density: number; // 0..1 building fill
  traffic: number; // 0..1 traffic density
  npc: number; // 0..1 pedestrian density
  landmark: string;
  ambience: string;
}

/** Ten districts arranged 5 × 2 across the 480 m city. */
export const DISTRICTS: DistrictDef[] = [
  { id: 'waterfront', name: 'Waterfront', x: -192, z: -120, w: 48, d: 120, palette: 0x2fd4ff, height: [8, 26], density: 0.55, traffic: 0.5, npc: 0.5, landmark: 'Harbour Crane', ambience: 'gulls and hull creak' },
  { id: 'oldtown', name: 'Old Town', x: -96, z: -120, w: 48, d: 120, palette: 0xffb347, height: [10, 24], density: 0.8, traffic: 0.45, npc: 0.75, landmark: 'Clock Arcade', ambience: 'trams and old stone' },
  { id: 'central', name: 'Central City', x: 0, z: -120, w: 48, d: 120, palette: 0x9b6bff, height: [30, 90], density: 0.95, traffic: 0.95, npc: 0.95, landmark: 'Hale Tower', ambience: 'city hum, distant sirens' },
  { id: 'financial', name: 'Financial District', x: 96, z: -120, w: 48, d: 120, palette: 0x4dffb8, height: [26, 78], density: 0.9, traffic: 0.8, npc: 0.8, landmark: 'Mint Exchange', ambience: 'trading floor murmur' },
  { id: 'airport', name: 'Airport District', x: 192, z: -120, w: 48, d: 120, palette: 0xffffff, height: [8, 18], density: 0.35, traffic: 0.7, npc: 0.4, landmark: 'Terminal One', ambience: 'engines and announcements' },
  { id: 'industrial', name: 'Industrial Zone', x: -192, z: 120, w: 48, d: 120, palette: 0xff7a3c, height: [6, 18], density: 0.5, traffic: 0.6, npc: 0.3, landmark: 'Foundry 9', ambience: 'machinery and steam' },
  { id: 'hills', name: 'Residential Hills', x: -96, z: 120, w: 48, d: 120, palette: 0xffd28a, height: [5, 14], density: 0.6, traffic: 0.3, npc: 0.55, landmark: 'Hill Park', ambience: 'dogs, sprinklers' },
  { id: 'neon', name: 'Neon Avenue', x: 0, z: 120, w: 48, d: 120, palette: 0xff2d6f, height: [12, 42], density: 0.9, traffic: 0.85, npc: 0.95, landmark: 'The Arcade', ambience: 'neon buzz, music from clubs' },
  { id: 'university', name: 'University Quarter', x: 96, z: 120, w: 48, d: 120, palette: 0x7ad7ff, height: [8, 20], density: 0.65, traffic: 0.4, npc: 0.85, landmark: 'Library Steps', ambience: 'bikes and chatter' },
  { id: 'suburbs', name: 'Suburbs', x: 192, z: 120, w: 48, d: 120, palette: 0xb6ff8a, height: [4, 10], density: 0.55, traffic: 0.35, npc: 0.5, landmark: 'Maple Green', ambience: 'quiet streets' },
];

export const CITY_HALF = 240;

export function districtAt(x: number, z: number): DistrictDef {
  let best = DISTRICTS[0];
  let bestD = Infinity;
  for (const d of DISTRICTS) {
    const dx = Math.max(0, Math.abs(x - d.x) - d.w);
    const dz = Math.max(0, Math.abs(z - d.z) - d.d);
    const dist = Math.hypot(dx, dz);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return best;
}
