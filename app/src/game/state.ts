export type Quality = 'performance' | 'balanced' | 'ultra';

export interface Settings {
  quality: Quality;
  sensitivity: number;
  volume: number;
  muted: boolean;
}

export interface GameState {
  version: number;
  playerName: string;
  money: number;
  bank: number;
  xp: number;
  level: number;
  health: number;
  position: { x: number; y: number; z: number };
  yaw: number;
  missionId: string | null;
  objectiveIndex: number;
  completed: string[];
  flags: Record<string, string | number | boolean>;
  relationships: { marcus: number; elena: number; victor: number };
  inventory: string[];
  ownedVehicles: string[];
  vehicleColor: string;
  time: number;
  weather: 'clear' | 'rain' | 'fog' | 'cloudy';
  settings: Settings;
  ending: string | null;
  journal: string[];
  discovered: string[];
}

export const SAVE_VERSION = 3;

export function defaultState(): GameState {
  return {
    version: SAVE_VERSION,
    playerName: 'Rook',
    money: 250,
    bank: 0,
    xp: 0,
    level: 1,
    health: 100,
    position: { x: 0, y: 1.2, z: 120 },
    yaw: 0,
    missionId: null,
    objectiveIndex: 0,
    completed: [],
    flags: {},
    relationships: { marcus: 0, elena: 0, victor: 0 },
    inventory: [],
    ownedVehicles: [],
    vehicleColor: '#ff2d6f',
    time: 19.5,
    weather: 'clear',
    settings: { quality: 'balanced', sensitivity: 0.0022, volume: 0.6, muted: false },
    ending: null,
    journal: [],
    discovered: [],
  };
}

/** Bring any older save up to the current schema. */
export function migrateState(raw: Partial<GameState> | null | undefined): GameState {
  const base = defaultState();
  if (!raw || typeof raw !== 'object') return base;
  const merged: GameState = {
    ...base,
    ...raw,
    settings: { ...base.settings, ...(raw.settings ?? {}) },
    relationships: { ...base.relationships, ...(raw.relationships ?? {}) },
    position: { ...base.position, ...(raw.position ?? {}) },
    flags: { ...(raw.flags ?? {}) },
    inventory: Array.isArray(raw.inventory) ? raw.inventory : [],
    ownedVehicles: Array.isArray(raw.ownedVehicles) ? raw.ownedVehicles : [],
    completed: Array.isArray(raw.completed) ? raw.completed : [],
    journal: Array.isArray(raw.journal) ? raw.journal : [],
    discovered: Array.isArray(raw.discovered) ? raw.discovered : [],
    version: SAVE_VERSION,
  };
  return merged;
}

export function xpForLevel(level: number): number {
  return Math.round(100 * Math.pow(level, 1.35));
}

export function levelForXp(xp: number): number {
  let level = 1;
  while (level < 99 && xp >= xpForLevel(level)) {
    xp -= xpForLevel(level);
    level++;
  }
  return level;
}

export function addXp(state: GameState, amount: number): { leveled: boolean } {
  const before = state.level;
  state.xp += amount;
  state.level = levelForXp(state.xp);
  return { leveled: state.level > before };
}
