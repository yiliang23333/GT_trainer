import { progressions, type ProgressionDef } from '../content';
import { buildChord, INTERVALS, intervalFrom, type ChordType, type IntervalId } from '../theory/chords';
import { resolveProgression } from '../theory/keys';
import { chroma } from '../theory/neck';
import { pick } from './random';

export const EAR_MODES = ['interval', 'quality', 'progression'] as const;
export type EarMode = typeof EAR_MODES[number];

export const EAR_INTERVALS: readonly IntervalId[] = INTERVALS.map(item => item.id).filter(id => id !== 'P1');
export const EAR_QUALITIES: readonly ChordType[] = ['major', 'minor', 'dim', 'aug', 'maj7', 'dom7', 'm7', 'm7b5', 'dim7'];
/** Short loops (≤ 4 bars) are distinguishable by ear; the 12-bar form is too long for a quiz item. */
export const EAR_PROGRESSIONS: readonly ProgressionDef[] = progressions.filter(item => item.bars.length <= 4);
const ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'Bb'] as const;

export type EarSound = { kind: 'notes'; midis: number[] } | { kind: 'chords'; symbols: string[] };

export interface EarQuestion {
  mode: EarMode;
  root: string;
  answer: string;
  options: readonly string[];
}

export function createEarQuestion(mode: EarMode, random: () => number): EarQuestion {
  const root = pick(ROOTS, random);
  switch (mode) {
    case 'interval': return { mode, root, answer: pick(EAR_INTERVALS, random), options: EAR_INTERVALS };
    case 'quality': return { mode, root, answer: pick(EAR_QUALITIES, random), options: EAR_QUALITIES };
    case 'progression': {
      const options = EAR_PROGRESSIONS.map(item => item.id);
      return { mode, root, answer: pick(options, random), options };
    }
  }
}

/** Sound for any option on the question's root, so a wrong answer can be compared with the right one. */
export function earSound(question: EarQuestion, option: string): EarSound {
  if (!question.options.includes(option)) throw new RangeError(`Unknown option ${option}`);
  switch (question.mode) {
    case 'interval': {
      const base = 48 + chroma(question.root);
      return { kind: 'notes', midis: [base, base + intervalFrom(question.root, option as IntervalId).semitones] };
    }
    case 'quality':
      return { kind: 'chords', symbols: [buildChord(question.root, option as ChordType).symbol] };
    case 'progression': {
      const item = EAR_PROGRESSIONS.find(progression => progression.id === option);
      if (!item) throw new RangeError(`Unknown progression ${option}`);
      return { kind: 'chords', symbols: resolveProgression(question.root, item.bars) };
    }
  }
}

export interface EarExplanation {
  answer: string;
  detail: string;
}

/** Facts for the feedback line: interval spelling, chord tones, or the chords of the progression. */
export function explain(question: EarQuestion): EarExplanation {
  switch (question.mode) {
    case 'interval': {
      const info = intervalFrom(question.root, question.answer as IntervalId);
      return { answer: question.answer, detail: `${question.root} → ${info.note} · ${info.semitones}` };
    }
    case 'quality': {
      const chord = buildChord(question.root, question.answer as ChordType);
      return { answer: question.answer, detail: `${chord.symbol}: ${chord.notes.join(' ')} (${chord.degrees.join(' ')})` };
    }
    case 'progression': {
      const sound = earSound(question, question.answer);
      return { answer: question.answer, detail: sound.kind === 'chords' ? sound.symbols.join(' → ') : '' };
    }
  }
}

export interface EarScore {
  answered: number;
  correct: number;
  streak: number;
}

/** Only the first answer to a question counts toward the score. */
export function recordAnswer(score: EarScore, correct: boolean): EarScore {
  return { answered: score.answered + 1, correct: score.correct + Number(correct), streak: correct ? score.streak + 1 : 0 };
}
