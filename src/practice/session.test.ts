import { expect, it } from 'vitest';
import { answerHeard, answerQuestion, canPractice, configure, FULL_RANGE, judgeHeard, judgePosition, nextQuestion, rangePositions, setStrictOctave, skipQuestion, solutionsFor, startSession, sweepNotes, timeoutQuestion, type Heard, type Session } from './session';
import { midiAt, noteAt, type StringNumber } from '../theory/fretboard';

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

it('limits questions to the chosen strings, frets and natural notes', () => {
  const range = { strings: [3, 4] as const, minFret: 5, maxFret: 9, naturalsOnly: true };
  let session = configure(startSession(), 'string', { ...range, strings: [...range.strings] }, 0.3);
  for (let index = 0; index < 40; index++) {
    expect([3, 4]).toContain(session.string);
    expect(session.target).not.toContain('#');
    const solutions = solutionsFor(session);
    expect(solutions.length).toBeGreaterThan(0);
    for (const position of solutions) expect(position.fret >= 5 && position.fret <= 9).toBe(true);
    session = nextQuestion(answerQuestion(session, solutions[0]!), index / 40);
  }
  expect(rangePositions({ strings: [1], minFret: 1, maxFret: 1, naturalsOnly: true })).toEqual([{ string: 1, fret: 1 }]);
  expect(rangePositions({ strings: [6], minFret: 1, maxFret: 2, naturalsOnly: true })).toEqual([{ string: 6, fret: 1 }]);
  expect(() => configure(startSession(), 'mixed', { strings: [], minFret: 0, maxFret: 12, naturalsOnly: false }, 0)).toThrow(RangeError);
});

it('only asks focus notes during a weak-note review and rejects unreachable focus', () => {
  let session = configure(startSession(), 'mixed', FULL_RANGE, 0.5, ['F#', 'C']);
  for (let index = 0; index < 30; index++) {
    expect(['F#', 'C']).toContain(session.target);
    session = nextQuestion(answerQuestion(session, solutionsFor(session)[0]!), index / 30);
  }
  expect(configure(session, 'mixed', FULL_RANGE, 0).focus).toBeNull();
  expect(() => configure(startSession(), 'mixed', { ...FULL_RANGE, naturalsOnly: true }, 0, ['F#'])).toThrow(RangeError);
  expect(() => configure(startSession(), 'mixed', FULL_RANGE, 0, [])).toThrow(RangeError);
});

it('sweeps one note over every string low to high, judged by exact MIDI', () => {
  let session = configure(startSession(), 'sweep', FULL_RANGE, 0);
  const target = session.target;
  const steps = session.sweep!.strings;
  expect(steps).toEqual([6, 5, 4, 3, 2, 1]);
  const played: number[] = [];
  for (const [index, string] of steps.entries()) {
    expect(session.string).toBe(string);
    const [position] = solutionsFor(session);
    expect(noteAt(position!)).toBe(target);
    expect(position!.string).toBe(string);
    played.push(midiAt(position!));
    if (index === 1) expect(judgeHeard(session, session.midi + 12)).toBe('wrong-octave');
    session = answerHeard(session, heard(session.midi));
    expect(session.answer?.correct).toBe(true);
    if (index < steps.length - 1) {
      session = nextQuestion(session, 0.5);
      expect(session.target).toBe(target);
    }
  }
  expect(new Set(played).size).toBeGreaterThan(1);
  expect(session.correct).toBe(6);
  expect(nextQuestion(session, 0.5).target).not.toBe(target);
});

it('records a timeout once and keeps reaction times on answers', () => {
  const timedOut = timeoutQuestion(startSession());
  expect(timedOut).toMatchObject({ answered: 1, correct: 0, timeouts: 1, answer: { kind: 'timeout', verdict: 'timeout' } });
  expect(timeoutQuestion(timedOut)).toBe(timedOut);
  expect(answerHeard(startSession(), heard(40), 640).answer?.reactionMs).toBe(640);
});

it('logs answers recorded in one batch, including a timeout followed by a new question', async () => {
  const { answersSince, toAttempt } = await import('./stats');
  const first = startSession();
  const after = nextQuestion(timeoutQuestion(first), 0.5);
  const [answer] = answersSince(first.answered, after);
  expect(after.target).not.toBe('E');
  expect(toAttempt(answer!, { runId: 'r', time: 1, input: 'listen', timed: true })).toMatchObject({ note: 'E', expectedMidi: 40, outcome: 'timeout', input: 'listen', reactionMs: null });
});

it('sweeps all six strings or rejects ranges that cannot', () => {
  for (const random of [0, 0.3, 0.6, 0.99]) {
    for (const naturalsOnly of [false, true]) {
      const session = configure(startSession(), 'sweep', { ...FULL_RANGE, naturalsOnly }, random);
      expect(session.sweep!.strings).toEqual([6, 5, 4, 3, 2, 1]);
      expect(session.sweep!.midis).toHaveLength(6);
    }
  }
  for (const range of [{ ...FULL_RANGE, minFret: 9, maxFret: 12 }, { ...FULL_RANGE, minFret: 0, maxFret: 5 }, { ...FULL_RANGE, strings: [6, 5, 4, 3, 2] as StringNumber[] }]) {
    expect(rangePositions(range).length).toBeGreaterThan(0);
    expect(sweepNotes(range)).toEqual([]);
    expect(canPractice('sweep', range)).toBe(false);
    expect(canPractice('anywhere', range)).toBe(true);
    expect(() => configure(startSession(), 'sweep', range, 0)).toThrow(RangeError);
  }
});
