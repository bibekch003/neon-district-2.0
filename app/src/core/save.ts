/**
 * Persistence: versioned save slots in localStorage (browser) with
 * export/import. A desktop (Tauri/SQLite) backend can implement the same
 * interface.
 */
import type { MissionState } from '../missions/missions';

export const SAVE_VERSION = 2;

export interface SaveData {
  version: number;
  savedAt: number;
  player: { x: number; z: number; yaw: number; money: number; xp: number; level: number };
  mission: MissionState;
  story: { chapter: number; flags: Record<string, boolean | number>; relations: Record<string, number> };
  world: { timeOfDay: number; weather: string };
  settings: { preset: string; volume: number; sensitivity: number };
  inventory: string[];
  vehiclesOwned: string[];
}

const KEY = 'neon-district-2-save-';

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    player: { x: 0, z: 30, yaw: 0, money: 0, xp: 0, level: 1 },
    mission: { activeId: null, stepIndex: 0, completed: [] },
    story: { chapter: 1, flags: {}, relations: { marcus: 0, elena: 0, victor: 0 } },
    world: { timeOfDay: 0.32, weather: 'clear' },
    settings: { preset: 'balanced', volume: 0.8, sensitivity: 1 },
    inventory: [],
    vehiclesOwned: [],
  };
}

export class SaveManager {
  slot = 0;

  save(data: SaveData): boolean {
    try {
      data.version = SAVE_VERSION;
      data.savedAt = Date.now();
      localStorage.setItem(KEY + this.slot, JSON.stringify(data));
      return true;
    } catch { return false; }
  }

  load(slot = this.slot): SaveData | null {
    try {
      const raw = localStorage.getItem(KEY + slot);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SaveData;
      return migrate(parsed);
    } catch { return null; }
  }

  hasSave(slot = this.slot): boolean {
    try { return localStorage.getItem(KEY + slot) !== null; } catch { return false; }
  }

  clear(slot = this.slot): void {
    try { localStorage.removeItem(KEY + slot); } catch { /* ignore */ }
  }

  export(): string { return JSON.stringify(this.load() ?? defaultSave()); }

  import(json: string): boolean {
    try {
      const parsed = migrate(JSON.parse(json) as SaveData);
      localStorage.setItem(KEY + this.slot, JSON.stringify(parsed));
      return true;
    } catch { return false; }
  }
}

/** Forward-migrate older saves to the current schema. */
export function migrate(data: Partial<SaveData>): SaveData {
  const base = defaultSave();
  const merged: SaveData = {
    ...base,
    ...data,
    version: SAVE_VERSION,
    player: { ...base.player, ...(data.player ?? {}) },
    mission: { ...base.mission, ...(data.mission ?? {}) },
    story: { ...base.story, ...(data.story ?? {}) },
    world: { ...base.world, ...(data.world ?? {}) },
    settings: { ...base.settings, ...(data.settings ?? {}) },
  };
  return merged;
}

export function xpForLevel(level: number): number {
  return Math.round(80 * Math.pow(level, 1.35));
}
