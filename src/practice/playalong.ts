import { averageChroma, chordTemplate, cosine } from '../audio/chroma';
import { buildChord, type ChordType } from '../theory/chords';
import { chroma } from '../theory/neck';
import { getScale, type ScaleId } from '../theory/scales';
import { STRINGS, midiAt, type Position } from '../theory/fretboard';

/* ───────────── Scales: play the notes in order, one at a time ───────────── */

export const PLAY_SCALES = ['major', 'naturalMinor', 'majorPentatonic', 'minorPentatonic', 'blues'] as const satisfies readonly ScaleId[];
export type PlayScale = typeof PLAY_SCALES[number];
export const PLAY_ROOTS = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb'] as const;
export type PlayRoot = typeof PLAY_ROOTS[number];
/** Low E2: the scale starts on the lowest root at or above the open sixth string. */
export const LOWEST_MIDI = 40;

export interface ScaleStep { midi: number; note: string; position: Position }
export interface ScaleRun { root: PlayRoot; scale: PlayScale; steps: ScaleStep[] }

/** Lowest-fret position for a pitch in frets 0–12, preferring lower strings at equal fret. */
export function playablePosition(midi: number): Position {
  let best: Position | null = null;
  for (const string of [...STRINGS].sort((a, b) => b - a)) {
    const fret = midi - midiAt({ string, fret: 0 });
    if (fret < 0 || fret > 12) continue;
    if (!best || fret < best.fret - 1) best = { string, fret };
  }
  if (!best) throw new RangeError(`MIDI ${midi} is outside frets 0–12`);
  return best;
}

/** One octave up and back down, spelled as the scale spells it (e.g. Bb, not A#). */
export function scaleRun(root: PlayRoot, scale: PlayScale): ScaleRun {
  const info = getScale(root, scale);
  const start = LOWEST_MIDI + ((chroma(root) - LOWEST_MIDI) % 12 + 12) % 12;
  const up = info.notes.map(note => ({ note, midi: start + ((chroma(note) - chroma(root)) % 12 + 12) % 12 }));
  const top = { note: info.notes[0] ?? root, midi: start + 12 };
  const ascending = [...up, top];
  const notes = [...ascending, ...up.slice().reverse()];
  return { root, scale, steps: notes.map(item => ({ ...item, position: playablePosition(item.midi) })) };
}

export type NoteVerdict = 'correct' | 'wrong-octave' | 'wrong';

/** Pitch class by default; strict mode also needs the written octave. */
export function judgeNote(expectedMidi: number, heardMidi: number, strictOctave: boolean): NoteVerdict {
  if (expectedMidi === heardMidi) return 'correct';
  if ((expectedMidi - heardMidi) % 12 !== 0) return 'wrong';
  return strictOctave ? 'wrong-octave' : 'correct';
}

/* ───────────── Timing against the metronome ───────────── */

export type Timing = 'early' | 'on' | 'late';

/** Signed distance (ms) from an attack to the nearest beat of a steady grid; negative = early. */
export function beatOffset(attack: number, anyBeat: number, beatMs: number): number {
  if (!(beatMs > 0)) throw new RangeError('beatMs must be positive');
  const phase = ((attack - anyBeat) % beatMs + beatMs) % beatMs;
  return phase > beatMs / 2 ? phase - beatMs : phase;
}

/** ±12 % of a beat, kept within 40–80 ms. */
export function timingTolerance(beatMs: number): number {
  return Math.round(Math.min(80, Math.max(40, beatMs * 0.12)));
}

export function classifyTiming(offsetMs: number, toleranceMs: number): Timing {
  if (Math.abs(offsetMs) <= toleranceMs) return 'on';
  return offsetMs < 0 ? 'early' : 'late';
}

export interface StepResult { misses: number; timing: Timing | null; offsetMs: number | null }

export interface ScaleProgress { run: ScaleRun; index: number; results: StepResult[]; strictOctave: boolean }

export type ScaleEvent =
  | { kind: 'correct'; step: number; timing: Timing | null; offsetMs: number | null; firstTry: boolean }
  | { kind: 'wrong' | 'wrong-octave'; step: number; heardMidi: number };

export function startScale(run: ScaleRun, strictOctave: boolean): ScaleProgress {
  return { run, index: 0, results: [], strictOctave };
}

export function scaleDone(progress: ScaleProgress): boolean {
  return progress.index >= progress.run.steps.length;
}

/**
 * Applies one confidently heard note. A wrong note is counted and the same step stays
 * current; the right note records its timing (when known) and moves on.
 */
export function playScaleNote(progress: ScaleProgress, heardMidi: number, timing: { timing: Timing; offsetMs: number } | null): { progress: ScaleProgress; event: ScaleEvent } {
  const step = progress.run.steps[progress.index];
  if (!step) throw new RangeError('Scale already finished');
  const current = progress.results[progress.index] ?? { misses: 0, timing: null, offsetMs: null };
  const verdict = judgeNote(step.midi, heardMidi, progress.strictOctave);
  const results = [...progress.results];
  if (verdict !== 'correct') {
    results[progress.index] = { ...current, misses: current.misses + 1 };
    return { progress: { ...progress, results }, event: { kind: verdict, step: progress.index, heardMidi } };
  }
  results[progress.index] = { misses: current.misses, timing: timing?.timing ?? null, offsetMs: timing ? Math.round(timing.offsetMs) : null };
  return {
    progress: { ...progress, results, index: progress.index + 1 },
    event: { kind: 'correct', step: progress.index, timing: timing?.timing ?? null, offsetMs: timing ? Math.round(timing.offsetMs) : null, firstTry: current.misses === 0 }
  };
}

export interface ScaleSummary { steps: number; firstTry: number; misses: number; early: number; on: number; late: number; unknown: number }

export function summarizeScale(progress: ScaleProgress): ScaleSummary {
  const done = progress.results.slice(0, progress.index);
  return {
    steps: done.length,
    firstTry: done.filter(item => item.misses === 0).length,
    misses: done.reduce((sum, item) => sum + item.misses, 0),
    early: done.filter(item => item.timing === 'early').length,
    on: done.filter(item => item.timing === 'on').length,
    late: done.filter(item => item.timing === 'late').length,
    unknown: done.filter(item => item.timing === null).length
  };
}

/* ───────────── Strummed chords ───────────── */

/**
 * The supported set, all in open position. Triads first; the only sevenths are the open
 * dominant-seventh shapes whose extra tone the matcher separated from the plain triad in
 * the synthetic tests (see playalong.test.ts). Shapes are written string 6 → 1.
 */
export const STRUM_CHORDS = [
  { id: 'C', root: 'C', type: 'major', shape: 'x32010' },
  { id: 'D', root: 'D', type: 'major', shape: 'xx0232' },
  { id: 'E', root: 'E', type: 'major', shape: '022100' },
  { id: 'G', root: 'G', type: 'major', shape: '320003' },
  { id: 'A', root: 'A', type: 'major', shape: 'x02220' },
  { id: 'Am', root: 'A', type: 'minor', shape: 'x02210' },
  { id: 'Dm', root: 'D', type: 'minor', shape: 'xx0231' },
  { id: 'Em', root: 'E', type: 'minor', shape: '022000' },
  { id: 'A7', root: 'A', type: 'dom7', shape: 'x02020' },
  { id: 'D7', root: 'D', type: 'dom7', shape: 'xx0212' },
  { id: 'E7', root: 'E', type: 'dom7', shape: '020100' }
] as const satisfies readonly { id: string; root: string; type: ChordType; shape: string }[];
export type StrumChordId = typeof STRUM_CHORDS[number]['id'];

export function strumChord(id: StrumChordId) {
  const chord = STRUM_CHORDS.find(item => item.id === id);
  if (!chord) throw new RangeError(`Unsupported chord ${id}`);
  return chord;
}

/** MIDI notes of a shape such as `x32010`, string 6 → 1. */
export function shapeMidis(shape: string): number[] {
  if (shape.length !== 6) throw new RangeError('Shape needs six strings');
  return [...shape].flatMap((char, index) => {
    if (char === 'x') return [];
    const fret = Number(char);
    if (!Number.isInteger(fret)) throw new RangeError(`Bad fret ${char}`);
    return [midiAt({ string: (6 - index) as Position['string'], fret })];
  });
}

interface Candidate { label: string; template: number[] }

/** Every major and minor triad (so a wrong chord can be named) plus the supported sevenths. */
const CANDIDATES: Candidate[] = (() => {
  const roots = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const triads = roots.flatMap(root => (['major', 'minor'] as const).map(type => {
    const built = buildChord(root, type);
    return { label: built.symbol, template: chordTemplate(built.notes.map(chroma)) };
  }));
  const sevenths = STRUM_CHORDS.filter(item => item.type === 'dom7').map(item => ({ label: item.id, template: chordTemplate(buildChord(item.root, item.type).notes.map(chroma)) }));
  return [...triads, ...sevenths];
})();

export const CHORD_MIN_SCORE = 0.82;
export const CHORD_MARGIN = 0.03;

export type ChordVerdict =
  | { kind: 'correct'; score: number }
  | { kind: 'wrong'; heard: string; score: number }
  | { kind: 'uncertain'; reason: 'unclear' | 'ambiguous'; best: string | null; score: number };

/**
 * A wrong answer is only given when another chord clearly wins; low-scoring or close calls
 * are "uncertain" and not scored.
 */
export function judgeChord(target: StrumChordId, chromaVector: readonly number[], strictTemplates = false): ChordVerdict {
  const ranked = CANDIDATES.map(item => ({ label: item.label, score: cosine(chromaVector, item.template) })).sort((a, b) => b.score - a.score);
  const best = ranked[0];
  const targetLabel = chordLabel(target);
  const targetScore = ranked.find(item => item.label === targetLabel)?.score ?? 0;
  const score = Math.round(targetScore * 100) / 100;
  if (!best || best.score < CHORD_MIN_SCORE) return { kind: 'uncertain', reason: 'unclear', best: best?.label ?? null, score };
  if (strictTemplates && (!STRUM_CHORDS.some(item => item.id === best.label) || best.score - ranked[1]!.score < CHORD_MARGIN)) {
    return { kind: 'uncertain', reason: 'ambiguous', best: best.label, score };
  }
  if (best.label === targetLabel || targetScore >= best.score - CHORD_MARGIN / 3) return { kind: 'correct', score };
  if (best.score - targetScore >= CHORD_MARGIN) return { kind: 'wrong', heard: best.label, score: Math.round(best.score * 100) / 100 };
  return { kind: 'uncertain', reason: 'ambiguous', best: best.label, score };
}

/** Candidate labels use tonal's symbols ("C", "Am", "A7"). */
function chordLabel(id: StrumChordId): string {
  const item = strumChord(id);
  return buildChord(item.root, item.type).symbol;
}

/* Collects chroma from the ringing part of one strum, then judges once. */

export const STRUM_SKIP_MS = 120;
export const STRUM_WINDOW_MS = 500;
export const STRUM_MIN_FRAMES = 3;

export interface StrumState { onset: number | null; frames: number[][]; loudFrames: number }

export function idleStrum(): StrumState {
  return { onset: null, frames: [], loudFrames: 0 };
}

export type StrumStep =
  | { kind: 'none'; state: StrumState }
  | { kind: 'judge'; state: StrumState; chroma: number[] }
  | { kind: 'short'; state: StrumState };

/**
 * `attack` is a new attack time from the onset log (or null). Frames after the attack
 * transient are collected until the window ends; a click or tap with no ringing sound
 * just resets silently, a too-short sound reports "short" instead of a wrong chord.
 */
export function strumFrame(state: StrumState, frame: { time: number; loud: boolean; chroma: () => number[] }, attack: number | null): StrumStep {
  let current = state;
  if (attack !== null && (current.onset === null || attack > current.onset + 60)) current = { onset: attack, frames: [], loudFrames: 0 };
  if (current.onset === null) return { kind: 'none', state: current };
  const age = frame.time - current.onset;
  if (age < STRUM_SKIP_MS) return { kind: 'none', state: current };
  if (age <= STRUM_WINDOW_MS && frame.loud) {
    const frames = [...current.frames, frame.chroma()];
    current = { ...current, frames, loudFrames: current.loudFrames + 1 };
    if (frames.length >= 8) return { kind: 'judge', state: idleStrum(), chroma: averageChroma(frames) };
    return { kind: 'none', state: current };
  }
  if (age <= STRUM_WINDOW_MS) {
    // Sound stopped early.
    if (current.loudFrames === 0) return { kind: 'none', state: current };
    if (current.frames.length >= STRUM_MIN_FRAMES) return { kind: 'judge', state: idleStrum(), chroma: averageChroma(current.frames) };
    return { kind: 'short', state: idleStrum() };
  }
  if (current.frames.length >= STRUM_MIN_FRAMES) return { kind: 'judge', state: idleStrum(), chroma: averageChroma(current.frames) };
  return current.loudFrames === 0 ? { kind: 'none', state: idleStrum() } : { kind: 'short', state: idleStrum() };
}
