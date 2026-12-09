import { Interval, Note } from 'tonal';
import { midiAt, STRINGS, type Position, type StringNumber } from './fretboard';

/** Highest fret used by scale/chord diagrams; the note-finding quiz stays at 0–12. */
export const DIAGRAM_MAX_FRET = 24;

export const ROOTS = ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export type Root = typeof ROOTS[number];

export function isRoot(value: string): value is Root {
  return (ROOTS as readonly string[]).includes(value);
}

export function openMidi(string: StringNumber): number {
  return midiAt({ string, fret: 0 });
}

export function midiOn(position: Position): number {
  const { string, fret } = position;
  if (!STRINGS.includes(string) || !Number.isInteger(fret) || fret < 0 || fret > DIAGRAM_MAX_FRET) {
    throw new RangeError(`Position must be on strings 1–6, frets 0–${DIAGRAM_MAX_FRET}`);
  }
  return openMidi(string) + fret;
}

export function chroma(note: string): number {
  const value = Note.chroma(note);
  if (value === undefined || Number.isNaN(value)) throw new RangeError(`Unsupported note: ${note}`);
  return value;
}

export const mod12 = (value: number): number => ((value % 12) + 12) % 12;

export const positionKey = (position: Position): string => `${position.string}-${position.fret}`;

/** Maps a tonal interval (e.g. `3m`, `7M`, `9M`) to a guitarist-friendly degree label (b3, 7, 9). */
export function degreeLabel(interval: string): string {
  const parsed = Interval.get(interval);
  if (parsed.empty) throw new RangeError(`Unsupported interval: ${interval}`);
  if (parsed.num === 1 && parsed.alt === 0) return 'R';
  // tonal's `alt` is relative to the major/perfect interval: 3m → -1, 5d → -1, 7d → -2, 5A → +1.
  const accidental = parsed.alt > 0 ? '#'.repeat(parsed.alt) : 'b'.repeat(-parsed.alt);
  return `${accidental}${parsed.num}`;
}

export function midiToFrequency(midi: number): number {
  if (!Number.isFinite(midi)) throw new RangeError('MIDI must be finite');
  return 440 * 2 ** ((midi - 69) / 12);
}
