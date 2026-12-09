import { expect, it } from 'vitest';
import { answerHeard, answerQuestion, judgeHeard, judgePosition, nextQuestion, setStrictOctave, skipQuestion, solutionsFor, startSession, type Heard, type Session } from './session';

const heard = (midi: number): Heard => ({ midi, note: 'E', octave: 0, cents: 0, frequency: 0, clarity: 0.95 });

it('scores only the first answer and retains progress on the next question', () => {
  const session = answerQuestion(startSession(), { string: 4, fret: 2 });
  expect(session.correct).toBe(1);
  expect(session.answered).toBe(1);
  expect(answerQuestion(session, { string: 2, fret: 0 })).toBe(session);
  expect(answerHeard(session, heard(40))).toBe(session);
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
  const skipped = skipQuestion(startSession(), 0);
  expect(skipped.target).not.toBe('E');
  expect(skipped.answered).toBe(0);
  expect(() => nextQuestion(session, 1)).toThrow(RangeError);
});

it('judges heard notes by pitch class, with optional strict octave', () => {
  const onString3: Session = { ...startSession(), target: 'A', string: 3, midi: 57 };
  expect(judgeHeard(onString3, 57)).toBe('match');
  expect(judgeHeard(onString3, 69)).toBe('match');
  expect(judgeHeard(onString3, 58)).toBe('wrong-note');
  const strict = setStrictOctave(onString3, true);
  expect(judgeHeard(strict, 69)).toBe('wrong-octave');
  expect(solutionsFor(strict)).toEqual([{ string: 3, fret: 2 }]);
  expect(solutionsFor(onString3)).toEqual([{ string: 3, fret: 2 }]);
  const answered = answerHeard(onString3, { ...heard(56), note: 'G#' });
  expect(answered.answer).toMatchObject({ kind: 'listen', correct: false, verdict: 'wrong-note' });
  expect(answered.history).toHaveLength(1);
});

it('requires the asked string when answering by tap', () => {
  const onString3: Session = { ...startSession(), target: 'A', string: 3, midi: 57 };
  expect(judgePosition(onString3, { string: 3, fret: 2 })).toBe('match');
  expect(judgePosition(onString3, { string: 4, fret: 7 })).toBe('wrong-string');
  expect(judgePosition(setStrictOctave(startSession(), true), { string: 1, fret: 0 })).toBe('wrong-octave');
});

it('mixes anywhere and on-string questions across the whole board', () => {
  const answered = answerQuestion(startSession(), { string: 6, fret: 0 });
  const questions = Array.from({ length: 50 }, (_, index) => nextQuestion(answered, index / 50));
  expect(questions.some(question => question.string === null)).toBe(true);
  expect(questions.some(question => question.string !== null)).toBe(true);
  for (const question of questions) {
    expect(question.target).not.toBe('E');
    expect(solutionsFor(setStrictOctave(question, true)).length).toBeGreaterThan(0);
  }
});
