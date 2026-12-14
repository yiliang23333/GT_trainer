import { getScale, isScaleId, type ScaleId } from '../theory/scales';
import { splitBars, type PhraseEvent } from '../theory/tab';
import { chroma, isRoot, midiOn, type Root } from '../theory/neck';
import type { StringNumber } from '../theory/fretboard';
import { chordToMidis, diatonicChords, resolveProgression, type KeyMode } from '../theory/keys';
import phrasesJson from './phrases.json';
import progressionsJson from './progressions.json';
import stylesJson from './styles.json';

export const STYLES = ['blues', 'rock', 'pop', 'jazz', 'funk', 'metal'] as const;
export type Style = typeof STYLES[number];

export interface StyleGuide {
  id: string;
  style: Style;
  nameKey: string;
  noteKey: string;
  practiceTonic: Root;
  scaleIds: ScaleId[];
}

export class ContentError extends Error {}

export function expectString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.length === 0) throw new ContentError(`${field} must be a non-empty string`);
  return value;
}

export function expectArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value) || value.length === 0) throw new ContentError(`${field} must be a non-empty array`);
  return value;
}

export function expectRecord(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ContentError(`${field} must be an object`);
  return value as Record<string, unknown>;
}

export function expectSchema(value: unknown, kind: string): Record<string, unknown> {
  const record = expectRecord(value, kind);
  if (record.schemaVersion !== 1) throw new ContentError(`${kind}: unsupported schemaVersion`);
  if (record.kind !== kind) throw new ContentError(`${kind}: wrong kind`);
  const provenance = expectRecord(record.provenance, `${kind}.provenance`);
  if (provenance.type !== 'original') throw new ContentError(`${kind}: only original content is bundled`);
  return record;
}

export function parseStyleGuides(value: unknown): StyleGuide[] {
  const root = expectSchema(value, 'styleScaleGuide');
  const seen = new Set<string>();
  return expectArray(root.styles, 'styles').map((raw, index) => {
    const item = expectRecord(raw, `styles[${index}]`);
    const id = expectString(item.id, 'id');
    if (seen.has(id)) throw new ContentError(`Duplicate id ${id}`);
    seen.add(id);
    const style = expectString(item.style, 'style');
    if (!(STYLES as readonly string[]).includes(style)) throw new ContentError(`Unknown style ${style}`);
    const tonic = expectString(item.practiceTonic, 'practiceTonic');
    if (!isRoot(tonic)) throw new ContentError(`Unknown tonic ${tonic}`);
    const scaleIds = expectArray(item.scaleIds, 'scaleIds').map(scale => {
      const scaleId = expectString(scale, 'scaleId');
      if (!isScaleId(scaleId)) throw new ContentError(`Unknown scale ${scaleId}`);
      return scaleId;
    });
    return {
      id, style: style as Style, practiceTonic: tonic, scaleIds,
      nameKey: expectString(item.nameKey, 'nameKey'), noteKey: expectString(item.noteKey, 'noteKey')
    };
  });
}

export const styleGuides: StyleGuide[] = parseStyleGuides(stylesJson);

export interface ProgressionDef {
  id: string;
  nameKey: string;
  noteKey: string;
  mode: KeyMode;
  defaultTonic: Root;
  beatsPerBar: number;
  bars: string[];
  styles: Style[];
  nonDiatonic: boolean;
}

/** True when every bar resolves to a triad or seventh chord built from the key's own scale. */
export function isDiatonic(tonic: string, mode: KeyMode, bars: readonly string[]): boolean {
  const diatonic = new Set(diatonicChords(tonic, mode).flatMap(chord => [chord.triad, chord.seventh]));
  return resolveProgression(tonic, bars).every(symbol => diatonic.has(symbol));
}

export function parseProgressions(value: unknown): ProgressionDef[] {
  const root = expectSchema(value, 'progressionSet');
  const seen = new Set<string>();
  return expectArray(root.progressions, 'progressions').map((raw, index) => {
    const item = expectRecord(raw, `progressions[${index}]`);
    const id = expectString(item.id, 'id');
    if (seen.has(id)) throw new ContentError(`Duplicate id ${id}`);
    seen.add(id);
    const mode = expectString(item.mode, `${id}.mode`);
    if (mode !== 'major' && mode !== 'minor') throw new ContentError(`${id}: unknown mode ${mode}`);
    const tonic = expectString(item.defaultTonic, `${id}.defaultTonic`);
    if (!isRoot(tonic)) throw new ContentError(`${id}: unknown tonic ${tonic}`);
    const beatsPerBar = item.beatsPerBar;
    if (typeof beatsPerBar !== 'number' || !Number.isInteger(beatsPerBar) || beatsPerBar < 1 || beatsPerBar > 12) {
      throw new ContentError(`${id}: beatsPerBar must be an integer 1–12`);
    }
    const bars = expectArray(item.bars, `${id}.bars`).map(bar => expectString(bar, `${id}.bar`));
    try { resolveProgression(tonic, bars); } catch { throw new ContentError(`${id}: unresolvable numeral`); }
    const styles = expectArray(item.styles, `${id}.styles`).map(style => {
      const name = expectString(style, `${id}.style`);
      if (!(STYLES as readonly string[]).includes(name)) throw new ContentError(`${id}: unknown style ${name}`);
      return name as Style;
    });
    const nonDiatonic = item.nonDiatonic === true;
    if (nonDiatonic === isDiatonic(tonic, mode, bars)) throw new ContentError(`${id}: nonDiatonic flag does not match its chords`);
    return {
      id, mode, defaultTonic: tonic, beatsPerBar, bars, styles, nonDiatonic,
      nameKey: expectString(item.nameKey, `${id}.nameKey`), noteKey: expectString(item.noteKey, `${id}.noteKey`)
    };
  });
}

export const progressions: ProgressionDef[] = parseProgressions(progressionsJson);
/** All bundled phrases are in 4/4. */
export const PHRASE_BEATS_PER_BAR = 4;

export const PHRASE_PARTS = [1, 2] as const;
export type PhrasePart = typeof PHRASE_PARTS[number];
/** Lesson text keys under `lessonKey`: what to learn, why the notes fit, how to slow-practise, and an original variation task. */
export const LESSON_TEXTS = ['goal', 'why', 'slow', 'variation'] as const;

export interface PhraseDef {
  id: string;
  style: Style;
  titleKey: string;
  noteKey: string;
  root: Root;
  scale: ScaleId;
  chords: string[];
  bpm: number;
  events: PhraseEvent[];
  /** Part 1 = basic vocabulary, Part 2 = applying it to chord changes. */
  part: PhrasePart;
  difficulty: 1 | 2 | 3;
  /** Suggested earlier lesson (advice only; nothing is locked). */
  prerequisite: string | null;
  lessonKey: string;
}

function parseEvent(raw: unknown, field: string, scaleChromas: Set<number>): PhraseEvent {
  const item = expectRecord(raw, field);
  const beats = item.beats;
  if (typeof beats !== 'number') throw new ContentError(`${field}.beats must be a number`);
  if (item.rest === true) return { kind: 'rest', beats };
  const string = item.string;
  const fret = item.fret;
  if (typeof string !== 'number' || !Number.isInteger(string) || string < 1 || string > 6) throw new ContentError(`${field}.string must be 1–6`);
  if (typeof fret !== 'number' || !Number.isInteger(fret) || fret < 0 || fret > 22) throw new ContentError(`${field}.fret must be 0–22`);
  const event = { kind: 'note' as const, string: string as StringNumber, fret, beats, outside: item.outside === true };
  const inScale = scaleChromas.has(((midiOn(event) % 12) + 12) % 12);
  if (inScale === event.outside) throw new ContentError(`${field}: outside flag does not match the scale`);
  return event;
}

export function parsePhrases(value: unknown): PhraseDef[] {
  const root = expectSchema(value, 'phraseSet');
  const beatsPerBar = root.beatsPerBar;
  if (beatsPerBar !== PHRASE_BEATS_PER_BAR) throw new ContentError('phraseSet.beatsPerBar must be 4');
  const seen = new Set<string>();
  const parsed = expectArray(root.phrases, 'phrases').map((raw, index): PhraseDef => {
    const item = expectRecord(raw, `phrases[${index}]`);
    const id = expectString(item.id, 'id');
    if (seen.has(id)) throw new ContentError(`Duplicate id ${id}`);
    seen.add(id);
    const style = expectString(item.style, `${id}.style`);
    if (!(STYLES as readonly string[]).includes(style)) throw new ContentError(`${id}: unknown style ${style}`);
    const tonic = expectString(item.root, `${id}.root`);
    if (!isRoot(tonic)) throw new ContentError(`${id}: unknown root ${tonic}`);
    const scale = expectString(item.scale, `${id}.scale`);
    if (!isScaleId(scale)) throw new ContentError(`${id}: unknown scale ${scale}`);
    const bpm = item.bpm;
    if (typeof bpm !== 'number' || !Number.isInteger(bpm) || bpm < 40 || bpm > 200) throw new ContentError(`${id}: bpm must be an integer 40–200`);
    const chords = expectArray(item.chords, `${id}.chords`).map(symbol => {
      const name = expectString(symbol, `${id}.chord`);
      try { chordToMidis(name); } catch { throw new ContentError(`${id}: unknown chord ${name}`); }
      return name;
    });
    const scaleChromas = new Set(getScale(tonic, scale).notes.map(chroma));
    const events = expectArray(item.events, `${id}.events`).map((event, at) => parseEvent(event, `${id}.events[${at}]`, scaleChromas));
    let bars: number;
    try { bars = splitBars(events, beatsPerBar).length; } catch (error) { throw new ContentError(`${id}: ${(error as Error).message}`); }
    // Backing spreads chords evenly over the bars; an uneven split would put the wrong chord under the notes.
    if (chords.length === 0 || bars % chords.length !== 0) throw new ContentError(`${id}: ${bars} bars cannot be split evenly over ${chords.length} chords`);
    const part: PhrasePart = item.part === 1 || item.part === 2 ? item.part : (() => { throw new ContentError(`${id}: part must be 1 or 2`); })();
    const difficulty = item.difficulty;
    if (difficulty !== 1 && difficulty !== 2 && difficulty !== 3) throw new ContentError(`${id}: difficulty must be 1–3`);
    const prerequisite = item.prerequisite === null ? null : expectString(item.prerequisite, `${id}.prerequisite`);
    return {
      id, style: style as Style, root: tonic, scale, chords, bpm, events, part, difficulty, prerequisite,
      titleKey: expectString(item.titleKey, `${id}.titleKey`), noteKey: expectString(item.noteKey, `${id}.noteKey`),
      lessonKey: expectString(item.lessonKey, `${id}.lessonKey`)
    };
  });
  for (const phrase of parsed) {
    if (phrase.prerequisite !== null && (phrase.prerequisite === phrase.id || !seen.has(phrase.prerequisite))) {
      throw new ContentError(`${phrase.id}: unknown prerequisite ${phrase.prerequisite}`);
    }
  }
  return parsed;
}

export const phrases: PhraseDef[] = parsePhrases(phrasesJson);