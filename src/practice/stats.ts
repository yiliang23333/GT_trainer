import type { Answer, QuestionType, Session } from './session';
import type { Timing } from './playalong';

export type Outcome = 'correct' | 'wrong' | 'timeout';
/** One judged answer as stored locally. No audio is ever stored. */
export interface Attempt {
  runId: string;
  time: number;
  /** Note name as asked (fretboard / scale step) or the chord symbol for strummed chords. */
  note: string;
  /** −1 for chords and harmony targets without a fixed octave. */
  expectedMidi: number;
  questionType: QuestionType | 'scale' | 'chord' | 'harmony';
  input: 'listen' | 'tap';
  timed: boolean;
  outcome: Outcome;
  reactionMs: number | null;
  /** Play-along only: estimated timing against the metronome, when an attack was found. */
  timing?: Timing;
  offsetMs?: number;
}

export interface NoteStat { note: string; attempts: number; misses: number; averageMs: number | null }
export interface Summary {
  attempts: number;
  correct: number;
  timeouts: number;
  accuracy: number | null;
  averageMs: number | null;
  slowest: NoteStat | null;
  mostMissed: NoteStat | null;
  notes: NoteStat[];
  timing: Record<Timing, number>;
}
export type RunKind = 'fretboard' | 'scale' | 'chord' | 'harmony';
export interface RunSummary extends Summary { runId: string; startedAt: number; timed: boolean; kind: RunKind }

function average(values: number[]): number | null {
  return values.length === 0 ? null : Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

/** Reaction times only count correct answers, so a fast wrong guess doesn't look good. */
export function summarize(attempts: readonly Attempt[]): Summary {
  const byNote = new Map<string, Attempt[]>();
  for (const attempt of attempts) byNote.set(attempt.note, [...(byNote.get(attempt.note) ?? []), attempt]);
  const notes: NoteStat[] = [...byNote].map(([note, list]) => ({
    note,
    attempts: list.length,
    misses: list.filter(item => item.outcome !== 'correct').length,
    averageMs: average(list.flatMap(item => item.outcome === 'correct' && item.reactionMs !== null ? [item.reactionMs] : []))
  })).sort((a, b) => b.misses - a.misses || b.attempts - a.attempts || a.note.localeCompare(b.note));
  const correct = attempts.filter(item => item.outcome === 'correct');
  const missed = notes.filter(item => item.misses > 0);
  const timed = notes.filter((item): item is NoteStat & { averageMs: number } => item.averageMs !== null);
  return {
    attempts: attempts.length,
    correct: correct.length,
    timeouts: attempts.filter(item => item.outcome === 'timeout').length,
    accuracy: attempts.length === 0 ? null : correct.length / attempts.length,
    averageMs: average(correct.flatMap(item => item.reactionMs === null ? [] : [item.reactionMs])),
    slowest: timed.length === 0 ? null : timed.reduce((a, b) => (b.averageMs > a.averageMs ? b : a)),
    mostMissed: missed[0] ?? null,
    notes,
    timing: {
      early: attempts.filter(item => item.timing === 'early').length,
      on: attempts.filter(item => item.timing === 'on').length,
      late: attempts.filter(item => item.timing === 'late').length
    }
  };
}

/** Per-run summaries, newest first. */
export function summarizeRuns(attempts: readonly Attempt[]): RunSummary[] {
  const runs = new Map<string, Attempt[]>();
  for (const attempt of attempts) runs.set(attempt.runId, [...(runs.get(attempt.runId) ?? []), attempt]);
  return [...runs].map(([runId, list]) => ({
    ...summarize(list),
    runId,
    startedAt: Math.min(...list.map(item => item.time)),
    timed: list.some(item => item.timed),
    kind: runKind(list[0]?.questionType)
  })).sort((a, b) => b.startedAt - a.startedAt);
}

function runKind(type: Attempt['questionType'] | undefined): RunKind {
  return type === 'scale' || type === 'chord' || type === 'harmony' ? type : 'fretboard';
}

/** Answers recorded since the session had `previousAnswered` answers, oldest first. */
export function answersSince(previousAnswered: number, session: Session): Answer[] {
  const count = Math.max(0, session.answered - previousAnswered);
  return session.history.slice(0, count).reverse();
}

export function toAttempt(answer: Answer, meta: { runId: string; time: number; input: 'listen' | 'tap'; timed: boolean }): Attempt {
  return {
    runId: meta.runId,
    time: meta.time,
    note: answer.asked.target,
    expectedMidi: answer.asked.midi,
    questionType: answer.asked.type,
    input: answer.kind === 'timeout' ? meta.input : answer.kind,
    timed: meta.timed,
    outcome: answer.correct ? 'correct' : answer.kind === 'timeout' ? 'timeout' : 'wrong',
    reactionMs: answer.reactionMs
  };
}
