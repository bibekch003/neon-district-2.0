import { migrateState, type GameState } from '../game/state';

const DB_NAME = 'neon-district';
const STORE = 'saves';
const SLOTS = ['slot1', 'slot2', 'slot3', 'auto'];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'slot' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface SaveMeta {
  slot: string;
  savedAt: number;
  level: number;
  money: number;
  chapter: number;
}

export async function saveSlot(slot: string, state: GameState): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ slot, savedAt: Date.now(), state });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadSlot(slot: string): Promise<GameState | null> {
  const db = await openDb();
  const record = await new Promise<{ state: GameState } | undefined>((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(slot);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  db.close();
  if (!record) return null;
  return migrateState(record.state);
}

export async function listSlots(): Promise<SaveMeta[]> {
  const db = await openDb();
  const rows = await new Promise<{ slot: string; savedAt: number; state: GameState }[]>((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return SLOTS.map((slot) => {
    const row = rows.find((r) => r.slot === slot);
    return row
      ? { slot, savedAt: row.savedAt, level: row.state.level ?? 1, money: row.state.money ?? 0, chapter: Math.ceil((row.state.completed?.length ?? 0) / 5) || 1 }
      : { slot, savedAt: 0, level: 0, money: 0, chapter: 0 };
  });
}

export async function deleteSlot(slot: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(slot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export function exportState(state: GameState): string {
  return JSON.stringify({ app: 'neon-district', version: state.version, exportedAt: new Date().toISOString(), state }, null, 2);
}

export function importState(text: string): GameState | null {
  try {
    const parsed = JSON.parse(text) as { app?: string; state?: Partial<GameState> };
    if (parsed.app !== 'neon-district' || !parsed.state) return null;
    return migrateState(parsed.state);
  } catch {
    return null;
  }
}
