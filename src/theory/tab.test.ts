import { describe, expect, it } from 'vitest';
import { phraseNotes, splitBars, toAlphaTex, toTextTab, type PhraseEvent } from './tab';

const note = (string: 1 | 2 | 3 | 4 | 5 | 6, fret: number, beats: number): PhraseEvent => ({ kind: 'note', string, fret, beats, outside: false });
const rest = (beats: number): PhraseEvent => ({ kind: 'rest', beats });
const lick = [note(1, 5, 1), note(2, 8, 0.5), rest(0.5), note(3, 7, 2), note(6, 0, 4)];

describe('tab', () => {
  it('splits bars and rejects bad rhythms', () => {
    expect(splitBars(lick, 4).map(bar => bar.length)).toEqual([4, 1]);
    expect(() => splitBars([note(1, 0, 3), note(1, 0, 2)], 4)).toThrow('crosses a barline');
    expect(() => splitBars([note(1, 0, 2)], 4)).toThrow('incomplete');
    expect(() => splitBars([note(1, 0, 0.3)], 4)).toThrow('Unsupported duration');
  });

  it('writes alphaTex with fret.string.duration and rests', () => {
    expect(toAlphaTex(lick, 90, 4)).toBe('\\tempo 90\n\\ts 4 4\n.\n\\staff {tabs}\n5.1.4 8.2.8 r.8 7.3.2 | 0.6.1 |');
  });

  it('draws a text tab with one column per event', () => {
    const lines = toTextTab([note(1, 5, 1), note(2, 10, 1), rest(1), note(6, 0, 1)], 4);
    expect(lines).toEqual([
      'e|-5------------|',
      'B|----10--------|',
      'G|--------------|',
      'D|--------------|',
      'A|--------------|',
      'E|-----------0--|'
    ]);
  });

  it('lists note onsets in beats with standard-tuning pitches', () => {
    expect(phraseNotes(lick)).toEqual({
      notes: [{ midi: 69, start: 0, duration: 1 }, { midi: 67, start: 1, duration: 0.5 }, { midi: 62, start: 2, duration: 2 }, { midi: 40, start: 4, duration: 4 }],
      beats: 8
    });
  });
});
