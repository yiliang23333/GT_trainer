import { Chord, Interval, Key, Progression } from 'tonal';
import { chroma } from './neck';
import { scaleIdFromTonalName, type ScaleId } from './scales';

export type KeyMode = 'major' | 'minor';

export interface DiatonicChord {
  /** Roman numeral with quality, e.g. `ii`, `vii°`, `bVII`. */
  roman: string;
  romanSeventh: string;
  triad: string;
  seventh: string;
  scaleId: ScaleId;
  scaleTonic: string;
}

const UPPER_NUMERAL = /^(b|#)?(VII|VI|V|IV|III|II|I)$/;
const ROMAN = /^(b|#)?(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(.*)$/;

/** Writes a scale degree (`bIII`) with the case/symbol conventions for the chord's quality. */
export function romanFor(grade: string, suffix: string): string {
  const match = UPPER_NUMERAL.exec(grade);
  if (!match) throw new RangeError(`Unsupported grade: ${grade}`);
  const [, accidental = '', numeral = ''] = match;
  const lower = `${accidental}${numeral.toLowerCase()}`;
  const upper = `${accidental}${numeral}`;
  switch (suffix) {
    case '': return upper;
    case 'm': return lower;
    case 'dim': return `${lower}°`;
    case 'aug': return `${upper}+`;
    case 'maj7': return `${upper}maj7`;
    case '7': return `${upper}7`;
    case 'm7': return `${lower}7`;
    case 'm7b5': return `${lower}ø7`;
    case 'dim7': return `${lower}°7`;
    default: return `${upper}${suffix}`;
  }
}

function suffixOf(symbol: string): string {
  const [, suffix = ''] = Chord.tokenize(symbol);
  return suffix;
}

export function diatonicChords(tonic: string, mode: KeyMode): DiatonicChord[] {
  const key = mode === 'major' ? Key.majorKey(tonic) : Key.minorKey(tonic).natural;
  if (!key.triads.length) throw new RangeError(`Unsupported key: ${tonic} ${mode}`);
  return key.grades.map((grade, index) => {
    const triad = key.triads[index] ?? '';
    const seventh = key.chords[index] ?? '';
    const [scaleTonic = '', ...type] = (key.chordScales[index] ?? '').split(' ');
    return {
      roman: romanFor(grade, suffixOf(triad)),
      romanSeventh: romanFor(grade, suffixOf(seventh)),
      triad, seventh, scaleTonic,
      scaleId: scaleIdFromTonalName(type.join(' '))
    };
  });
}

/** Resolves tonal-style numerals (`I`, `vi`, `ii7`, `V7`, `bVII`, `viidim`) in a key to chord symbols. */
export function resolveProgression(tonic: string, numerals: readonly string[]): string[] {
  const symbols = Progression.fromRomanNumerals(tonic, [...numerals]);
  symbols.forEach((symbol, index) => {
    if (!symbol || Chord.get(symbol).empty) throw new RangeError(`Cannot resolve ${numerals[index]} in ${tonic}`);
  });
  return symbols;
}

/** Display form of a tonal numeral, e.g. `ii7` → `ii7`, `viidim` → `vii°`, `Imaj7` → `Imaj7`. */
export function displayNumeral(numeral: string): string {
  const match = ROMAN.exec(numeral);
  if (!match) throw new RangeError(`Unsupported numeral: ${numeral}`);
  const [, accidental = '', base = '', rest = ''] = match;
  const isLower = base === base.toLowerCase();
  const lowerSuffix: Record<string, string> = { '': 'm', '7': 'm7' };
  const suffix = isLower ? lowerSuffix[rest] ?? rest : rest;
  return romanFor(`${accidental}${base.toUpperCase()}`, suffix);
}

/** Close voicing for playback: root in octave 2 (bass) and chord tones from octave 3, as MIDI numbers. */
export function chordToMidis(symbol: string): number[] {
  const chord = Chord.get(symbol);
  if (chord.empty || !chord.tonic) throw new RangeError(`Unsupported chord: ${symbol}`);
  const bass = 36 + chroma(chord.tonic);
  return [bass, ...chord.intervals.map(interval => bass + 12 + (Interval.semitones(interval) ?? 0))];
}