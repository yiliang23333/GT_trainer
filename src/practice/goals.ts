import { NOTE_NAMES, type NoteName } from '../theory/fretboard';
import type { Attempt } from './stats';

/** Short practices with a fixed, finite goal that can actually be completed. */
export type GoalKind = 'fretboard' | 'weak' | 'scale' | 'ear';
export const GOAL_KINDS: readonly GoalKind[] = ['fretboard', 'weak', 'scale', 'ear'];
/** Answers (fretboard/weak/ear) or whole runs (scale) needed to finish. */
export const GOAL_TARGET: Record<GoalKind, number> = { fretboard: 10, weak: 10, scale: 1, ear: 5 };

export interface Goal {
  id: string;
  kind: GoalKind;
  target: number;
  startedAt: number;
  /** Weak-note review only: the notes questions are limited to. */
  focus: NoteName[] | null;
  done: number;
  correct: number;
  reactions: number[];
  /** Notes (or ear answers) that were missed, in order. */
  misses: string[];
  /** Set when the goal is finished; a scale run reports its own step totals. */
  result: { total: number; correct: number } | null;
}

/** One finished short practice as stored locally; `id` is the goal id, so re-saving can't double-count. */
export interface Completion {
  id: string;
  kind: GoalKind;
  startedAt: number;
  completedAt: number;
  total: number;
  correct: number;
  averageMs: number | null;
  misses: string[];
  focus: NoteName[] | null;
}

export function startGoal(kind: GoalKind, id: string, now: number, focus: readonly NoteName[] | null = null): Goal {
  if (kind === 'weak' && (!focus || focus.length === 0)) throw new RangeError('Weak-note review needs notes');
  return { id, kind, target: GOAL_TARGET[kind], startedAt: now, focus: focus ? [...focus] : null, done: 0, correct: 0, reactions: [], misses: [], result: null };
}

export function goalComplete(goal: Goal): boolean {
  return goal.result !== null;
}

/** Counts one judged answer; answers after completion are ignored. */
export function recordGoal(goal: Goal, answer: { correct: boolean; note: string; reactionMs: number | null }): Goal {
  if (goalComplete(goal) || goal.kind === 'scale') return goal;
  const done = goal.done + 1;
  const correct = goal.correct + Number(answer.correct);
  const next: Goal = {
    ...goal,
    done,
    correct,
    reactions: answer.correct && answer.reactionMs !== null ? [...goal.reactions, answer.reactionMs] : goal.reactions,
    misses: answer.correct ? goal.misses : [...goal.misses, answer.note]
  };
  return done >= goal.target ? { ...next, result: { total: done, correct } } : next;
}

/** A scale goal finishes with the run's own totals (steps and first-try hits). */
export function finishScaleGoal(goal: Goal, steps: number, firstTry: number, missed: readonly string[]): Goal {
  if (goalComplete(goal) || goal.kind !== 'scale') return goal;
  return { ...goal, done: 1, correct: firstTry, misses: [...missed], result: { total: steps, correct: firstTry } };
}

export function toCompletion(goal: Goal, now: number): Completion {
  if (!goal.result) throw new RangeError('Goal is not complete');
  const averageMs = goal.reactions.length ? Math.round(goal.reactions.reduce((sum, value) => sum + value, 0) / goal.reactions.length) : null;
  return { id: goal.id, kind: goal.kind, startedAt: goal.startedAt, completedAt: now, total: goal.result.total, correct: goal.result.correct, averageMs, misses: goal.misses, focus: goal.focus };
}

const FRETBOARD_TYPES = new Set<Attempt['questionType']>(['mixed', 'anywhere', 'string', 'sweep']);

export type WeakNotes =
  | { status: 'insufficient'; have: number; need: number }
  | { status: 'none'; checked: number }
  | { status: 'ok'; notes: NoteName[]; checked: number };

/**
 * Weak notes from the most recent fretboard answers only (scale steps and chord symbols are
 * excluded). A note is weak when it was missed at least once and at least as often as it was
 * right. Only notes the current range can ask are offered.
 */
export function weakNotes(attempts: readonly Attempt[], reachable: readonly NoteName[], options = { window: 60, minAnswers: 10, max: 3 }): WeakNotes {
  const recent = attempts.filter(item => FRETBOARD_TYPES.has(item.questionType) && item.expectedMidi >= 0 && (NOTE_NAMES as readonly string[]).includes(item.note)).slice(-options.window);
  if (recent.length < options.minAnswers) return { status: 'insufficient', have: recent.length, need: options.minAnswers };
  const tally = new Map<NoteName, { misses: number; total: number }>();
  for (const item of recent) {
    const note = item.note as NoteName;
    const entry = tally.get(note) ?? { misses: 0, total: 0 };
    entry.total++;
    if (item.outcome !== 'correct') entry.misses++;
    tally.set(note, entry);
  }
  const notes = [...tally]
    .filter(([note, entry]) => entry.misses > 0 && entry.misses * 2 >= entry.total && reachable.includes(note))
    .sort((a, b) => b[1].misses / b[1].total - a[1].misses / a[1].total || b[1].misses - a[1].misses || a[0].localeCompare(b[0]))
    .slice(0, options.max)
    .map(([note]) => note);
  return notes.length ? { status: 'ok', notes, checked: recent.length } : { status: 'none', checked: recent.length };
}

/** Totals for the local calendar day that contains `now`. */
export function todayProgress(completions: readonly Completion[], attempts: readonly Attempt[], now: number): { completions: number; answers: number; correct: number } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const from = start.getTime();
  const answers = attempts.filter(item => item.time >= from && item.time <= now);
  return {
    completions: completions.filter(item => item.completedAt >= from && item.completedAt <= now).length,
    answers: answers.length,
    correct: answers.filter(item => item.outcome === 'correct').length
  };
}
