/**
 * NEON DISTRICT 2.0 — global tunables.
 * Everything that a designer might want to change lives here.
 */

export const PHYS = {
  fixedDelta: 1 / 60,
  maxFrameDelta: 0.1,
  maxSubSteps: 5,
  chunkSize: 64,
  activeRadiusChunks: 1,
  unloadRadiusChunks: 2,
  chunkBuildsPerFrame: 2,
  nearRadius: 40,
  midRadius: 100,
  sleepLinearThreshold: 0.05,
  sleepAngularThreshold: 0.08,
  sleepDwellTime: 0.4,
  teleportSnapDistance: 4,
} as const;

export const CITY = {
  cell: 58,        // block + road
  block: 44,       // block footprint
  grid: 8,         // blocks from -grid..grid  => 17 x 17  (≈11x the old 5x5 area)
  get roadCenters(): number[] {
    const out: number[] = [];
    for (let g = -(this.grid + 1); g <= this.grid; g++) out.push((g + 0.5) * this.cell);
    return out;
  },
  get radius(): number { return (this.grid + 0.5) * this.cell + 16; },
  /** water starts east of the city, beyond this X */
  get waterX(): number { return (this.grid + 1.6) * this.cell; },
} as const;

export const PLAYER = {
  walkSpeed: 4.6,
  sprintSpeed: 8.2,
  jumpSpeed: 7.4,
  gravity: 22,
  capsuleHalf: 0.55,
  capsuleRadius: 0.35,
  skin: 0.06,
} as const;

export const DAY_LENGTH_SECONDS = 240;

export type GraphicsPreset = 'performance' | 'balanced' | 'ultra';

export interface GraphicsSettings {
  preset: GraphicsPreset;
  resolutionScale: number;
  shadows: boolean;
  drawDistance: number;
  fog: boolean;
  npcDensity: number;
  trafficDensity: number;
}

export const PRESETS: Record<GraphicsPreset, GraphicsSettings> = {
  performance: { preset: 'performance', resolutionScale: 0.75, shadows: false, drawDistance: 160, fog: true, npcDensity: 0.5, trafficDensity: 0.5 },
  balanced:    { preset: 'balanced',    resolutionScale: 1.0,  shadows: true,  drawDistance: 260, fog: true, npcDensity: 0.8, trafficDensity: 0.8 },
  ultra:       { preset: 'ultra',       resolutionScale: 1.5,  shadows: true,  drawDistance: 420, fog: true, npcDensity: 1.0, trafficDensity: 1.0 },
};

export const WEATHER_TYPES = ['clear', 'cloudy', 'rain', 'fog'] as const;
export type WeatherType = (typeof WEATHER_TYPES)[number];

/** Rapier collision groups: (membership << 16) | filter */
export const COLLISION = {
  WORLD: 0x0001,
  VEHICLE: 0x0002,
  PROP: 0x0004,
  PLAYER: 0x0008,
  ALL: 0xffff,
} as const;

export const collisionGroups = (membership: number, filter: number): number =>
  ((membership << 16) | filter) >>> 0;
