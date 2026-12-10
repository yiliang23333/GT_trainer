/** Where the learner is in the phrase lessons, and which lessons they say they have practised (self-report, not scoring). */
export const LESSON_STEPS = ['listen', 'slow', 'apply'] as const;
export type LessonStep = typeof LESSON_STEPS[number];

export interface PhraseProgress {
  /** `bpm` is the learner's current practice tempo for that lesson; absent in data saved before it existed. */
  current: { id: string; step: LessonStep; bpm?: number } | null;
  practised: string[];
}

export const PHRASE_MIN_BPM = 40;
export const PHRASE_MAX_BPM = 200;
/** A usable practice tempo, or null for missing/invalid values (never silently replaced by a default here). */
export function parsePhraseBpm(value: unknown): number | null {
  const bpm = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof bpm !== 'number' || !Number.isFinite(bpm)) return null;
  return Math.min(PHRASE_MAX_BPM, Math.max(PHRASE_MIN_BPM, Math.round(bpm)));
}

export const PHRASE_PROGRESS_KEY = 'gt-trainer.phrases.v1';
export const EMPTY_PROGRESS: PhraseProgress = { current: null, practised: [] };

export const isLessonStep = (value: unknown): value is LessonStep => (LESSON_STEPS as readonly unknown[]).includes(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Keeps only ids that still exist, so removed lessons never count; returns `ok: false` for unreadable data. */
export function parsePhraseProgress(raw: string | null, knownIds: ReadonlySet<string>): { progress: PhraseProgress; ok: boolean } {
  if (!raw) return { progress: EMPTY_PROGRESS, ok: true };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { progress: EMPTY_PROGRESS, ok: false }; }
  if (!isObject(data) || data.version !== 1 || !Array.isArray(data.practised)) return { progress: EMPTY_PROGRESS, ok: false };
  const practised = [...new Set(data.practised.filter((id): id is string => typeof id === 'string' && knownIds.has(id)))];
  let current: PhraseProgress['current'] = null;
  if (isObject(data.current) && typeof data.current.id === 'string' && knownIds.has(data.current.id) && isLessonStep(data.current.step)) {
    const bpm = typeof data.current.bpm === 'number' ? parsePhraseBpm(data.current.bpm) : null;
    current = bpm === null ? { id: data.current.id, step: data.current.step } : { id: data.current.id, step: data.current.step, bpm };
  }
  return { progress: { current, practised }, ok: true };
}

export function serializePhraseProgress(progress: PhraseProgress): string {
  return JSON.stringify({ version: 1, current: progress.current, practised: progress.practised });
}

export function loadPhraseProgress(knownIds: ReadonlySet<string>): { progress: PhraseProgress; ok: boolean } {
  try {
    return parsePhraseProgress(window.localStorage.getItem(PHRASE_PROGRESS_KEY), knownIds);
  } catch {
    return { progress: EMPTY_PROGRESS, ok: false };
  }
}

/** Returns false when the browser refuses to store (private mode, quota, disabled storage). */
export function savePhraseProgress(progress: PhraseProgress): boolean {
  try {
    window.localStorage.setItem(PHRASE_PROGRESS_KEY, serializePhraseProgress(progress));
    return true;
  } catch {
    return false;
  }
}
