import { isRoot, type Root } from '../theory/neck';
import { jamChords } from '../theory/jam';
import { isToneTarget, type ToneTarget } from '../theory/harmony';
import { clampJamBpm, JAM_MAX_BPM, JAM_MIN_BPM } from '../audio/jamPattern';
import type { KeyMode } from '../theory/keys';
import { ContentError, expectArray, expectRecord, expectSchema, expectString, STYLES, type Style } from './index';
import { MAX_JAM_BARS, jamFromChart, type JamConfig } from './jam';
import harmonyJson from './harmony.json';

export type DrillKind = 'change' | 'tones';
export const DRILL_LEVELS = [1, 2, 3] as const;
export type DrillLevel = typeof DRILL_LEVELS[number];

export interface HarmonyDrill {
  id: string;
  /** i18n key under `content.harmony.<key>` (title/note/how). */
  key: string;
  level: DrillLevel;
  kind: DrillKind;
  style: Style;
  tonic: Root;
  mode: KeyMode;
  bars: string[];
  beatsPerChord: number;
  bpm: number;
  target: ToneTarget | null;
  /** Fret window for chord-tone drills, so the targets stay in one hand position. */
  window: [number, number];
}

export function parseHarmonyDrills(value: unknown): HarmonyDrill[] {
  const root = expectSchema(value, 'harmonyDrillSet');
  const seen = new Set<string>();
  return expectArray(root.drills, 'drills').map((raw, index) => {
    const item = expectRecord(raw, `drills[${index}]`);
    const id = expectString(item.id, `drills[${index}].id`);
    if (seen.has(id)) throw new ContentError(`Duplicate id ${id}`);
    seen.add(id);
    const key = expectString(item.key, `${id}.key`);
    const level = item.level;
    if (level !== 1 && level !== 2 && level !== 3) throw new ContentError(`${id}: level must be 1–3`);
    const kind = item.kind;
    if (kind !== 'change' && kind !== 'tones') throw new ContentError(`${id}: unknown kind`);
    const style = expectString(item.style, `${id}.style`);
    if (!(STYLES as readonly string[]).includes(style)) throw new ContentError(`${id}: unknown style ${style}`);
    const tonic = expectString(item.tonic, `${id}.tonic`);
    if (!isRoot(tonic)) throw new ContentError(`${id}: unknown tonic ${tonic}`);
    const mode = item.mode;
    if (mode !== 'major' && mode !== 'minor') throw new ContentError(`${id}: unknown mode`);
    const bars = expectArray(item.bars, `${id}.bars`).map(bar => expectString(bar, `${id}.bar`));
    if (bars.length < 2 || bars.length > MAX_JAM_BARS) throw new ContentError(`${id}: needs 2–${MAX_JAM_BARS} chords`);
    try { jamChords(tonic, mode, bars, 'asWritten'); } catch { throw new ContentError(`${id}: unresolvable chord`); }
    const beatsPerChord = item.beatsPerChord;
    if (beatsPerChord !== 1 && beatsPerChord !== 2 && beatsPerChord !== 4) throw new ContentError(`${id}: beatsPerChord must be 1, 2 or 4`);
    const bpm = item.bpm;
    if (typeof bpm !== 'number' || !Number.isInteger(bpm) || bpm < JAM_MIN_BPM || bpm > JAM_MAX_BPM) throw new ContentError(`${id}: bpm out of range`);
    let target: ToneTarget | null = null;
    if (kind === 'tones') {
      if (!isToneTarget(item.target)) throw new ContentError(`${id}: tones drills need a target`);
      target = item.target;
    } else if (item.target !== undefined) throw new ContentError(`${id}: only tones drills have a target`);
    let window: [number, number] = [0, 5];
    if (item.window !== undefined) {
      const [from, to] = expectArray(item.window, `${id}.window`);
      if (typeof from !== 'number' || typeof to !== 'number' || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to > 15 || to - from < 3 || to - from > 6) {
        throw new ContentError(`${id}: window must span 3–6 frets within 0–15`);
      }
      window = [from, to];
    }
    return { id, key, level, kind, style: style as Style, tonic, mode, bars, beatsPerChord, bpm, target, window };
  });
}

export const harmonyDrills: HarmonyDrill[] = parseHarmonyDrills(harmonyJson);

/** Backing for a drill in Jam: one chord per bar there, so short changes become whole bars of the same order. */
export function jamFromDrill(drill: HarmonyDrill, bpm = drill.bpm): JamConfig {
  return jamFromChart(drill.tonic, drill.mode, drill.bars, drill.style, clampJamBpm(bpm));
}

/** `#/jam?…` link carrying a drill's key, chords, style and tempo. */
export function jamChartHash(drill: HarmonyDrill, bpm: number): string {
  const params = new URLSearchParams({ tonic: drill.tonic, mode: drill.mode, bars: drill.bars.join(','), style: drill.style, bpm: String(clampJamBpm(bpm)) });
  return `#/jam?${params.toString()}`;
}
