import { CHORD_SUFFIX, findVoicings, isChordType, type ChordType, type Voicing } from './chords';
import { STRINGS, type Position } from './fretboard';
import type { JamChord } from './jam';
import { midiOn } from './neck';

/** Which chord tones a harmony drill asks the player to aim for on each change. */
export const TONE_TARGETS = ['root', 'third', 'seventh', 'guide'] as const;
export type ToneTarget = typeof TONE_TARGETS[number];

export function isToneTarget(value: unknown): value is ToneTarget {
  return typeof value === 'string' && (TONE_TARGETS as readonly string[]).includes(value);
}

const TARGET_DEGREES: Record<ToneTarget, readonly string[]> = {
  root: ['R'],
  third: ['3', 'b3'],
  seventh: ['7', 'b7', 'bb7'],
  guide: ['3', 'b3', '7', 'b7', 'bb7']
};

/** Where a running count of beats is in a looped chord list, and whether the next change is on the next beat. */
export function chordAtBeat(beatIndex: number, beatsPerChord: number, chordCount: number): { index: number; next: number; beat: number; changeNext: boolean } {
  if (!Number.isInteger(beatIndex) || beatIndex < 0 || !Number.isInteger(beatsPerChord) || beatsPerChord < 1 || !Number.isInteger(chordCount) || chordCount < 1) {
    throw new RangeError('Beat, beats per chord and chord count must be positive integers');
  }
  const slot = Math.floor(beatIndex / beatsPerChord);
  const index = slot % chordCount;
  const beat = beatIndex % beatsPerChord;
  return { index, next: (index + 1) % chordCount, beat, changeNext: beat === beatsPerChord - 1 && chordCount > 1 };
}

/** Tones of the chord matching the target, e.g. the 3rd and ♭7 of A7 for `guide`. Empty when the chord lacks them (a triad has no 7th). */
export function targetTones(chord: JamChord, target: ToneTarget) {
  const wanted = TARGET_DEGREES[target];
  return chord.tones.filter(tone => wanted.includes(tone.label));
}

export interface ToneSpot extends Position { label: string; target: boolean }

/** Every root and target tone of the chord between two frets, so the player can find the nearest one. */
export function toneSpots(chord: JamChord, target: ToneTarget, from: number, to: number): ToneSpot[] {
  const targets = new Map(targetTones(chord, target).map(tone => [tone.chroma, tone.label]));
  const root = chord.tones.find(tone => tone.label === 'R');
  const spots: ToneSpot[] = [];
  for (const string of STRINGS) {
    for (let fret = from; fret <= to; fret++) {
      const pc = midiOn({ string, fret }) % 12;
      const label = targets.get(pc);
      if (label !== undefined) spots.push({ string, fret, label, target: true });
      else if (root && pc === root.chroma) spots.push({ string, fret, label: 'R', target: false });
    }
  }
  return spots;
}

/** The chord type behind a resolved symbol (`Bb7` → dom7), or null for chords the voicing finder does not cover. */
export function chordTypeOf(chord: JamChord): ChordType | null {
  const suffix = chord.symbol.slice(chord.root.length);
  const found = (Object.entries(CHORD_SUFFIX) as [ChordType, string][]).find(([, value]) => value === suffix);
  return found && isChordType(found[0]) ? found[0] : null;
}

/** The lowest-position playable shape for a chord (open shapes first), or null when none is found. */
export function easiestVoicing(chord: JamChord): Voicing | null {
  const type = chordTypeOf(chord);
  if (!type) return null;
  let voicings: Voicing[];
  try { voicings = findVoicings(chord.root, type); } catch { return null; }
  return [...voicings].sort((a, b) => a.baseFret - b.baseFret || b.rootString - a.rootString)[0] ?? null;
}

/** Notes two chords share, which can stay put (or nearly) during a change. */
export function commonTones(a: JamChord, b: JamChord): string[] {
  const other = new Set(b.tones.map(tone => tone.chroma));
  return a.tones.filter(tone => other.has(tone.chroma)).map(tone => tone.note);
}
