import { describe, expect, it } from 'vitest';
import { DEFAULT_PREFS, parsePrefs } from './prefs';
import { storageProblem } from './db';

describe('preferences', () => {
  it('restores valid fields and replaces each invalid one with its default', () => {
    const stored = { lang: 'en', fretboard: { mode: 'tap', type: 'string', range: { strings: [1, 2], minFret: 0, maxFret: 5, naturalsOnly: true }, strictOctave: true } };
    expect(parsePrefs(JSON.stringify(stored))).toEqual(stored);
    expect(parsePrefs('{not json')).toEqual(DEFAULT_PREFS);
    const bad = parsePrefs(JSON.stringify({ lang: 'fr', fretboard: { mode: 'mic-on', type: 'nope', range: { strings: [7], minFret: 3, maxFret: 1, naturalsOnly: false }, strictOctave: 'yes' } }));
    expect(bad).toEqual(DEFAULT_PREFS);
  });

  it('drops a question type the stored range cannot ask', () => {
    // Sweep needs a note on all six strings; one string can't provide that.
    const prefs = parsePrefs(JSON.stringify({ lang: 'zh', fretboard: { mode: 'tap', type: 'sweep', range: { strings: [1], minFret: 0, maxFret: 12, naturalsOnly: false }, strictOctave: false } }));
    expect(prefs.fretboard.type).toBe('mixed');
    expect(prefs.fretboard.range.strings).toEqual([1]);
  });
});

describe('storage problems', () => {
  it('distinguishes quota, unavailable storage and other failures, including wrapped errors', () => {
    expect(storageProblem({ name: 'AbortError', inner: { name: 'QuotaExceededError' } })).toBe('quota');
    expect(storageProblem({ name: 'OpenFailedError' })).toBe('unavailable');
    expect(storageProblem(new Error('boom'))).toBe('failed');
  });
});
