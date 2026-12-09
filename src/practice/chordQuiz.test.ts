import { describe, expect, it } from 'vitest';
import { createChordQuiz, gradeTones } from './chordQuiz';
import { shuffle } from './random';

const sequence = (...values: number[]) => () => values.shift() ?? 0;

describe('chord quiz', () => {
  it('grades by pitch class so enharmonic spellings count', () => {
    expect(gradeTones('Bb', 'dom7', [10, 2, 5, 8])).toEqual({ correct: true, missing: [], extra: [] });
    expect(gradeTones('C', 'minor', [0, 4, 7])).toEqual({ correct: false, missing: [3], extra: [4] });
  });

  it('builds four distinct options that include the answer', () => {
    const quiz = createChordQuiz(sequence(0.6, 0.15, 0.2, 0.5, 0.2, 0.9));
    expect(quiz).toMatchObject({ mode: 'tonesToName', root: 'D', type: 'dim' });
    expect(new Set(quiz.options).size).toBe(4);
    expect(quiz.options).toContain('dim');
  });

  it('shuffles without losing items and rejects invalid random values', () => {
    expect(shuffle([1, 2, 3, 4], sequence(0.99, 0, 0.5)).sort()).toEqual([1, 2, 3, 4]);
    expect(() => createChordQuiz(() => 1)).toThrow(RangeError);
  });
});
