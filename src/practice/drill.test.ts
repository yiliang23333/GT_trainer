import { describe, expect, it } from 'vitest';
import { classifyOnset, closesOnBeat, expired, openWindow, opensQuestion, reactionMs, validDrill } from './drill';
import { summarize, summarizeRuns, type Attempt } from './stats';

describe('timed drill windows', () => {
  it('opens a question every N beats and judges onsets against the window', () => {
    const config = { everyBeats: 4, windowBeats: 3 };
    expect([0, 1, 4, 8, 9].map(index => opensQuestion(index, config))).toEqual([true, false, true, true, false]);
    const window = openWindow(8, 1000, 500, config);
    expect(window.deadline).toBe(2500);
    expect([10, 11, 12].map(index => closesOnBeat(window, index, config))).toEqual([false, true, true]);
    expect(classifyOnset(window, 900)).toBe('early');
    expect(classifyOnset(window, 1720)).toBe('inside');
    expect(reactionMs(window, 1720)).toBe(720);
    expect(classifyOnset(window, 2600)).toBe('late');
    expect(expired(window, 2500)).toBe(false);
    expect(expired(window, 2501)).toBe(true);
  });
  it('rejects windows longer than the question spacing', () => {
    expect(validDrill({ everyBeats: 4, windowBeats: 4 })).toBe(true);
    expect(validDrill({ everyBeats: 2, windowBeats: 4 })).toBe(false);
  });
});

describe('practice statistics', () => {
  const attempt = (runId: string, time: number, note: Attempt['note'], outcome: Attempt['outcome'], ms: number | null): Attempt => ({
    runId, time, note, expectedMidi: 60, questionType: 'mixed', input: 'listen', timed: runId === 'b', outcome, reactionMs: ms
  });
  const attempts = [
    attempt('a', 1, 'C', 'correct', 800), attempt('a', 2, 'F#', 'wrong', 300), attempt('a', 3, 'F#', 'correct', 2000),
    attempt('b', 10, 'F#', 'timeout', null), attempt('b', 11, 'E', 'correct', 400)
  ];
  it('summarizes accuracy, average correct reaction, slowest and most-missed notes', () => {
    const all = summarize(attempts);
    expect(all.accuracy).toBe(0.6);
    expect(all.timeouts).toBe(1);
    expect(all.averageMs).toBe(1067);
    expect(all.slowest?.note).toBe('F#');
    expect(all.mostMissed).toMatchObject({ note: 'F#', misses: 2, attempts: 3 });
    expect(summarize([])).toMatchObject({ accuracy: null, averageMs: null, slowest: null, mostMissed: null });
  });
  it('groups attempts into runs, newest first', () => {
    const runs = summarizeRuns(attempts);
    expect(runs.map(run => [run.runId, run.attempts, run.timed])).toEqual([['b', 2, true], ['a', 3, false]]);
    expect(runs[0]?.accuracy).toBe(0.5);
  });
});
