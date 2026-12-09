import { describePitch, type Frame } from './pitch';
import type { NoteName } from '../theory/fretboard';

export interface TrackerOptions {
  /** RMS below this is treated as silence (noise gate). */
  gate: number;
  /** Minimum pitchy clarity (0–1) to trust a frame. */
  minClarity: number;
  /** A note must hold the same semitone this long before it is judged. */
  stableMs: number;
  /** Frames further than this from the nearest semitone are treated as unclear. */
  maxCents: number;
  /** Silence this long re-arms the tracker for the next note. */
  quietMs: number;
  /** A level jump of this ratio counts as a new pluck and re-arms the tracker. */
  onsetRatio: number;
}

export const DEFAULT_TRACKER: TrackerOptions = { gate: 0.005, minClarity: 0.9, stableMs: 150, maxCents: 40, quietMs: 60, onsetRatio: 1.8 };

export type Signal = 'silent' | 'unclear' | 'waiting' | 'detecting' | 'stable';

export interface Detection { midi: number; note: NoteName; octave: number; cents: number; frequency: number; clarity: number; durationMs: number; time: number }

interface Candidate { midi: number; start: number; frequencies: number[]; cents: number[]; clarities: number[] }

export interface TrackerState { armed: boolean; quietSince: number | null; prevRms: number; candidate: Candidate | null; signal: Signal }

export function createTracker(): TrackerState {
  return { armed: false, quietSince: null, prevRms: 0, candidate: null, signal: 'silent' };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * Feeds one analysis frame. A detection is emitted once per plucked note: after emitting,
 * the tracker needs silence or a fresh onset before it will judge again, so a ringing
 * previous note never answers the next question.
 */
export function trackFrame(state: TrackerState, frame: Frame, options: TrackerOptions = DEFAULT_TRACKER): { state: TrackerState; detection: Detection | null } {
  const base = { ...state, prevRms: frame.rms };
  if (frame.rms < options.gate) {
    const quietSince = state.quietSince ?? frame.time;
    return { state: { ...base, quietSince, armed: state.armed || frame.time - quietSince >= options.quietMs, candidate: null, signal: 'silent' }, detection: null };
  }
  const onset = state.prevRms > 0 && frame.rms >= state.prevRms * options.onsetRatio;
  const armed = state.armed || onset;
  const loud = { ...base, quietSince: null, armed };
  if (frame.frequency === null || frame.clarity < options.minClarity) return { state: { ...loud, candidate: null, signal: 'unclear' }, detection: null };
  const pitch = describePitch(frame.frequency);
  if (Math.abs(pitch.cents) > options.maxCents) return { state: { ...loud, candidate: null, signal: 'unclear' }, detection: null };
  if (!armed) return { state: { ...loud, candidate: null, signal: 'waiting' }, detection: null };

  const previous = onset ? null : state.candidate;
  const candidate: Candidate = previous && previous.midi === pitch.midi
    ? { ...previous, frequencies: [...previous.frequencies, frame.frequency], cents: [...previous.cents, pitch.cents], clarities: [...previous.clarities, frame.clarity] }
    : { midi: pitch.midi, start: frame.time, frequencies: [frame.frequency], cents: [pitch.cents], clarities: [frame.clarity] };
  const durationMs = frame.time - candidate.start;
  if (durationMs < options.stableMs || candidate.frequencies.length < 3) return { state: { ...loud, candidate, signal: 'detecting' }, detection: null };

  const heard = describePitch(median(candidate.frequencies));
  const detection: Detection = {
    midi: candidate.midi,
    note: heard.note,
    octave: heard.octave,
    cents: Math.round(median(candidate.cents)),
    frequency: Math.round(median(candidate.frequencies) * 10) / 10,
    clarity: Math.round(Math.min(...candidate.clarities) * 100) / 100,
    durationMs: Math.round(durationMs),
    time: frame.time
  };
  return { state: { ...loud, armed: false, candidate: null, signal: 'stable' }, detection };
}

/** Clears any partial note and requires silence or a new pluck before the next judgment. */
export function rearmTracker(state: TrackerState): TrackerState {
  return { ...state, armed: false, candidate: null };
}
