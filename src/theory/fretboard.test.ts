import { describe, expect, it } from 'vitest';
import { isCorrect, midiAt, normalizeNote, noteAt, positionsFor, STRINGS } from './fretboard';

describe('standard tuning fretboard', () => {
  it('maps all open strings and the octave at fret 12', () => {
    const expected = ['E', 'B', 'G', 'D', 'A', 'E'];
    STRINGS.forEach((string, index) => {
      expect(noteAt({ string, fret: 0 })).toBe(expected[index]);
      expect(noteAt({ string, fret: 12 })).toBe(expected[index]);
      expect(midiAt({ string, fret: 12 }) - midiAt({ string, fret: 0 })).toBe(12);
    });
  });
  it('accepts matching pitch classes across strings and octaves', () => {
    expect(isCorrect({ string: 6, fret: 0 }, 'E')).toBe(true);
    expect(isCorrect({ string: 4, fret: 2 }, 'E')).toBe(true);
    expect(isCorrect({ string: 1, fret: 12 }, 'E')).toBe(true);
    expect(isCorrect({ string: 2, fret: 0 }, 'E')).toBe(false);
    expect(positionsFor('E')).toHaveLength(8);
  });
  it('normalizes supported enharmonic spellings consistently', () => {
    expect(isCorrect({ string: 2, fret: 2 }, 'Db')).toBe(true);
    expect(positionsFor('C#')).toEqual(positionsFor('D♭'));
    expect(normalizeNote('F♯')).toBe('F#');
    expect(normalizeNote('Cb')).toBe('B');
    expect(normalizeNote('E#')).toBe('F');
  });
  it('rejects invalid positions and note names', () => {
    for (const fret of [-1, 13, 1.5, NaN]) expect(() => noteAt({ string: 1, fret })).toThrow(RangeError);
    expect(() => normalizeNote('H')).toThrow(RangeError);
  });
});
