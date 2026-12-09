import { describe, expect, it } from 'vitest';
import { chordToMidis, diatonicChords, displayNumeral, resolveProgression, romanFor } from './keys';

describe('keys and progressions', () => {
  it('lists diatonic triads, sevenths and chord scales in a major key', () => {
    const chords = diatonicChords('G', 'major');
    expect(chords.map(c => c.roman)).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°']);
    expect(chords.map(c => c.romanSeventh)).toEqual(['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viiø7']);
    expect(chords.map(c => c.triad)).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    expect(chords[1]).toMatchObject({ scaleTonic: 'A', scaleId: 'dorian' });
  });

  it('uses flat degrees in natural minor', () => {
    const chords = diatonicChords('A', 'minor');
    expect(chords.map(c => c.roman)).toEqual(['i', 'ii°', 'bIII', 'iv', 'v', 'bVI', 'bVII']);
    expect(chords[0]).toMatchObject({ seventh: 'Am7', scaleId: 'aeolian' });
  });

  it('resolves and displays numerals', () => {
    expect(resolveProgression('A', ['i', 'bVII', 'bVI', 'V'])).toEqual(['Am', 'G', 'F', 'E']);
    expect(resolveProgression('Bb', ['ii7', 'V7', 'Imaj7'])).toEqual(['Cm7', 'F7', 'Bbmaj7']);
    expect(['ii7', 'viidim', 'bVII', 'i', 'Imaj7'].map(displayNumeral)).toEqual(['ii7', 'vii°', 'bVII', 'i', 'Imaj7']);
    expect(() => romanFor('VIII', '')).toThrow(RangeError);
  });

  it('voices chords for playback with the root in the bass', () => {
    expect(chordToMidis('C')).toEqual([36, 48, 52, 55]);
    expect(chordToMidis('Am7')).toEqual([45, 57, 60, 64, 67]);
    expect(() => chordToMidis('H7')).toThrow(RangeError);
  });
});
