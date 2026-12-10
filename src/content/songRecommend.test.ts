import { describe, expect, it } from 'vitest';
import { jamChords } from '../theory/jam';
import type { KeyMode } from '../theory/keys';
import { tokenize } from '../theory/progressionMatch';
import type { ScaleId } from '../theory/scales';
import type { Style } from './index';
import { jamPresets, referenceSongs } from './jam';
import { recommendSongs } from './songRecommend';

const recommend = (tonic: string, mode: KeyMode, bars: string[], voicing: 'triad' | 'seventh' | 'asWritten' = 'asWritten', scaleIds: ScaleId[] = [], style: Style | null = null) =>
  recommendSongs({ tokens: tokenize(jamChords(tonic, mode, bars, voicing)), tonic, mode, scaleIds, style }, referenceSongs);
const ids = (list: { song: { id: string } }[]) => list.map(item => item.song.id);

describe('song recommendations follow the actual chords', () => {
  it('default Am–F–C–G: Let It Be as a rotated loop; key-only songs stay as inspiration', () => {
    const result = recommend('C', 'major', ['vi', 'IV', 'I', 'V'], 'triad', ['minorPentatonic', 'naturalMinor', 'majorPentatonic']);
    expect(result.harmony[0]).toMatchObject({ song: { id: 'let-it-be' }, tier: 'rotation', shift: 0 });
    expect(ids(result.inspiration).slice(0, 2)).toEqual(['imagine', 'hallelujah']);
    expect(result.inspiration.every(item => item.reason === 'key')).toBe(true);
    expect(ids(result.harmony)).not.toContain('imagine');
  });

  it('changing one bar (vi → ii) re-ranks instead of returning the whole library', () => {
    const result = recommend('C', 'major', ['ii', 'IV', 'I', 'V'], 'triad');
    expect(result.harmony.map(item => [item.song.id, item.tier])).toEqual([['let-it-be', 'segment']]);
    expect(result.harmony.length + result.inspiration.length).toBeLessThan(referenceSongs.length);
  });

  it('the same degrees in another key keep the same songs, now with a transposition', () => {
    const result = recommend('D', 'major', ['vi', 'IV', 'I', 'V'], 'triad');
    expect(result.harmony[0]).toMatchObject({ song: { id: 'let-it-be' }, tier: 'rotation', shift: 2 });
    expect(ids(result.inspiration)).not.toContain('imagine');
  });

  it('ii7–V7–Imaj7 puts the evidence-backed jazz songs first', () => {
    const result = recommend('C', 'major', ['ii7', 'V7', 'Imaj7', 'Imaj7']);
    expect(ids(result.harmony).slice(0, 2).sort()).toEqual(['autumn-leaves', 'tune-up']);
    expect(ids(result.harmony)).toContain('satin-doll');
    expect(result.harmony.find(item => item.song.id === 'autumn-leaves')?.shift).toBeNull();
    // Triads only match the skeleton and are labelled as such.
    expect(recommend('C', 'major', ['ii', 'V', 'I', 'I']).harmony[0]).toMatchObject({ tier: 'segment', approx: true });
  });

  it('Andalusian cadence: Sultans (stated key) before Runaway (key not stated); twelve-bar blues finds blues songs', () => {
    const minor = recommend('A', 'minor', ['i', 'bVII', 'bVI', 'V']);
    expect(ids(minor.harmony)).toEqual(['sultans-of-swing', 'runaway', 'walk-dont-run']);
    expect(minor.harmony[0]?.shift).toBe(7);
    const blues = jamPresets.find(preset => preset.id === 'blues-a-shuffle')!;
    const bluesResult = recommend('A', 'major', blues.bars);
    // Only the form is verified for these, so they are form references, never “the same progression”.
    expect(ids(bluesResult.form)).toEqual(['pride-and-joy', 'red-house']);
    expect(ids(bluesResult.harmony)).not.toContain('pride-and-joy');
    expect(ids(bluesResult.harmony)).not.toContain('red-house');
    // Weaker relations stay labelled (IV–I–V shared only as a triad skeleton).
    expect(bluesResult.harmony.every(item => item.tier === 'segment' && item.approx)).toBe(true);
  });

  it('mode-only evidence never becomes a chord match', () => {
    const metal = recommend('E', 'minor', ['I5', 'I5', 'bII5', 'I5'], 'asWritten', ['phrygian'], 'metal');
    expect(metal.harmony).toEqual([]);
    expect(metal.inspiration.filter(item => item.reason === 'color').map(item => item.song.id)).toEqual(['symphony-of-destruction', 'wherever-i-may-roam', 'remember-tomorrow']);
    // Nothing related at all: honest empty result.
    const none = recommend('C', 'major', ['iii', 'vi', 'iii', 'vi'], 'triad');
    expect(none.harmony).toEqual([]);
  });
});
