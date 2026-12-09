import { chordToMidis } from '../theory/keys';

export interface NoteEvent {
  midi: number;
  /** Seconds from the start of the plan. */
  start: number;
  duration: number;
  gain: number;
}

export interface PlanSlot {
  label: string;
  start: number;
  duration: number;
}

export interface PlaybackPlan {
  events: NoteEvent[];
  slots: PlanSlot[];
  total: number;
}

const STRUM_GAP = 0.025;

function validateBpm(bpm: number): number {
  if (!Number.isFinite(bpm) || bpm < 30 || bpm > 240) throw new RangeError('BPM must be 30–240');
  return 60 / bpm;
}

/** Downward strum: each chord tone starts slightly after the previous, like a pick across the strings. */
export function strum(midis: readonly number[], start: number, duration: number, gain: number): NoteEvent[] {
  return midis.map((midi, index) => ({ midi, start: start + index * STRUM_GAP, duration, gain }));
}

/** One bar per chord symbol, strummed on every beat with an accent on beat one. */
export function progressionPlan(symbols: readonly string[], bpm: number, beatsPerBar: number): PlaybackPlan {
  const beat = validateBpm(bpm);
  if (!Number.isInteger(beatsPerBar) || beatsPerBar < 1) throw new RangeError('beatsPerBar must be a positive integer');
  const bar = beat * beatsPerBar;
  const events: NoteEvent[] = [];
  const slots = symbols.map((symbol, index) => {
    const midis = chordToMidis(symbol);
    for (let b = 0; b < beatsPerBar; b += 1) {
      events.push(...strum(midis, index * bar + b * beat, beat * 0.95, b === 0 ? 0.9 : 0.55));
    }
    return { label: symbol, start: index * bar, duration: bar };
  });
  return { events, slots, total: symbols.length * bar };
}

/** One sustained strum per chord (ear training / chord preview). */
export function chordsPlan(chords: readonly { label: string; midis: readonly number[] }[], seconds = 1.4): PlaybackPlan {
  const slots = chords.map((chord, index) => ({ label: chord.label, start: index * seconds, duration: seconds }));
  const events = chords.flatMap((chord, index) => strum(chord.midis, index * seconds, seconds * 0.95, 0.8));
  return { events, slots, total: chords.length * seconds };
}

/** Melodic notes one after another; `harmonic` plays them together instead. */
export function notesPlan(midis: readonly number[], harmonic: boolean, seconds = 0.8): PlaybackPlan {
  if (harmonic) return { events: midis.map(midi => ({ midi, start: 0, duration: seconds * 2, gain: 0.8 })), slots: [], total: seconds * 2 };
  return {
    events: midis.map((midi, index) => ({ midi, start: index * seconds, duration: seconds * 0.95, gain: 0.85 })),
    slots: [],
    total: midis.length * seconds
  };
}

/** Single-note phrase at a tempo; one highlight slot per note so the UI can follow along. */
export function phrasePlan(notes: readonly { midi: number; start: number; duration: number }[], bpm: number): PlaybackPlan {
  const beat = validateBpm(bpm);
  const events = notes.map(note => ({ midi: note.midi, start: note.start * beat, duration: note.duration * beat * 0.95, gain: 0.85 }));
  const slots = notes.map((note, index) => ({ label: String(index), start: note.start * beat, duration: note.duration * beat }));
  const end = notes.reduce((max, note) => Math.max(max, note.start + note.duration), 0);
  return { events, slots, total: end * beat };
}