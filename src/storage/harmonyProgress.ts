/**
 * Self-reported best clean tempo per harmony drill ("I played every change in time at this BPM").
 * Nothing here is measured or scored by the app.
 */
export interface HarmonyProgress {
  /** Drill id → best tempo the player reported as clean. */
  clean: Record<string, number>;
  /** Last drill opened, so the page resumes where the player left. */
  current: string | null;
}

export const HARMONY_PROGRESS_KEY = 'gt-trainer.harmony.v1';
export const EMPTY_HARMONY: HarmonyProgress = { clean: {}, current: null };
const MIN_BPM = 30;
const MAX_BPM = 240;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const validBpm = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= MIN_BPM && value <= MAX_BPM;

/** Drops unknown drills and invalid tempos; `ok: false` only for unreadable data. */
export function parseHarmonyProgress(raw: string | null, knownIds: ReadonlySet<string>): { progress: HarmonyProgress; ok: boolean } {
  if (!raw) return { progress: EMPTY_HARMONY, ok: true };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { progress: EMPTY_HARMONY, ok: false }; }
  if (!isObject(data) || data.version !== 1 || !isObject(data.clean)) return { progress: EMPTY_HARMONY, ok: false };
  const clean: Record<string, number> = {};
  for (const [id, bpm] of Object.entries(data.clean)) if (knownIds.has(id) && validBpm(bpm)) clean[id] = bpm;
  const current = typeof data.current === 'string' && knownIds.has(data.current) ? data.current : null;
  return { progress: { clean, current }, ok: true };
}

/** Records a clean run; keeps the faster of the old and new tempo. */
export function recordClean(progress: HarmonyProgress, id: string, bpm: number): HarmonyProgress {
  if (!validBpm(bpm)) throw new RangeError('Tempo out of range');
  const best = Math.max(progress.clean[id] ?? 0, bpm);
  return { ...progress, clean: { ...progress.clean, [id]: best } };
}

export function loadHarmonyProgress(knownIds: ReadonlySet<string>): { progress: HarmonyProgress; ok: boolean } {
  try {
    return parseHarmonyProgress(window.localStorage.getItem(HARMONY_PROGRESS_KEY), knownIds);
  } catch {
    return { progress: EMPTY_HARMONY, ok: false };
  }
}

/** Returns false when the browser refuses to store. */
export function saveHarmonyProgress(progress: HarmonyProgress): boolean {
  try {
    window.localStorage.setItem(HARMONY_PROGRESS_KEY, JSON.stringify({ version: 1, ...progress }));
    return true;
  } catch {
    return false;
  }
}
