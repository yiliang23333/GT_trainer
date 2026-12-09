import type { Position } from '../theory/fretboard';
import { positionKey } from '../theory/neck';
import { CAGED_SHAPES, cagedShape, cagedWindow, getScale, type CagedShape, type ScaleId } from '../theory/scales';

export interface SelectionGrade {
  correct: Position[];
  missed: Position[];
  extra: Position[];
  perfect: boolean;
}

/** Grades a multi-select answer; duplicates in `selected` are ignored. */
export function gradeSelection(expected: readonly Position[], selected: readonly Position[]): SelectionGrade {
  const expectedKeys = new Set(expected.map(positionKey));
  const unique = new Map(selected.map(position => [positionKey(position), position]));
  const correct = [...unique.values()].filter(position => expectedKeys.has(positionKey(position)));
  const extra = [...unique.values()].filter(position => !expectedKeys.has(positionKey(position)));
  const missed = expected.filter(position => !unique.has(positionKey(position)));
  return { correct, missed, extra, perfect: missed.length === 0 && extra.length === 0 };
}

export const QUIZ_SCALES: readonly ScaleId[] = ['major', 'naturalMinor', 'majorPentatonic', 'minorPentatonic', 'blues'];
const QUIZ_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'Bb'] as const;

export interface ScaleQuiz {
  root: string;
  scaleId: ScaleId;
  shape: CagedShape;
  window: { start: number; end: number };
  expected: Position[];
}

function pick<T>(items: readonly T[], random: () => number): T {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random value must be in [0, 1)');
  const item = items[Math.floor(value * items.length)];
  if (item === undefined) throw new RangeError('Cannot pick from an empty list');
  return item;
}

export function createScaleQuiz(random: () => number): ScaleQuiz {
  const root = pick(QUIZ_ROOTS, random);
  const scaleId = pick(QUIZ_SCALES, random);
  const shape = pick(CAGED_SHAPES, random);
  const scale = getScale(root, scaleId);
  return {
    root, scaleId, shape,
    window: cagedWindow(root, shape),
    expected: cagedShape(scale, shape).map(({ string, fret }) => ({ string, fret }))
  };
}
