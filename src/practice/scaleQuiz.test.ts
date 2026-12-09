import { describe, expect, it } from 'vitest';
import { createScaleQuiz, gradeSelection } from './scaleQuiz';

const sequence = (...values: number[]) => () => {
  const value = values.shift();
  if (value === undefined) throw new Error('sequence exhausted');
  return value;
};

describe('scale position quiz', () => {
  it('grades correct, missed and extra selections without double counting', () => {
    const expected = [{ string: 6, fret: 5 }, { string: 6, fret: 8 }] as const;
    const grade = gradeSelection(expected, [{ string: 6, fret: 5 }, { string: 6, fret: 5 }, { string: 5, fret: 6 }]);
    expect(grade.correct).toHaveLength(1);
    expect(grade.missed).toEqual([{ string: 6, fret: 8 }]);
    expect(grade.extra).toEqual([{ string: 5, fret: 6 }]);
    expect(grade.perfect).toBe(false);
    expect(gradeSelection(expected, [...expected]).perfect).toBe(true);
  });

  it('creates a quiz whose expected notes sit inside the CAGED window', () => {
    const quiz = createScaleQuiz(sequence(0.75, 0.7, 0.7));
    expect(quiz).toMatchObject({ root: 'A', scaleId: 'minorPentatonic', shape: 'E' });
    expect(quiz.expected.length).toBeGreaterThan(10);
    expect(quiz.expected.every(position => position.fret >= quiz.window.start && position.fret <= quiz.window.end)).toBe(true);
    expect(() => createScaleQuiz(() => 1)).toThrow(RangeError);
  });
});
