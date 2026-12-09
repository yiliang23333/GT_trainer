import { midiAt, noteAt, NOTE_NAMES, positionsFor, STRINGS, type NoteName, type Position, type StringNumber } from '../theory/fretboard';

export interface Heard { midi: number; note: NoteName; octave: number; cents: number; frequency: number; clarity: number }
export type Verdict = 'match' | 'wrong-note' | 'wrong-octave' | 'wrong-string' | 'timeout';
/** `reactionMs` runs from the question (or its beat in timed mode) to the answer/onset. */
type AnswerBody =
  | { kind: 'tap'; position: Position; correct: boolean; verdict: Verdict; reactionMs: number | null }
  | { kind: 'listen'; heard: Heard; correct: boolean; verdict: Verdict; reactionMs: number | null }
  | { kind: 'timeout'; correct: false; verdict: 'timeout'; reactionMs: null };
/** The question an answer belongs to, kept so answers can be logged after the session has moved on. */
export interface Asked { question: number; target: NoteName; midi: number; string: StringNumber | null; type: QuestionType }
export type Answer = AnswerBody & { asked: Asked };

/**
 * mixed: "anywhere" and "on string N" questions; anywhere / string: only that kind;
 * sweep: one note on every selected string in turn (low to high), judged by exact MIDI.
 */
export type QuestionType = 'mixed' | 'anywhere' | 'string' | 'sweep';
export const QUESTION_TYPES: readonly QuestionType[] = ['mixed', 'anywhere', 'string', 'sweep'];
export interface PracticeRange { strings: StringNumber[]; minFret: number; maxFret: number; naturalsOnly: boolean }
export const MAX_FRET = 12;
export const FULL_RANGE: PracticeRange = { strings: [...STRINGS], minFret: 0, maxFret: MAX_FRET, naturalsOnly: false };

export interface Sweep { strings: StringNumber[]; midis: number[]; step: number }

export interface Session {
  type: QuestionType;
  range: PracticeRange;
  /** Increments for every new question or sweep step. */
  question: number;
  target: NoteName;
  /** When set, the question asks for the note on this string. */
  string: StringNumber | null;
  /** MIDI note of the position the question was generated from; used in strict-octave and sweep modes. */
  midi: number;
  sweep: Sweep | null;
  strictOctave: boolean;
  /** Weak-note review: questions only ask these notes (null = any note in range). */
  focus: NoteName[] | null;
  answered: number;
  correct: number;
  timeouts: number;
  answer: Answer | null;
  /** Most recent judgments, newest first, kept in memory only. */
  history: Answer[];
}

const HISTORY = 8;

export function startSession(): Session {
  return {
    type: 'mixed', range: FULL_RANGE, question: 0, target: 'E', string: null, midi: midiAt({ string: 6, fret: 0 }), sweep: null,
    strictOctave: false, focus: null, answered: 0, correct: 0, timeouts: 0, answer: null, history: []
  };
}

export function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function isNatural(note: NoteName): boolean {
  return !note.includes('#');
}

/** Every position the range allows; an empty result means the range cannot produce questions. */
export function rangePositions(range: PracticeRange): Position[] {
  if (!Number.isInteger(range.minFret) || !Number.isInteger(range.maxFret) || range.minFret < 0 || range.maxFret > MAX_FRET || range.minFret > range.maxFret) return [];
  return STRINGS.filter(string => range.strings.includes(string)).flatMap(string =>
    Array.from({ length: range.maxFret - range.minFret + 1 }, (_, offset) => ({ string, fret: range.minFret + offset }))
  ).filter(position => !range.naturalsOnly || isNatural(noteAt(position)));
}

/** Notes the range offers on all six strings; a sweep needs one, so it never silently skips strings. */
export function sweepNotes(range: PracticeRange): NoteName[] {
  const positions = rangePositions(range);
  return NOTE_NAMES.filter(note => STRINGS.every(string => positions.some(item => item.string === string && noteAt(item) === note)));
}

export function canPractice(type: QuestionType, range: PracticeRange, focus: readonly NoteName[] | null = null): boolean {
  const allowed = (note: NoteName) => !focus || focus.includes(note);
  return type === 'sweep' ? sweepNotes(range).some(allowed) : rangePositions(range).some(position => allowed(noteAt(position)));
}

function inRange(range: PracticeRange, position: Position): boolean {
  return rangePositions(range).some(item => item.string === position.string && item.fret === position.fret);
}

/** Every fretboard position within the practice range that answers the current question. */
export function solutionsFor(session: Session): Position[] {
  if (session.sweep && session.string !== null) {
    const string = session.string;
    return positionsFor(session.target).filter(position => position.string === string && midiAt(position) === session.midi);
  }
  return positionsFor(session.target).filter(position =>
    inRange(session.range, position) &&
    (session.string === null || position.string === session.string) && (!session.strictOctave || midiAt(position) === session.midi)
  );
}

export function judgeHeard(session: Session, midi: number): Verdict {
  if (NOTE_NAMES[((midi % 12) + 12) % 12] !== session.target) return 'wrong-note';
  if ((session.strictOctave || session.sweep) && midi !== session.midi) return 'wrong-octave';
  return 'match';
}

export function judgePosition(session: Session, position: Position): Verdict {
  if (noteAt(position) !== session.target) return 'wrong-note';
  if (session.string !== null && position.string !== session.string) return 'wrong-string';
  if ((session.strictOctave || session.sweep) && midiAt(position) !== session.midi) return 'wrong-octave';
  return 'match';
}

function record(session: Session, body: AnswerBody): Session {
  const answer: Answer = { ...body, asked: { question: session.question, target: session.target, midi: session.midi, string: session.string, type: session.type } };
  return {
    ...session,
    answered: session.answered + 1,
    correct: session.correct + Number(answer.correct),
    timeouts: session.timeouts + Number(answer.kind === 'timeout'),
    answer,
    history: [answer, ...session.history].slice(0, HISTORY)
  };
}

export function answerQuestion(session: Session, position: Position, reactionMs: number | null = null): Session {
  if (session.answer) return session;
  const verdict = judgePosition(session, position);
  return record(session, { kind: 'tap', position, correct: verdict === 'match', verdict, reactionMs });
}

export function answerHeard(session: Session, heard: Heard, reactionMs: number | null = null): Session {
  if (session.answer) return session;
  const verdict = judgeHeard(session, heard.midi);
  return record(session, { kind: 'listen', heard, correct: verdict === 'match', verdict, reactionMs });
}

/** Timed mode: the answer window closed without an answer. */
export function timeoutQuestion(session: Session): Session {
  if (session.answer) return session;
  return record(session, { kind: 'timeout', correct: false, verdict: 'timeout', reactionMs: null });
}

export function setStrictOctave(session: Session, strictOctave: boolean): Session {
  return { ...session, strictOctave };
}

/** Applies new practice settings and asks a fresh question without scoring the current one. */
export function configure(session: Session, type: QuestionType, range: PracticeRange, random: number, focus: readonly NoteName[] | null = null): Session {
  if (focus && focus.length === 0) throw new RangeError('Focus needs at least one note');
  if (!canPractice(type, range, focus)) throw new RangeError(type === 'sweep' ? 'Sweep needs a note on all six strings' : 'Practice range has no positions');
  return pickQuestion({ ...session, type, range: { ...range, strings: [...range.strings] }, focus: focus ? [...focus] : null }, random);
}

/** Moves to the next sweep step, or a new question once the current one is answered. */
export function nextQuestion(session: Session, random: number): Session {
  if (!session.answer) return session;
  const sweep = session.sweep;
  if (sweep && sweep.step < sweep.strings.length - 1) {
    const step = sweep.step + 1;
    return { ...session, question: session.question + 1, sweep: { ...sweep, step }, string: sweep.strings[step] ?? null, midi: sweep.midis[step] ?? session.midi, answer: null };
  }
  return pickQuestion(session, random);
}

/** Moves on without scoring, e.g. when a note can't be played right now. Skips a whole sweep. */
export function skipQuestion(session: Session, random: number): Session {
  return pickQuestion(session, random);
}

function pickQuestion(session: Session, random: number): Session {
  if (!Number.isFinite(random) || random < 0 || random >= 1) throw new RangeError('Random value must be in [0, 1)');
  const allowed = (note: NoteName) => !session.focus || session.focus.includes(note);
  const positions = rangePositions(session.range);
  const asked = positions.filter(position => allowed(noteAt(position)));
  const fresh = asked.filter(position => noteAt(position) !== session.target);
  const candidates = fresh.length > 0 ? fresh : asked;
  const base = { ...session, question: session.question + 1, answer: null };
  if (session.type === 'sweep') {
    const all = sweepNotes(session.range).filter(allowed);
    const others = all.filter(note => note !== session.target);
    const notes = others.length > 0 ? others : all;
    const target = notes[Math.floor(random * notes.length)];
    if (!target) throw new RangeError('Sweep needs a note on all six strings');
    const steps = [...STRINGS].sort((a, b) => b - a).map(string => {
      const position = positions.find(item => item.string === string && noteAt(item) === target);
      if (!position) throw new RangeError('Missing sweep step');
      return { string, midi: midiAt(position) };
    });
    const first = steps[0];
    if (!first) throw new RangeError('Missing sweep step');
    return { ...base, target, string: first.string, midi: first.midi, sweep: { strings: steps.map(step => step.string), midis: steps.map(step => step.midi), step: 0 } };
  }
  const pool = candidates.flatMap(position =>
    session.type === 'anywhere' ? [{ position, onString: false }]
      : session.type === 'string' ? [{ position, onString: true }]
        : [{ position, onString: false }, { position, onString: true }]
  );
  const choice = pool[Math.floor(random * pool.length)];
  if (!choice) throw new RangeError('Practice range has no positions');
  return { ...base, target: noteAt(choice.position), string: choice.onString ? choice.position.string : null, midi: midiAt(choice.position), sweep: null };
}
