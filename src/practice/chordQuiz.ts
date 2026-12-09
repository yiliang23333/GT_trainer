import { buildChord, CHORD_GROUPS, chordChromas, type ChordType } from '../theory/chords';
import { chroma } from '../theory/neck';
import { pick, shuffle } from './random';

export type ChordQuizMode = 'nameToTones' | 'tonesToName';

export interface ChordQuiz {
  mode: ChordQuizMode;
  root: string;
  type: ChordType;
  /** For `tonesToName`: four distinct chord types on the same root, one of them correct. */
  options: ChordType[];
}

export const CHORD_QUIZ_TYPES: readonly ChordType[] = [...CHORD_GROUPS.triad, ...CHORD_GROUPS.seventh];
const QUIZ_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'Bb', 'Eb'] as const;

export function createChordQuiz(random: () => number): ChordQuiz {
  const mode = pick<ChordQuizMode>(['nameToTones', 'tonesToName'], random);
  const root = pick(QUIZ_ROOTS, random);
  const type = pick(CHORD_QUIZ_TYPES, random);
  const distractors = shuffle(CHORD_QUIZ_TYPES.filter(item => item !== type), random).slice(0, 3);
  return { mode, root, type, options: shuffle([type, ...distractors], random) };
}

export interface ToneGrade {
  correct: boolean;
  missing: number[];
  extra: number[];
}

/** Compares pitch classes, so enharmonic answers (A# vs Bb) count as correct. */
export function gradeTones(root: string, type: ChordType, selected: Iterable<number>): ToneGrade {
  const expected = new Set(chordChromas(buildChord(root, type)));
  const chosen = new Set(selected);
  const missing = [...expected].filter(pc => !chosen.has(pc));
  const extra = [...chosen].filter(pc => !expected.has(pc));
  return { correct: missing.length === 0 && extra.length === 0, missing, extra };
}

export const PITCH_CLASSES = ['C', 'C#/Db', 'D', 'D#/Eb', 'E', 'F', 'F#/Gb', 'G', 'G#/Ab', 'A', 'A#/Bb', 'B'] as const;

export function pitchClassOf(note: string): number {
  return chroma(note);
}
