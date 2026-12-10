import { Chord, Interval, Progression } from 'tonal';
import { resolveProgression, type KeyMode } from './keys';
import { chroma, degreeLabel } from './neck';

export type ChordVoicing = 'triad' | 'seventh';

/** Tonal-format numerals of the seven diatonic chords, in scale-degree order. */
const DIATONIC: Record<KeyMode, Record<ChordVoicing, readonly string[]>> = {
  major: {
    triad: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'viidim'],
    seventh: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'viim7b5']
  },
  minor: {
    triad: ['i', 'iidim', 'bIII', 'iv', 'v', 'bVI', 'bVII'],
    seventh: ['i7', 'iim7b5', 'bIIImaj7', 'iv7', 'v7', 'bVImaj7', 'bVII7']
  }
};

export function diatonicNumerals(mode: KeyMode, voicing: ChordVoicing): readonly string[] {
  return DIATONIC[mode][voicing];
}

/** Scale degree (0–6) of a diatonic numeral in either voicing, or -1 for chords from outside the key. */
export function diatonicDegree(mode: KeyMode, numeral: string): number {
  const triad = DIATONIC[mode].triad.indexOf(numeral);
  return triad >= 0 ? triad : DIATONIC[mode].seventh.indexOf(numeral);
}

/** Swaps a diatonic chord between its triad and seventh form; borrowed/blues chords stay as written. */
export function applyVoicing(mode: KeyMode, numeral: string, voicing: ChordVoicing): string {
  const degree = diatonicDegree(mode, numeral);
  return degree < 0 ? numeral : DIATONIC[mode][voicing][degree] ?? numeral;
}

export interface ChordTone { note: string; label: string; chroma: number }

export interface JamChord {
  numeral: string;
  symbol: string;
  root: string;
  tones: ChordTone[];
  /** Intervals in semitones above the root, low to high (used for voicing the backing). */
  semitones: number[];
}

export function chordTones(symbol: string): { root: string; tones: ChordTone[]; semitones: number[] } {
  const chord = Chord.get(symbol);
  if (chord.empty || !chord.tonic) throw new RangeError(`Unsupported chord: ${symbol}`);
  const tones = chord.notes.map((note, index) => ({ note, label: degreeLabel(chord.intervals[index] ?? '1P'), chroma: chroma(note) }));
  return { root: chord.tonic, tones, semitones: chord.intervals.map(interval => Interval.semitones(interval) ?? 0) };
}

/** Resolves bars (tonal numerals) in a key, applying the voicing to diatonic chords. */
export function jamChords(tonic: string, mode: KeyMode, bars: readonly string[], voicing: ChordVoicing | 'asWritten'): JamChord[] {
  const numerals = voicing === 'asWritten' ? [...bars] : bars.map(bar => applyVoicing(mode, bar, voicing));
  const symbols = resolveProgression(tonic, numerals);
  return symbols.map((symbol, index) => ({ numeral: numerals[index] ?? '', symbol, ...chordTones(symbol) }));
}

/** Expresses chord symbols as numerals relative to a tonic, checking that they resolve back to the same chords. */
export function symbolsToNumerals(tonic: string, symbols: readonly string[]): string[] {
  const numerals = Progression.toRomanNumerals(tonic, [...symbols]);
  const back = resolveProgression(tonic, numerals);
  symbols.forEach((symbol, index) => {
    const expected = Chord.get(symbol);
    const actual = Chord.get(back[index] ?? '');
    if (expected.empty || actual.empty || expected.notes.map(chroma).join() !== actual.notes.map(chroma).join()) {
      throw new RangeError(`Cannot express ${symbol} relative to ${tonic}`);
    }
  });
  return numerals;
}

/** Repeats a short chord list so it fills `bars` evenly (one phrase of two bars over one chord → two bars of it). */
export function fillBars<T>(items: readonly T[], bars: number): T[] {
  if (items.length === 0 || !Number.isInteger(bars) || bars < 1) throw new RangeError('Need at least one chord and bar');
  if (bars % items.length !== 0) return [...items];
  const each = bars / items.length;
  return items.flatMap(item => Array.from({ length: each }, () => item));
}

/** Labels scale notes that are also tones of the current chord, e.g. `A minor pentatonic` over `F`: A→3, C→5. */
export function targetLabels(scaleNotes: readonly string[], chord: JamChord): Map<number, string> {
  const result = new Map<number, string>();
  for (const tone of chord.tones) {
    if (scaleNotes.some(note => chroma(note) === tone.chroma)) result.set(tone.chroma, tone.label);
  }
  return result;
}

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

/** Moves `note` by the distance from `from` to `to` (used to keep a jam's scale when its key changes). */
export function transposeRoot(note: string, from: string, to: string): (typeof NAMES)[number] {
  return NAMES[(((chroma(note) + chroma(to) - chroma(from)) % 12) + 12) % 12] ?? 'C';
}

/** Re-maps diatonic bars to the same scale degrees of the other mode; chords from outside the key stay. */
export function switchMode(bars: readonly string[], from: KeyMode, to: KeyMode): string[] {
  return bars.map(bar => {
    const triad = DIATONIC[from].triad.indexOf(bar);
    if (triad >= 0) return DIATONIC[to].triad[triad] ?? bar;
    const seventh = DIATONIC[from].seventh.indexOf(bar);
    return seventh >= 0 ? DIATONIC[to].seventh[seventh] ?? bar : bar;
  });
}