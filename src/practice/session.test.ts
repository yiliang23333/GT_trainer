import { expect, it } from 'vitest';
import { answerQuestion, nextQuestion, startSession } from './session';

it('scores only the first answer and retains progress on the next question', () => {
  const session = answerQuestion(startSession(), { string: 4, fret: 2 });
  expect(session.correct).toBe(1);
  expect(session.answered).toBe(1);
  expect(answerQuestion(session, { string: 2, fret: 0 })).toBe(session);
  const next = nextQuestion(session, 0);
  expect(next.target).not.toBe(session.target);
  expect(next.answer).toBeNull();
  expect(next.correct).toBe(1);
  expect(next.answered).toBe(1);
});

it('records a wrong answer without incrementing correct count', () => {
  const session = answerQuestion(startSession(), { string: 2, fret: 0 });
  expect(session.answer?.correct).toBe(false);
  expect(session.correct).toBe(0);
  expect(nextQuestion(startSession(), 0)).toEqual(startSession());
  expect(() => nextQuestion(session, 1)).toThrow(RangeError);
});
