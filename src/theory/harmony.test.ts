import { describe, expect, it } from 'vitest';
import { jamChords } from './jam';
import { chordAtBeat, chordTypeOf, commonTones, easiestVoicing, targetTones, toneSpots } from './harmony';
import { noteAt } from './fretboard';

describe('chordAtBeat', () => {
  it('advances one chord every beatsPerChord beats and loops', () => {
    expect(chordAtBeat(0, 4, 3)).toEqual({ index: 0, next: 1, beat: 0, changeNext: false });
    expect(chordAtBeat(3, 4, 3)).toMatchObject({ index: 0, changeNext: true });
    expect(chordAtBeat(4, 4, 3)).toMatchObject({ index: 1, beat: 0 });
    expect(chordAtBeat(11, 4, 3)).toMatchObject({ index: 2, next: 0, changeNext: true });
    expect(chordAtBeat(12, 4, 3)).toMatchObject({ index: 0 });
    expect(chordAtBeat(5, 2, 4)).toMatchObject({ index: 2, beat: 1 });
  });
  it('rejects invalid input', () => {
    expect(() => chordAtBeat(-1, 4, 2)).toThrow(RangeError);
    expect(() => chordAtBeat(0, 0, 2)).toThrow(RangeError);
    expect(() => chordAtBeat(0, 4, 0)).toThrow(RangeError);
  });
});

describe('target tones', () => {
  const [dm7, g7, cmaj7] = jamChords('C', 'major', ['ii7', 'V7', 'Imaj7'], 'asWritten');
  it('finds guide tones (3rd and 7th) of a ii–V–I', () => {
    expect(targetTones(dm7!, 'guide').map(tone => tone.note)).toEqual(['F', 'C']);
    expect(targetTones(g7!, 'guide').map(tone => tone.note)).toEqual(['B', 'F']);
    expect(targetTones(cmaj7!, 'guide').map(tone => tone.note)).toEqual(['E', 'B']);
  });
  it('returns no 7th for a triad and the minor 3rd for a minor chord', () => {
    const [c, am] = jamChords('C', 'major', ['I', 'vi'], 'asWritten');
    expect(targetTones(c!, 'seventh')).toEqual([]);
    expect(targetTones(am!, 'third').map(tone => `${tone.note}:${tone.label}`)).toEqual(['C:b3']);
  });
  it('places only targets and roots inside the fret window', () => {
    const spots = toneSpots(g7!, 'third', 2, 5);
    expect(spots.length).toBeGreaterThan(0);
    for (const spot of spots) {
      expect(spot.fret).toBeGreaterThanOrEqual(2);
      expect(spot.fret).toBeLessThanOrEqual(5);
      expect(noteAt(spot)).toMatch(spot.target ? /^(B|Cb)$/ : /^G$/);
    }
    expect(spots.some(spot => spot.target)).toBe(true);
  });
});

describe('shapes for changes', () => {
  it('maps resolved symbols to chord types', () => {
    const chords = jamChords('A', 'major', ['I7', 'vi', 'viidim', 'Imaj7', 'ii7'], 'asWritten');
    expect(chords.map(chordTypeOf)).toEqual(['dom7', 'minor', 'dim', 'maj7', 'm7']);
  });
  it('prefers the open-position shape', () => {
    const [c] = jamChords('C', 'major', ['I'], 'asWritten');
    expect(easiestVoicing(c!)?.shape).toBe('x32010');
  });
  it('lists common tones between two chords', () => {
    const [c, am] = jamChords('C', 'major', ['I', 'vi'], 'asWritten');
    expect(commonTones(c!, am!)).toEqual(['C', 'E']);
    const [a, bb] = jamChords('A', 'major', ['I', 'bII'], 'asWritten');
    expect(commonTones(a!, bb!)).toEqual([]);
  });
});
