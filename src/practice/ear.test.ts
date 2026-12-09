import { describe, expect, it } from 'vitest';
import { createEarQuestion, EAR_PROGRESSIONS, earSound, explain, recordAnswer } from './ear';

const sequence = (...values: number[]) => () => values.shift() ?? 0;

describe('ear training', () => {
  it('creates interval questions and plays root then interval', () => {
    const question = createEarQuestion('interval', sequence(0.45, 0.3));
    expect(question).toMatchObject({ root: 'F', answer: 'M3' });
    expect(question.options).toHaveLength(12);
    expect(earSound(question, 'M3')).toEqual({ kind: 'notes', midis: [53, 57] });
    expect(earSound(question, 'P8')).toEqual({ kind: 'notes', midis: [53, 65] });
    expect(explain(question).detail).toBe('F → A · 4');
  });

  it('creates chord quality questions with comparable options', () => {
    const question = createEarQuestion('quality', sequence(0, 0.6));
    expect(question).toMatchObject({ root: 'C', answer: 'dom7' });
    expect(earSound(question, 'm7b5')).toEqual({ kind: 'chords', symbols: ['Cm7b5'] });
    expect(explain(question).detail).toBe('C7: C E G Bb (R 3 5 b7)');
  });

  it('uses only short progressions and resolves them in the question key', () => {
    expect(EAR_PROGRESSIONS.every(item => item.bars.length <= 4)).toBe(true);
    const question = createEarQuestion('progression', sequence(0.9, 0));
    expect(question.root).toBe('Bb');
    expect(earSound(question, 'pop-axis')).toEqual({ kind: 'chords', symbols: ['Bb', 'F', 'Gm', 'Eb'] });
    expect(() => earSound(question, 'nope')).toThrow(RangeError);
  });

  it('scores first answers and streaks', () => {
    const one = recordAnswer({ answered: 0, correct: 0, streak: 0 }, true);
    expect(recordAnswer(one, false)).toEqual({ answered: 2, correct: 1, streak: 0 });
    expect(recordAnswer(one, true).streak).toBe(2);
  });
});
