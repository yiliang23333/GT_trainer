import { splitBars } from '../theory/tab';
import { isRoot, type Root } from '../theory/neck';
import { isScaleId, type ScaleId } from '../theory/scales';
import type { KeyMode } from '../theory/keys';
import { fillBars, jamChords, symbolsToNumerals, type ChordVoicing } from '../theory/jam';
import { tokenize, type ChordToken } from '../theory/progressionMatch';
import { clampJamBpm, isCompStyle, isGrooveId, JAM_MAX_BPM, JAM_MIN_BPM, type CompStyle, type GrooveId } from '../audio/jamPattern';
import { ContentError, expectArray, expectRecord, expectSchema, expectString, PHRASE_BEATS_PER_BAR, progressions, STYLES, type PhraseDef, type Style } from './index';
import jamJson from './jam.json';
import songsJson from './jamSongs.json';

export type JamVoicing = ChordVoicing | 'asWritten';
export interface ScaleChoice { root: Root; id: ScaleId }

/** Everything needed to play and display one backing track. */
export interface JamConfig {
  tonic: Root;
  mode: KeyMode;
  bars: string[];
  groove: GrooveId;
  comp: CompStyle;
  voicing: JamVoicing;
  bpm: number;
  scale: ScaleChoice;
  altScales: ScaleChoice[];
}

export interface JamPreset extends JamConfig { id: string; titleKey: string; noteKey: string }

export const MAX_JAM_BARS = 16;

export function isJamVoicing(value: unknown): value is JamVoicing {
  return value === 'triad' || value === 'seventh' || value === 'asWritten';
}

function parseScale(value: unknown, field: string): ScaleChoice {
  const item = expectRecord(value, field);
  const root = expectString(item.root, `${field}.root`);
  const id = expectString(item.id, `${field}.id`);
  if (!isRoot(root)) throw new ContentError(`${field}: unknown root ${root}`);
  if (!isScaleId(id)) throw new ContentError(`${field}: unknown scale ${id}`);
  return { root, id };
}

/** Validates a config wherever it comes from (bundled preset or the user's saved jam). Throws ContentError. */
export function validateJamConfig(item: Record<string, unknown>, field: string, bars: unknown): JamConfig {
  const tonic = expectString(item.tonic, `${field}.tonic`);
  if (!isRoot(tonic)) throw new ContentError(`${field}: unknown tonic ${tonic}`);
  const mode = item.mode;
  if (mode !== 'major' && mode !== 'minor') throw new ContentError(`${field}: unknown mode`);
  const list = expectArray(bars, `${field}.bars`).map(bar => expectString(bar, `${field}.bar`));
  if (list.length > MAX_JAM_BARS) throw new ContentError(`${field}: too many bars`);
  if (!isGrooveId(item.groove)) throw new ContentError(`${field}: unknown groove`);
  if (!isCompStyle(item.comp)) throw new ContentError(`${field}: unknown comp style`);
  if (!isJamVoicing(item.voicing)) throw new ContentError(`${field}: unknown voicing`);
  const bpm = item.bpm;
  if (typeof bpm !== 'number' || !Number.isInteger(bpm) || bpm < JAM_MIN_BPM || bpm > JAM_MAX_BPM) throw new ContentError(`${field}: bpm out of range`);
  try { jamChords(tonic, mode, list, item.voicing); } catch { throw new ContentError(`${field}: unresolvable chord`); }
  const altScales = item.altScales === undefined ? [] : expectArray(item.altScales, `${field}.altScales`).map((scale, index) => parseScale(scale, `${field}.altScales[${index}]`));
  return {
    tonic, mode, bars: list, groove: item.groove, comp: item.comp, voicing: item.voicing, bpm,
    scale: parseScale(item.scale, `${field}.scale`), altScales
  };
}

export function parseJamPresets(value: unknown): JamPreset[] {
  const root = expectSchema(value, 'jamPresetSet');
  const seen = new Set<string>();
  return expectArray(root.presets, 'presets').map((raw, index) => {
    const item = expectRecord(raw, `presets[${index}]`);
    const id = expectString(item.id, 'id');
    if (seen.has(id)) throw new ContentError(`Duplicate id ${id}`);
    seen.add(id);
    let bars: unknown = item.bars;
    if (item.progressionId !== undefined) {
      if (bars !== undefined) throw new ContentError(`${id}: use either bars or progressionId`);
      const progression = progressions.find(entry => entry.id === item.progressionId);
      if (!progression) throw new ContentError(`${id}: unknown progression ${String(item.progressionId)}`);
      if (progression.mode !== item.mode) throw new ContentError(`${id}: mode differs from its progression`);
      bars = progression.bars;
    }
    return {
      id, ...validateJamConfig(item, id, bars),
      titleKey: expectString(item.titleKey, `${id}.titleKey`), noteKey: expectString(item.noteKey, `${id}.noteKey`)
    };
  });
}

export const jamPresets: JamPreset[] = parseJamPresets(jamJson);

const MINOR_SCALES: readonly ScaleId[] = ['naturalMinor', 'minorPentatonic', 'blues', 'dorian', 'phrygian', 'aeolian', 'locrian', 'harmonicMinor', 'melodicMinor'];
const STYLE_GROOVE: Record<Style, { groove: GrooveId; comp: CompStyle }> = {
  blues: { groove: 'shuffle', comp: 'strum' },
  rock: { groove: 'rock', comp: 'power' },
  pop: { groove: 'pop', comp: 'arpeggio' },
  jazz: { groove: 'swing', comp: 'arpeggio' },
  funk: { groove: 'funk', comp: 'strum' },
  metal: { groove: 'gallop', comp: 'power' }
};

/** Backing for a bundled phrase: its key, chords (spread over its bars), tempo and a groove for its style. */
export function jamFromPhrase(phrase: PhraseDef): JamConfig {
  const phraseBars = splitBars(phrase.events, PHRASE_BEATS_PER_BAR).length;
  const numerals = symbolsToNumerals(phrase.root, phrase.chords);
  const { groove, comp } = STYLE_GROOVE[phrase.style];
  return {
    tonic: phrase.root,
    mode: MINOR_SCALES.includes(phrase.scale) ? 'minor' : 'major',
    bars: fillBars(numerals, phraseBars),
    groove, comp, voicing: 'asWritten', bpm: clampJamBpm(phrase.bpm),
    scale: { root: phrase.root, id: phrase.scale }, altScales: []
  };
}

/**
 * Backing for a plain chord chart (e.g. a harmony drill or a `#/jam?tonic=&mode=&bars=` link):
 * the style picks groove/comp, the mode picks a safe pentatonic with the full scale as an alternative.
 * Throws ContentError when the chart does not resolve.
 */
export function jamFromChart(tonic: string, mode: string, bars: readonly string[], style: string, bpm: number): JamConfig {
  if (!(STYLES as readonly string[]).includes(style)) throw new ContentError(`chart: unknown style ${style}`);
  const { groove, comp } = STYLE_GROOVE[style as Style];
  const major = mode === 'major';
  const config = validateJamConfig({
    tonic, mode, groove, comp, voicing: 'asWritten', bpm: Number.isFinite(bpm) ? clampJamBpm(Math.round(bpm)) : NaN,
    scale: { root: tonic, id: major ? 'majorPentatonic' : 'minorPentatonic' },
    altScales: [{ root: tonic, id: major ? 'major' : 'naturalMinor' }]
  }, 'chart', [...bars]);
  if (config.bars.length === 0) throw new ContentError('chart: needs at least one chord');
  return config;
}

export const HARMONY_SECTIONS = ['verse', 'form', 'cadence', 'bass', 'vamp', 'sequences', 'cadences', 'opening'] as const;
export type HarmonySection = typeof HARMONY_SECTIONS[number];

/** A verified, generic chord pattern from one section of a song (Roman numerals, never the full chart). */
export interface SongHarmony {
  section: HarmonySection;
  /** Key of the section when the cited page states it; null means only the relative pattern is known. */
  tonic: Root | null;
  mode: KeyMode;
  bars: string[];
  /** True when the pattern repeats as a loop (so a rotated start is the same loop). */
  loop: boolean;
  /** True when only the form (e.g. twelve-bar blues) is verified, not the exact variant of each bar. */
  formOnly: boolean;
  source: string;
  tokens: ChordToken[];
}

export interface ReferenceSong {
  id: string;
  presetId: string;
  title: string;
  artist: string;
  year: number | null;
  factKey: string;
  listenKey: string;
  versionsNote: boolean;
  sources: string[];
  styles: Style[];
  key: { tonic: Root; mode: KeyMode } | null;
  /** Mode colours named by a source (e.g. Dorian, Phrygian); weaker evidence than harmony. */
  colors: ScaleId[];
  harmony: SongHarmony[];
}

/** Hosts allowed for source and listening links. */
export const LINK_HOSTS: readonly string[] = ['en.wikipedia.org', 'www.hooktheory.com', 'www.youtube.com', 'open.spotify.com', 'music.apple.com'];

export function isAllowedLink(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && LINK_HOSTS.includes(parsed.host);
  } catch {
    return false;
  }
}

function parseHarmony(value: unknown, field: string, sources: readonly string[]): SongHarmony {
  const item = expectRecord(value, field);
  const section = expectString(item.section, `${field}.section`);
  if (!(HARMONY_SECTIONS as readonly string[]).includes(section)) throw new ContentError(`${field}: unknown section ${section}`);
  const tonic = item.tonic === null ? null : expectString(item.tonic, `${field}.tonic`);
  if (tonic !== null && !isRoot(tonic)) throw new ContentError(`${field}: unknown tonic ${tonic}`);
  if (item.mode !== 'major' && item.mode !== 'minor') throw new ContentError(`${field}: unknown mode`);
  const bars = expectArray(item.bars, `${field}.bars`).map(bar => expectString(bar, `${field}.bar`));
  if (bars.length < 2) throw new ContentError(`${field}: needs at least two bars`);
  if (typeof item.loop !== 'boolean') throw new ContentError(`${field}: loop must be boolean`);
  const source = expectString(item.source, `${field}.source`);
  if (!sources.includes(source)) throw new ContentError(`${field}: source must be one of the song's sources`);
  let tokens: ChordToken[];
  // A null tonic is resolved in C only to get relative intervals; matching ignores the absolute key.
  try { tokens = tokenize(jamChords(tonic ?? 'C', item.mode, bars, 'asWritten')); } catch { throw new ContentError(`${field}: unresolvable chord`); }
  return { section: section as HarmonySection, tonic, mode: item.mode, bars, loop: item.loop, formOnly: item.formOnly === true, source, tokens };
}

export function parseReferenceSongs(value: unknown, presetIds: ReadonlySet<string>): ReferenceSong[] {
  const root = expectRecord(value, 'jamReferenceSongs');
  if (root.schemaVersion !== 1 || root.kind !== 'jamReferenceSongs') throw new ContentError('jamReferenceSongs: wrong schema');
  const provenance = expectRecord(root.provenance, 'jamReferenceSongs.provenance');
  if (provenance.type !== 'reference-metadata') throw new ContentError('jamReferenceSongs: only reference metadata is allowed');
  const seen = new Set<string>();
  return expectArray(root.songs, 'songs').map((raw, index) => {
    const item = expectRecord(raw, `songs[${index}]`);
    const id = expectString(item.id, 'id');
    if (seen.has(id)) throw new ContentError(`Duplicate id ${id}`);
    seen.add(id);
    const allowed = new Set(['id', 'presetId', 'title', 'artist', 'year', 'factKey', 'listenKey', 'versionsNote', 'sources', 'styles', 'key', 'colors', 'harmony']);
    for (const key of Object.keys(item)) if (!allowed.has(key)) throw new ContentError(`${id}: unexpected field ${key} (metadata only)`);
    const presetId = expectString(item.presetId, `${id}.presetId`);
    if (!presetIds.has(presetId)) throw new ContentError(`${id}: unknown preset ${presetId}`);
    const year = item.year === undefined ? null : item.year;
    if (year !== null && (typeof year !== 'number' || !Number.isInteger(year) || year < 1800 || year > 2100)) throw new ContentError(`${id}: bad year`);
    if (typeof item.versionsNote !== 'boolean') throw new ContentError(`${id}: versionsNote must be boolean`);
    const sources = expectArray(item.sources, `${id}.sources`).map(source => {
      const url = expectString(source, `${id}.source`);
      if (!isAllowedLink(url)) throw new ContentError(`${id}: source host not allowed ${url}`);
      return url;
    });
    const styles = expectArray(item.styles, `${id}.styles`).map(style => {
      const name = expectString(style, `${id}.style`);
      if (!(STYLES as readonly string[]).includes(name)) throw new ContentError(`${id}: unknown style ${name}`);
      return name as Style;
    });
    let key: ReferenceSong['key'] = null;
    if (item.key !== undefined) {
      const raw = expectRecord(item.key, `${id}.key`);
      const tonic = expectString(raw.tonic, `${id}.key.tonic`);
      if (!isRoot(tonic) || (raw.mode !== 'major' && raw.mode !== 'minor')) throw new ContentError(`${id}: bad key`);
      key = { tonic, mode: raw.mode };
    }
    const colors = item.colors === undefined ? [] : expectArray(item.colors, `${id}.colors`).map(color => {
      const name = expectString(color, `${id}.color`);
      if (!isScaleId(name)) throw new ContentError(`${id}: unknown colour ${name}`);
      return name;
    });
    const harmony = item.harmony === undefined ? [] : expectArray(item.harmony, `${id}.harmony`).map((raw, at) => parseHarmony(raw, `${id}.harmony[${at}]`, sources));
    return {
      id, presetId, year, sources, versionsNote: item.versionsNote, styles, key, colors, harmony,
      title: expectString(item.title, `${id}.title`), artist: expectString(item.artist, `${id}.artist`),
      factKey: expectString(item.factKey, `${id}.factKey`), listenKey: expectString(item.listenKey, `${id}.listenKey`)
    };
  });
}

export const referenceSongs: ReferenceSong[] = parseReferenceSongs(songsJson, new Set(jamPresets.map(preset => preset.id)));

/** Search pages (not guessed video ids) so links keep working when uploads change. */
export function listenLinks(song: Pick<ReferenceSong, 'title' | 'artist'>): { service: 'youtube' | 'spotify' | 'appleMusic'; url: string }[] {
  const query = `${song.title} ${song.artist}`;
  const encoded = encodeURIComponent(query);
  return [
    { service: 'youtube', url: `https://www.youtube.com/results?search_query=${encoded}` },
    { service: 'spotify', url: `https://open.spotify.com/search/${encoded}` },
    { service: 'appleMusic', url: `https://music.apple.com/us/search?term=${encoded}` }
  ];
}
