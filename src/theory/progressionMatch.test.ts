import { describe, expect, it } from 'vitest';
import { jamChords } from './jam';
import type { KeyMode } from './keys';
import { collapse, matchProgression, qualityOf, tokenize } from './progressionMatch';

const tokens = (tonic: string, mode: KeyMode, bars: string[]) => tokenize(jamChords(tonic, mode, bars, 'asWritten'));
const LET_IT_BE = tokens('C', 'major', ['I', 'V', 'vi', 'IV']);

describe('progression matching', () => {
  it('classifies chord qualities, ignoring extensions', () => {
    expect(qualityOf([0, 4, 7])).toBe('M');
    expect(qualityOf([0, 3, 7, 10])).toBe('m7');
    expect(qualityOf([0, 4, 7, 10, 14])).toBe('7');
    expect(qualityOf([0, 3, 6, 10])).toBe('m7b5');
    expect(qualityOf([0, 7])).toBe('5');
  });

  it('same order in another key is exact, with the shift reported', () => {
    expect(matchProgression(tokens('D', 'major', ['I', 'V', 'vi', 'IV']), LET_IT_BE, true)).toMatchObject({ tier: 'exact', shift: 2, approx: false });
    expect(matchProgression(tokens('C', 'major', ['I', 'V', 'vi', 'IV']), LET_IT_BE, true)).toMatchObject({ tier: 'exact', shift: 0 });
  });

  it('a different starting chord of the same loop is a rotation (vi–IV–I–V vs I–V–vi–IV)', () => {
    expect(matchProgression(tokens('C', 'major', ['vi', 'IV', 'I', 'V']), LET_IT_BE, true)).toMatchObject({ tier: 'rotation', shift: 0 });
    // Same pitches written in A minor are the same loop.
    expect(matchProgression(tokens('A', 'minor', ['i', 'bVI', 'bIII', 'bVII']), LET_IT_BE, true)).toMatchObject({ tier: 'rotation', shift: 0 });
  });

  it('the same chords in another order do not match as a loop', () => {
    const result = matchProgression(tokens('C', 'major', ['I', 'vi', 'V', 'IV']), LET_IT_BE, true);
    expect(result === null || result.tier === 'segment').toBe(true);
    expect(matchProgression(tokens('C', 'major', ['I', 'IV', 'vi', 'V']), LET_IT_BE, true)).toBeNull();
  });

  it('respects chord quality: a major vi does not match minor vi', () => {
    // Only the IV–I–V stretch (across the loop boundary) is still shared.
    expect(matchProgression(tokens('C', 'major', ['I', 'V', 'VI', 'IV']), LET_IT_BE, true)).toMatchObject({ tier: 'segment', length: 3 });
    expect(matchProgression(tokens('C', 'major', ['vi', 'IV', 'ii', 'v']), LET_IT_BE, true)).toBeNull();
  });

  it('repeated bars count as an extended version', () => {
    const twoFive = tokens('C', 'major', ['ii7', 'V7', 'Imaj7']);
    const vamp = tokens('E', 'minor', ['i7', 'i7', 'IV7', 'IV7']);
    expect(matchProgression(vamp, tokens('Bb', 'minor', ['i7', 'IV7']), true)).toMatchObject({ tier: 'extended', shift: 6 });
    expect(collapse(tokens('C', 'major', ['I', 'I', 'V', 'I']), true)).toHaveLength(2);
    expect(matchProgression(tokens('C', 'major', ['ii7', 'V7', 'Imaj7', 'Imaj7']), twoFive, false)).toMatchObject({ tier: 'segment', length: 3, approx: false });
  });

  it('triads against sevenths match only as a skeleton', () => {
    const twoFive = tokens('C', 'major', ['ii7', 'V7', 'Imaj7']);
    expect(matchProgression(tokens('F', 'major', ['ii', 'V', 'I', 'I']), twoFive, false)).toMatchObject({ tier: 'segment', approx: true, shift: 5 });
    expect(matchProgression(tokens('G', 'major', ['I', 'V', 'vi', 'IV']), tokens('C', 'major', ['Imaj7', 'V7', 'vi7', 'IVmaj7']), true)).toMatchObject({ tier: 'skeleton', approx: true });
  });

  it('reports a three-chord stretch inside a longer loop as a segment, but not a shared two-chord move', () => {
    expect(matchProgression(tokens('C', 'major', ['ii', 'IV', 'I', 'V']), LET_IT_BE, true)).toMatchObject({ tier: 'segment', length: 3 });
    expect(matchProgression(tokens('C', 'major', ['I', 'V', 'iii', 'ii']), LET_IT_BE, true)).toBeNull();
    // A two-chord section (e.g. an opening ii–V) can match on its own.
    expect(matchProgression(tokens('C', 'major', ['ii7', 'V7', 'iii7', 'vi7']), tokens('C', 'major', ['ii7', 'V7']), false)).toMatchObject({ tier: 'segment', length: 2 });
  });
});
