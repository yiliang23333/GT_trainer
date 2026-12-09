import { Chord, Interval, Note } from 'tonal';
import { STRINGS, type StringNumber } from './fretboard';
import { chroma, degreeLabel, mod12, openMidi } from './neck';

export const INTERVALS = [
  { id: 'P1', tonal: '1P' }, { id: 'm2', tonal: '2m' }, { id: 'M2', tonal: '2M' }, { id: 'm3', tonal: '3m' },
  { id: 'M3', tonal: '3M' }, { id: 'P4', tonal: '4P' }, { id: 'TT', tonal: '4A' }, { id: 'P5', tonal: '5P' },
  { id: 'm6', tonal: '6m' }, { id: 'M6', tonal: '6M' }, { id: 'm7', tonal: '7m' }, { id: 'M7', tonal: '7M' },
  { id: 'P8', tonal: '8P' }
] as const;
export type IntervalId = typeof INTERVALS[number]['id'];

export interface IntervalInfo {
  id: IntervalId;
  semitones: number;
  degree: string;
  note: string;
}

export function intervalFrom(root: string, id: IntervalId): IntervalInfo {
  const entry = INTERVALS.find(item => item.id === id);
  if (!entry) throw new RangeError(`Unsupported interval: ${id}`);
  const note = Note.transpose(root, entry.tonal);
  if (!note) throw new RangeError(`Unsupported root: ${root}`);
  return { id, semitones: Interval.semitones(entry.tonal) ?? 0, degree: entry.id === 'P8' ? '8' : degreeLabel(entry.tonal), note };
}

export const CHORD_GROUPS = {
  triad: ['major', 'minor', 'dim', 'aug', 'sus2', 'sus4'],
  seventh: ['maj7', 'dom7', 'm7', 'm7b5', 'dim7'],
  extended: ['dom9', 'maj9', 'm9', 'dom11', 'dom13']
} as const;
export type ChordGroup = keyof typeof CHORD_GROUPS;
export type ChordType = typeof CHORD_GROUPS[ChordGroup][number];
export const CHORD_TYPES: readonly ChordType[] = Object.values(CHORD_GROUPS).flat();

/** Symbol suffix as written on charts; tonal understands every one of these. */
export const CHORD_SUFFIX: Record<ChordType, string> = {
  major: '', minor: 'm', dim: 'dim', aug: 'aug', sus2: 'sus2', sus4: 'sus4',
  maj7: 'maj7', dom7: '7', m7: 'm7', m7b5: 'm7b5', dim7: 'dim7',
  dom9: '9', maj9: 'maj9', m9: 'm9', dom11: '11', dom13: '13'
};

export function isChordType(value: string): value is ChordType {
  return (CHORD_TYPES as readonly string[]).includes(value);
}

export interface BuiltChord {
  root: string;
  type: ChordType;
  symbol: string;
  notes: string[];
  intervals: string[];
  degrees: string[];
}

export function buildChord(root: string, type: ChordType): BuiltChord {
  const symbol = `${root}${CHORD_SUFFIX[type]}`;
  const chord = Chord.get(symbol);
  if (chord.empty || chord.notes.length === 0) throw new RangeError(`Unsupported chord: ${symbol}`);
  return {
    root, type, symbol,
    notes: chord.notes,
    intervals: chord.intervals,
    degrees: chord.intervals.map(degreeLabel)
  };
}

export interface VoicingNote {
  string: StringNumber;
  fret: number;
  note: string;
  degree: string;
}

export interface Voicing {
  rootString: StringNumber;
  /** Fret per string from string 6 down to string 1; null = muted. */
  frets: (number | null)[];
  notes: VoicingNote[];
  /** Compact tab-style shape such as `x32010` (string 6 → 1). */
  shape: string;
  baseFret: number;
}

const ROOT_STRINGS: readonly StringNumber[] = [6, 5, 4];
const MAX_SPAN = 3;
const OPEN_POSITION_MAX = 4;

/** Perfect 5th (and the 9th under 11/13 chords) may be omitted from ≥4-note chords, as players usually do. */
function optionalIntervals(chord: BuiltChord): Set<string> {
  if (chord.intervals.length < 4) return new Set();
  const optional = new Set(['5P']);
  if (chord.intervals.some(interval => interval.startsWith('11') || interval.startsWith('13'))) optional.add('9M');
  if (chord.intervals.some(interval => interval.startsWith('13'))) optional.add('11P');
  return optional;
}

function fingersNeeded(frets: number[]): number {
  const fretted = frets.filter(fret => fret > 0);
  if (fretted.length === 0) return 0;
  const lowest = Math.min(...fretted);
  const barre = fretted.filter(fret => fret === lowest).length > 1 ? 1 : 0;
  return barre + fretted.filter(fret => fret !== lowest).length + (barre ? 0 : fretted.includes(lowest) ? 1 : 0);
}

/**
 * Finds playable shapes with the root in the bass on strings 6, 5 and 4 (one per string, lowest frets first).
 * Constraints: fretted span ≤ 4 frets, ≤ 4 fingers (a same-fret barre counts once), at least 4 sounding strings,
 * every required chord tone present. Interior muted strings are allowed but penalised.
 */
export function findVoicings(root: string, type: ChordType): Voicing[] {
  const chord = buildChord(root, type);
  const toneByChroma = new Map(chord.notes.map((note, index) => [chroma(note), { note, interval: chord.intervals[index] ?? '' }]));
  const optional = optionalIntervals(chord);
  const required = chord.intervals.filter(interval => !optional.has(interval));
  const rootChroma = chroma(root);
  const results: Voicing[] = [];

  for (const rootString of ROOT_STRINGS) {
    const rootFret = mod12(rootChroma - openMidi(rootString));
    const upper = STRINGS.filter(string => string < rootString).sort((a, b) => b - a);
    const low = Math.max(1, rootFret - MAX_SPAN);
    const high = rootFret + MAX_SPAN;
    const candidates = upper.map(string => {
      const options: (number | null)[] = [null];
      for (const fret of [0, ...range(low, high)]) {
        if (toneByChroma.has(mod12(openMidi(string) + fret)) && !options.includes(fret)) options.push(fret);
      }
      return options;
    });
    const best: { frets: Map<StringNumber, number> | null; score: number } = { frets: null, score: Infinity };
    const choice: (number | null)[] = [];
    const visit = (index: number) => {
      if (index === upper.length) {
        const frets = new Map<StringNumber, number>([[rootString, rootFret]]);
        upper.forEach((string, i) => { const fret = choice[i]; if (fret !== null && fret !== undefined) frets.set(string, fret); });
        const score = scoreVoicing(frets, rootString, required, toneByChroma);
        if (score !== null && score < best.score) { best.frets = frets; best.score = score; }
        return;
      }
      for (const option of candidates[index] ?? []) { choice[index] = option; visit(index + 1); }
    };
    visit(0);
    if (best.frets) results.push(toVoicing(best.frets, rootString, toneByChroma));
  }
  return results;
}

function range(from: number, to: number): number[] {
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, index) => from + index);
}

function scoreVoicing(
  frets: Map<StringNumber, number>, rootString: StringNumber, required: string[],
  toneByChroma: Map<number, { note: string; interval: string }>
): number | null {
  if (frets.size < 4) return null;
  const values = [...frets.values()];
  const fretted = values.filter(fret => fret > 0);
  if (fretted.length && Math.max(...fretted) - Math.min(...fretted) > MAX_SPAN) return null;
  if (fingersNeeded(values) > 4) return null;
  // Open strings only belong to open-position shapes; mixing them with frets 5+ is rarely practical.
  if (values.includes(0) && fretted.some(fret => fret > OPEN_POSITION_MAX)) return null;
  const present = new Set([...frets].map(([string, fret]) => toneByChroma.get(mod12(openMidi(string) + fret))?.interval));
  if (!required.every(interval => present.has(interval))) return null;
  let interiorMutes = 0;
  let seenTop = false;
  for (let string = 1; string < rootString; string += 1) {
    if (frets.has(string as StringNumber)) seenTop = true;
    else if (seenTop) interiorMutes += 1;
  }
  const topMuted = frets.has(1) ? 0 : 1;
  return interiorMutes * 6 + topMuted * 2 - frets.size * 3 + fingersNeeded(values) + (fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0);
}

function toVoicing(frets: Map<StringNumber, number>, rootString: StringNumber, toneByChroma: Map<number, { note: string; interval: string }>): Voicing {
  const ordered = ([6, 5, 4, 3, 2, 1] as const).map(string => frets.get(string) ?? null);
  const notes = [...frets].map(([string, fret]) => {
    const tone = toneByChroma.get(mod12(openMidi(string) + fret));
    if (!tone) throw new RangeError('Voicing contains a non-chord tone');
    return { string, fret, note: tone.note, degree: degreeLabel(tone.interval) };
  }).sort((a, b) => b.string - a.string);
  const fretted = ordered.filter((fret): fret is number => fret !== null && fret > 0);
  return {
    rootString, frets: ordered, notes,
    shape: ordered.map(fret => fret === null ? 'x' : fret > 9 ? `(${fret})` : String(fret)).join(''),
    baseFret: fretted.length ? Math.min(...fretted) : 0
  };
}

/** Pitch classes (0–11) of a chord, used to grade answers regardless of enharmonic spelling. */
export function chordChromas(chord: BuiltChord): number[] {
  return chord.notes.map(chroma);
}
