import { describe, expect, it } from 'vitest';
import { parsePhraseProgress, serializePhraseProgress } from './phraseProgress';

const known = new Set(['a', 'b']);

describe('phrase lesson progress', () => {
  it('round-trips the current lesson, step and self-reported practised lessons', () => {
    const progress = { current: { id: 'b', step: 'slow' as const }, practised: ['a'] };
    expect(parsePhraseProgress(serializePhraseProgress(progress), known)).toEqual({ progress, ok: true });
  });

  it('drops unknown lessons, bad steps and duplicates without failing the rest', () => {
    const raw = JSON.stringify({ version: 1, current: { id: 'b', step: 'mastered' }, practised: ['a', 'a', 'gone', 3] });
    expect(parsePhraseProgress(raw, known)).toEqual({ progress: { current: null, practised: ['a'] }, ok: true });
  });

  it('reports unreadable data instead of silently treating it as empty', () => {
    expect(parsePhraseProgress('{oops', known).ok).toBe(false);
    expect(parsePhraseProgress(JSON.stringify({ version: 2, practised: [] }), known).ok).toBe(false);
    expect(parsePhraseProgress(null, known)).toEqual({ progress: { current: null, practised: [] }, ok: true });
  });
});
