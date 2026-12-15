import { canPractice, FULL_RANGE, MAX_FRET, QUESTION_TYPES, type PracticeRange, type QuestionType } from '../practice/session';
import { STRINGS, type StringNumber } from '../theory/fretboard';

/**
 * Non-sensitive preferences kept across reloads. Microphone, monitoring and playback state are
 * deliberately not part of this, so restoring never starts input or sound.
 */
export interface Prefs {
  lang: 'zh' | 'en';
  fretboard: { mode: 'listen' | 'tap'; type: QuestionType; range: PracticeRange; strictOctave: boolean };
}

export const DEFAULT_PREFS: Prefs = { lang: 'zh', fretboard: { mode: 'listen', type: 'mixed', range: FULL_RANGE, strictOctave: false } };
const KEY = 'gt-trainer.prefs.v1';
export { KEY as PREFS_KEY };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function parseRange(value: unknown): PracticeRange | null {
  if (!isObject(value) || !Array.isArray(value.strings)) return null;
  const strings = value.strings.filter((item): item is StringNumber => (STRINGS as readonly unknown[]).includes(item));
  const { minFret, maxFret, naturalsOnly } = value;
  if (strings.length === 0 || strings.length !== value.strings.length || new Set(strings).size !== strings.length) return null;
  if (!Number.isInteger(minFret) || !Number.isInteger(maxFret) || typeof naturalsOnly !== 'boolean') return null;
  const min = minFret as number;
  const max = maxFret as number;
  if (min < 0 || max > MAX_FRET || min > max) return null;
  return { strings, minFret: min, maxFret: max, naturalsOnly };
}

/** Each field is validated on its own; anything invalid falls back to its default. */
export function parsePrefs(raw: string | null): Prefs {
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  if (!isObject(data)) return DEFAULT_PREFS;
  const lang = data.lang === 'en' || data.lang === 'zh' ? data.lang : DEFAULT_PREFS.lang;
  const board = isObject(data.fretboard) ? data.fretboard : {};
  const mode = board.mode === 'tap' || board.mode === 'listen' ? board.mode : DEFAULT_PREFS.fretboard.mode;
  const range = parseRange(board.range) ?? DEFAULT_PREFS.fretboard.range;
  const typeOk = (QUESTION_TYPES as readonly unknown[]).includes(board.type) && canPractice(board.type as QuestionType, range);
  const rangeOk = typeOk || canPractice(DEFAULT_PREFS.fretboard.type, range);
  return {
    lang,
    fretboard: {
      mode,
      type: typeOk ? board.type as QuestionType : DEFAULT_PREFS.fretboard.type,
      range: rangeOk ? range : DEFAULT_PREFS.fretboard.range,
      strictOctave: typeof board.strictOctave === 'boolean' ? board.strictOctave : DEFAULT_PREFS.fretboard.strictOctave
    }
  };
}

export function loadPrefs(): { prefs: Prefs; ok: boolean } {
  try {
    return { prefs: parsePrefs(window.localStorage.getItem(KEY)), ok: true };
  } catch (error) {
    console.error('Loading preferences failed', error);
    return { prefs: DEFAULT_PREFS, ok: false };
  }
}

/** Returns false when the browser refuses to store (private mode, quota, disabled storage). */
export function savePrefs(prefs: Prefs): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(prefs));
    return true;
  } catch (error) {
    console.error('Saving preferences failed', error);
    return false;
  }
}
