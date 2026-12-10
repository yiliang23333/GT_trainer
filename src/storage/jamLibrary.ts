import { ContentError } from '../content';
import { validateJamConfig, type JamConfig } from '../content/jam';

/** A user's own backing-track settings, kept only in this browser (localStorage). */
export interface SavedJam { id: string; name: string; savedAt: number; config: JamConfig }

export const JAM_LIBRARY_KEY = 'gt-trainer.jam.v1';
export const MAX_SAVED_JAMS = 50;
const MAX_NAME = 60;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Parses stored jams; invalid entries are skipped (and counted) instead of breaking the whole list. */
export function parseJamLibrary(raw: string | null): { items: SavedJam[]; skipped: number } {
  if (!raw) return { items: [], skipped: 0 };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { items: [], skipped: 1 }; }
  if (!isObject(data) || data.version !== 1 || !Array.isArray(data.items)) return { items: [], skipped: 1 };
  const items: SavedJam[] = [];
  let skipped = 0;
  for (const entry of data.items) {
    try {
      if (!isObject(entry) || typeof entry.id !== 'string' || typeof entry.name !== 'string' || typeof entry.savedAt !== 'number' || !isObject(entry.config)) throw new ContentError('bad entry');
      const name = entry.name.trim().slice(0, MAX_NAME);
      if (!name || items.some(item => item.id === entry.id)) throw new ContentError('bad entry');
      items.push({ id: entry.id, name, savedAt: entry.savedAt, config: validateJamConfig(entry.config, 'savedJam', entry.config.bars) });
    } catch {
      skipped++;
    }
  }
  return { items, skipped };
}

export function serializeJamLibrary(items: readonly SavedJam[]): string {
  return JSON.stringify({ version: 1, items });
}

/** `ok` is false when storage could not be read or held unreadable entries (they are left untouched). */
export function loadJamLibrary(): { items: SavedJam[]; ok: boolean } {
  try {
    const { items, skipped } = parseJamLibrary(window.localStorage.getItem(JAM_LIBRARY_KEY));
    return { items, ok: skipped === 0 };
  } catch (error) {
    console.error('Loading saved jams failed', error);
    return { items: [], ok: false };
  }
}

/** Returns false when the browser refuses to store (private mode, quota, disabled storage). */
export function saveJamLibrary(items: readonly SavedJam[]): boolean {
  try {
    window.localStorage.setItem(JAM_LIBRARY_KEY, serializeJamLibrary(items.slice(0, MAX_SAVED_JAMS)));
    return true;
  } catch (error) {
    console.error('Saving jams failed', error);
    return false;
  }
}

export function cleanJamName(name: string): string {
  return name.trim().slice(0, MAX_NAME);
}
