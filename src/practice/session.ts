import { midiAt, noteAt, NOTE_NAMES, positionsFor, STRINGS, type NoteName, type Position, type StringNumber } from '../theory/fretboard';

export interface Heard { midi: number; note: NoteName; octave: number; cents: number; frequency: number; clarity: number }
export type Verdict = 'match' | 'wrong-note' | 'wrong-octave' | 'wrong-string';
export type Answer =
  | { kind: 'tap'; position: Position; correct: boolean; verdict: Verdict }
  | { kind: 'listen'; heard: Heard; correct: boolean; verdict: Verdict };

export interface Session {
  target: NoteName;
  /** When set, the question asks for the note on this string. */
  string: StringNumber | null;
  /** MIDI note of the position the question was generated from; used in strict-octave mode. */
  midi: number;
  strictOctave: boolean;
  answered: number;
  correct: number;
  answer: Answer | null;
  /** Most recent judgments, newest first, kept in memory only. */
  history: Answer[];
}

const HISTORY = 8;

export function startSession(): Session {
  return { target: 'E', string: null, midi: midiAt({ string: 6, fret: 0 }), strictOctave: false, answered: 0, correct: 0, answer: null, history: [] };
}

export function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

/** Every fretboard position (frets 0–12) that answers the current question. */
export function solutionsFor(session: Session): Position[] {
  return positionsFor(session.target).filter(position =>
    (session.string === null || position.string === session.string) && (!session.strictOctave || midiAt(position) === session.midi)
  );
}

export function judgeHeard(session: Session, midi: number): Verdict {
  if (NOTE_NAMES[((midi % 12) + 12) % 12] !== session.target) return 'wrong-note';
  if (session.strictOctave && midi !== session.midi) return 'wrong-octave';
  return 'match';
}

export function judgePosition(session: Session, position: Position): Verdict {
  if (noteAt(position) !== session.target) return 'wrong-note';
  if (session.string !== null && position.string !== session.string) return 'wrong-string';
  if (session.strictOctave && midiAt(position) !== session.midi) return 'wrong-octave';
  return 'match';
}

function record(session: Session, answer: Answer): Session {
  return {
    ...session,
    answered: session.answered + 1,
    correct: session.correct + Number(answer.correct),
    answer,
    history: [answer, ...session.history].slice(0, HISTORY)
  };
}

export function answerQuestion(session: Session, position: Position): Session {
  if (session.answer) return session;
  const verdict = judgePosition(session, position);
  return record(session, { kind: 'tap', position, correct: verdict === 'match', verdict });
}

export function answerHeard(session: Session, heard: Heard): Session {
  if (session.answer) return session;
  const verdict = judgeHeard(session, heard.midi);
  return record(session, { kind: 'listen', heard, correct: verdict === 'match', verdict });
}

export function setStrictOctave(session: Session, strictOctave: boolean): Session {
  return { ...session, strictOctave };
}

/**
 * Picks the next question from all positions on frets 0–12, mixing "anywhere" and
 * "on string N" questions, never repeating the previous note name.
 */
export function nextQuestion(session: Session, random: number): Session {
  if (!session.answer) return session;
  return pickQuestion(session, random);
}

/** Moves on without scoring, e.g. when a note can't be played right now. */
export function skipQuestion(session: Session, random: number): Session {
  return pickQuestion(session, random);
}

function pickQuestion(session: Session, random: number): Session {
  if (!Number.isFinite(random) || random < 0 || random >= 1) throw new RangeError('Random value must be in [0, 1)');
  const pool = STRINGS.flatMap(string => Array.from({ length: 13 }, (_, fret) => ({ string, fret })))
    .filter(position => noteAt(position) !== session.target)
    .flatMap(position => [{ position, onString: false }, { position, onString: true }]);
  const choice = pool[Math.floor(random * pool.length)];
  if (!choice) throw new RangeError('Missing question');
  return {
    ...session,
    target: noteAt(choice.position),
    string: choice.onString ? choice.position.string : null,
    midi: midiAt(choice.position),
    answer: null
  };
}
