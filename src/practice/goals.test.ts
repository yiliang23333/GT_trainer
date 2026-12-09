import { describe, expect, it } from 'vitest';
import { finishScaleGoal, recordGoal, startGoal, toCompletion, todayProgress, weakNotes, type Completion } from './goals';
import type { Attempt } from './stats';

const attempt = (note: string, outcome: Attempt['outcome'], extra: Partial<Attempt> = {}): Attempt => ({
  runId: 'r', time: 1000, note, expectedMidi: 60, questionType: 'mixed', input: 'tap', timed: false, outcome, reactionMs: 500, ...extra
});
const ALL = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

describe('short-practice goals', () => {
  it('completes after exactly the target number of answers and ignores later ones', () => {
    let goal = startGoal('fretboard', 'g1', 0);
    for (let index = 0; index < 9; index++) goal = recordGoal(goal, { correct: index % 3 !== 0, note: 'A', reactionMs: 400 });
    expect(goal.result).toBeNull();
    goal = recordGoal(goal, { correct: true, note: 'E', reactionMs: 600 });
    expect(goal.result).toEqual({ total: 10, correct: 7 });
    expect(recordGoal(goal, { correct: false, note: 'B', reactionMs: null })).toBe(goal);
    const done = toCompletion(goal, 99);
    expect(done).toMatchObject({ id: 'g1', kind: 'fretboard', total: 10, correct: 7, misses: ['A', 'A', 'A'] });
    expect(done.averageMs).toBe(Math.round((6 * 400 + 600) / 7));
  });

  it('finishes a scale goal with the run totals and refuses incomplete completions', () => {
    const goal = startGoal('scale', 's1', 0);
    expect(() => toCompletion(goal, 1)).toThrow(RangeError);
    expect(recordGoal(goal, { correct: true, note: 'A', reactionMs: null })).toBe(goal);
    expect(toCompletion(finishScaleGoal(goal, 6, 5, ['C']), 1)).toMatchObject({ total: 6, correct: 5, misses: ['C'] });
    expect(() => startGoal('weak', 'w', 0, [])).toThrow(RangeError);
  });
});

describe('weak notes', () => {
  it('needs enough recent fretboard answers and never counts chord or scale attempts', () => {
    const chords = Array.from({ length: 20 }, () => attempt('Em', 'wrong', { questionType: 'chord', expectedMidi: -1 }));
    const scale = Array.from({ length: 20 }, () => attempt('A', 'wrong', { questionType: 'scale' }));
    expect(weakNotes([...chords, ...scale, attempt('A', 'wrong')], [...ALL])).toEqual({ status: 'insufficient', have: 1, need: 10 });
  });

  it('picks notes missed at least half the time that the range can ask', () => {
    const list = [
      ...Array.from({ length: 6 }, () => attempt('C', 'correct')),
      attempt('F#', 'wrong'), attempt('F#', 'timeout'), attempt('F#', 'correct'),
      attempt('G', 'wrong'), attempt('G', 'correct'),
      attempt('D', 'wrong')
    ];
    expect(weakNotes(list, [...ALL])).toEqual({ status: 'ok', notes: ['D', 'F#', 'G'], checked: 12 });
    expect(weakNotes(list, ['C', 'G'])).toEqual({ status: 'ok', notes: ['G'], checked: 12 });
    expect(weakNotes(list.filter(item => item.outcome === 'correct').concat(Array.from({ length: 6 }, () => attempt('E', 'correct'))), [...ALL]).status).toBe('none');
  });
});

describe('today progress', () => {
  it('only counts the current local day', () => {
    const now = new Date(2026, 3, 2, 15).getTime();
    const yesterday = new Date(2026, 3, 1, 23).getTime();
    const completion = (completedAt: number): Completion => ({ id: String(completedAt), kind: 'ear', startedAt: completedAt, completedAt, total: 5, correct: 4, averageMs: null, misses: [], focus: null });
    expect(todayProgress([completion(now - 1000), completion(yesterday)], [attempt('A', 'correct', { time: now - 5 }), attempt('B', 'wrong', { time: now - 4 }), attempt('C', 'correct', { time: yesterday })], now))
      .toEqual({ completions: 1, answers: 2, correct: 1 });
  });
});
