import { Scale } from 'tonal';
import { STRINGS, type Position, type StringNumber } from './fretboard';
import { chroma, degreeLabel, DIAGRAM_MAX_FRET, midiOn, mod12, openMidi } from './neck';

export const SCALE_IDS = [
  'major', 'naturalMinor', 'majorPentatonic', 'minorPentatonic', 'blues',
  'ionian', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'aeolian', 'locrian',
  'harmonicMinor', 'melodicMinor'
] as const;
export type ScaleId = typeof SCALE_IDS[number];

const TONAL_SCALE: Record<ScaleId, string> = {
  major: 'major', naturalMinor: 'minor', majorPentatonic: 'major pentatonic', minorPentatonic: 'minor pentatonic',
  blues: 'minor blues', ionian: 'ionian', dorian: 'dorian', phrygian: 'phrygian', lydian: 'lydian',
  mixolydian: 'mixolydian', aeolian: 'aeolian', locrian: 'locrian', harmonicMinor: 'harmonic minor',
  melodicMinor: 'melodic minor'
};

export function isScaleId(value: string): value is ScaleId {
  return (SCALE_IDS as readonly string[]).includes(value);
}

/** Maps tonal chord-scale names such as `A dorian` to our scale ids (used by diatonic chord tables). */
export function scaleIdFromTonalName(type: string): ScaleId {
  const lookup: Record<string, ScaleId> = { major: 'ionian', minor: 'aeolian', ionian: 'ionian', aeolian: 'aeolian' };
  const found = lookup[type] ?? SCALE_IDS.find(id => TONAL_SCALE[id] === type);
  if (!found) throw new RangeError(`Unsupported scale type: ${type}`);
  return found;
}

export interface ScaleInfo {
  id: ScaleId;
  root: string;
  notes: string[];
  intervals: string[];
  degrees: string[];
}

export function getScale(root: string, id: ScaleId): ScaleInfo {
  const scale = Scale.get(`${root} ${TONAL_SCALE[id]}`);
  if (scale.empty || scale.notes.length === 0) throw new RangeError(`Unsupported scale: ${root} ${id}`);
  return { id, root, notes: scale.notes, intervals: scale.intervals, degrees: scale.intervals.map(degreeLabel) };
}

export interface FretNote extends Position {
  note: string;
  degree: string;
  isRoot: boolean;
}

function noteInfo(scale: ScaleInfo, position: Position): FretNote | null {
  const pc = mod12(midiOn(position));
  const index = scale.notes.findIndex(note => chroma(note) === pc);
  if (index < 0) return null;
  const degree = scale.degrees[index];
  const note = scale.notes[index];
  if (degree === undefined || note === undefined) return null;
  return { ...position, note, degree, isRoot: index === 0 };
}

/** Every scale tone in the fret range, strings 1→6. */
export function scaleOnFretboard(scale: ScaleInfo, fromFret = 0, toFret = 15): FretNote[] {
  if (fromFret < 0 || toFret > DIAGRAM_MAX_FRET || fromFret > toFret) throw new RangeError('Invalid fret range');
  return STRINGS.flatMap(string => {
    const notes: FretNote[] = [];
    for (let fret = fromFret; fret <= toFret; fret += 1) {
      const info = noteInfo(scale, { string, fret });
      if (info) notes.push(info);
    }
    return notes;
  });
}

export const CAGED_SHAPES = ['C', 'A', 'G', 'E', 'D'] as const;
export type CagedShape = typeof CAGED_SHAPES[number];
/**
 * Window start relative to the tonic on string 6 (the "E shape" root fret).
 * Each region spans five frets (one finger per fret plus a stretch) around the matching open-chord shape;
 * e.g. C major: C shape 0–4 (12–16), A shape 2–6, G shape 4–8, E shape 7–11, D shape 9–13.
 */
const CAGED_OFFSET: Record<CagedShape, number> = { E: -1, D: 1, C: 4, A: 6, G: 8 };
export const CAGED_SPAN = 4;

export function cagedWindow(root: string, shape: CagedShape): { start: number; end: number } {
  const rootOnLowE = mod12(chroma(root) - mod12(openMidi(6)));
  const start = mod12(rootOnLowE + CAGED_OFFSET[shape]);
  return { start, end: start + CAGED_SPAN };
}

export function cagedShape(scale: ScaleInfo, shape: CagedShape): FretNote[] {
  const { start, end } = cagedWindow(scale.root, shape);
  return scaleOnFretboard(scale, start, end);
}

/** Three-notes-per-string pattern starting on scale degree `startDegree` (0 = tonic) on string 6. */
export function threeNpsShape(scale: ScaleInfo, startDegree: number): FretNote[] {
  if (scale.notes.length !== 7) throw new RangeError('3NPS patterns need a seven-note scale');
  if (!Number.isInteger(startDegree) || startDegree < 0 || startDegree > 6) throw new RangeError('startDegree must be 0–6');
  const chromas = scale.notes.map(chroma);
  const firstChroma = chromas[startDegree];
  if (firstChroma === undefined) throw new RangeError('Missing degree');
  let midi = openMidi(6) + mod12(firstChroma - openMidi(6));
  let degree = startDegree;
  const result: FretNote[] = [];
  for (const string of [6, 5, 4, 3, 2, 1] as StringNumber[]) {
    for (let count = 0; count < 3; count += 1) {
      const note = scale.notes[degree];
      const label = scale.degrees[degree];
      if (note === undefined || label === undefined) throw new RangeError('Missing degree');
      result.push({ string, fret: midi - openMidi(string), note, degree: label, isRoot: degree === 0 });
      const next = (degree + 1) % 7;
      const nextChroma = chromas[next];
      if (nextChroma === undefined) throw new RangeError('Missing degree');
      midi += mod12(nextChroma - mod12(midi)) || 12;
      degree = next;
    }
  }
  return result;
}
