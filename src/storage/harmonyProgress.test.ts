import { describe, expect, it } from 'vitest';
import { EMPTY_HARMONY, parseHarmonyProgress, recordClean } from './harmonyProgress';

const known = new Set(['a', 'b']);

describe('harmony progress', () => {
  it('keeps the fastest self-reported tempo', () => {
    let progress = recordClean(EMPTY_HARMONY, 'a', 60);
    progress = recordClean(progress, 'a', 52);
    expect(progress.clean).toEqual({ a: 60 });
    expect(recordClean(progress, 'a', 72).clean).toEqual({ a: 72 });
    expect(() => recordClean(progress, 'a', 1000)).toThrow(RangeError);
  });

  it('drops unknown drills and bad tempos but keeps the rest', () => {
    const raw = JSON.stringify({ version: 1, current: 'gone', clean: { a: 66, b: 'fast', gone: 80, c: 70 } });
    expect(parseHarmonyProgress(raw, known)).toEqual({ ok: true, progress: { clean: { a: 66 }, current: null } });
  });

  it('reports unreadable data instead of treating it as empty progress', () => {
    expect(parseHarmonyProgress('{oops', known).ok).toBe(false);
    expect(parseHarmonyProgress(JSON.stringify({ version: 2, clean: {} }), known).ok).toBe(false);
    expect(parseHarmonyProgress(null, known)).toEqual({ ok: true, progress: EMPTY_HARMONY });
  });
});
