import { describe, expect, it } from 'vitest';
import { parsePhraseBpm, parsePhraseProgress, serializePhraseProgress } from './phraseProgress';

const known = new Set(['a', 'b']);

describe('phrase lesson progress', () => {
  it('round-trips the current lesson, step and self-reported practised lessons', () => {
    const progress = { current: { id: 'b', step: 'slow' as const, bpm: 56 }, practised: ['a'] };
    expect(parsePhraseProgress(serializePhraseProgress(progress), known)).toEqual({ progress, ok: true });
  });

  it('still reads progress saved before the practice tempo existed, and clamps a stored tempo', () => {
    const old = JSON.stringify({ version: 1, current: { id: 'a', step: 'apply' }, practised: [] });
    expect(parsePhraseProgress(old, known).progress.current).toEqual({ id: 'a', step: 'apply' });
    const wild = JSON.stringify({ version: 1, current: { id: 'a', step: 'slow', bpm: 999 }, practised: [] });
    expect(parsePhraseProgress(wild, known).progress.current).toEqual({ id: 'a', step: 'slow', bpm: 200 });
    expect(parsePhraseBpm('56')).toBe(56);
    expect(parsePhraseBpm('fast')).toBeNull();
    expect(parsePhraseBpm(null)).toBeNull();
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
