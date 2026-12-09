import { PitchDetector } from 'pitchy';
import { midiAt, NOTE_NAMES, STRINGS, type NoteName, type StringNumber } from '../theory/fretboard';

export const A4_HZ = 440;
/** Guitar range we try to hear: a little below low E2 up to fret 24 on string 1. */
export const MIN_HZ = 70;
export const MAX_HZ = 1400;

export interface PitchInfo { frequency: number; midi: number; note: NoteName; octave: number; cents: number }
export interface TunerReading extends PitchInfo { string: StringNumber; stringCents: number; inTune: boolean }

export function frequencyToMidi(frequency: number): number {
  if (!Number.isFinite(frequency) || frequency <= 0) throw new RangeError('Frequency must be positive');
  return 69 + 12 * Math.log2(frequency / A4_HZ);
}

export function midiToFrequency(midi: number): number {
  return A4_HZ * 2 ** ((midi - 69) / 12);
}

export function noteOfMidi(midi: number): NoteName {
  const note = NOTE_NAMES[((Math.round(midi) % 12) + 12) % 12];
  if (!note) throw new RangeError('Invalid MIDI note');
  return note;
}

export function describePitch(frequency: number): PitchInfo {
  const exact = frequencyToMidi(frequency);
  const midi = Math.round(exact);
  return { frequency, midi, note: noteOfMidi(midi), octave: Math.floor(midi / 12) - 1, cents: Math.round((exact - midi) * 100) };
}

export const IN_TUNE_CENTS = 5;

export function tunerReading(frequency: number): TunerReading {
  const exact = frequencyToMidi(frequency);
  let best: { string: StringNumber; cents: number } | null = null;
  for (const string of STRINGS) {
    const cents = (exact - midiAt({ string, fret: 0 })) * 100;
    if (!best || Math.abs(cents) < Math.abs(best.cents)) best = { string, cents };
  }
  if (!best) throw new RangeError('No strings');
  const stringCents = Math.round(best.cents);
  return { ...describePitch(frequency), string: best.string, stringCents, inTune: Math.abs(stringCents) <= IN_TUNE_CENTS };
}

export function rms(buffer: ArrayLike<number>): number {
  if (buffer.length === 0) return 0;
  let sum = 0;
  for (let index = 0; index < buffer.length; index++) {
    const value = buffer[index] ?? 0;
    sum += value * value;
  }
  return Math.sqrt(sum / buffer.length);
}

/** Maps RMS to 0–1 over a −60…0 dBFS range for a level meter. */
export function levelFromRms(value: number): number {
  if (value <= 0) return 0;
  return Math.min(1, Math.max(0, (20 * Math.log10(value) + 60) / 60));
}

export interface Frame { time: number; rms: number; frequency: number | null; clarity: number }

export function createPitchAnalyzer(inputLength: number) {
  const detector = PitchDetector.forFloat32Array(inputLength);
  detector.minVolumeDecibels = -60;
  return (buffer: Float32Array, sampleRate: number, time: number): Frame => {
    const level = rms(buffer);
    const [frequency, clarity] = detector.findPitch(buffer, sampleRate);
    const valid = Number.isFinite(frequency) && frequency >= MIN_HZ && frequency <= MAX_HZ;
    return { time, rms: level, frequency: valid ? frequency : null, clarity: valid ? clarity : 0 };
  };
}
