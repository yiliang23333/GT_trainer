import type { StringNumber } from './fretboard';
import { midiOn } from './neck';

export type PhraseEvent =
  | { kind: 'note'; string: StringNumber; fret: number; beats: number; outside: boolean }
  | { kind: 'rest'; beats: number };

/** Beat lengths a phrase may use, mapped to alphaTex durations (`{d}` = dotted). */
export const DURATIONS: ReadonlyMap<number, string> = new Map([
  [4, '1'], [3, '2{d}'], [2, '2'], [1.5, '4{d}'], [1, '4'], [0.75, '8{d}'], [0.5, '8'], [0.25, '16']
]);

export const STRING_LABELS: Record<StringNumber, string> = { 1: 'e', 2: 'B', 3: 'G', 4: 'D', 5: 'A', 6: 'E' };

/** Splits events into bars; throws if an event crosses a barline or the last bar is incomplete. */
export function splitBars(events: readonly PhraseEvent[], beatsPerBar: number): PhraseEvent[][] {
  const bars: PhraseEvent[][] = [];
  let current: PhraseEvent[] = [];
  let filled = 0;
  for (const event of events) {
    if (!DURATIONS.has(event.beats)) throw new RangeError(`Unsupported duration ${event.beats}`);
    filled += event.beats;
    if (filled > beatsPerBar + 1e-9) throw new RangeError('An event crosses a barline');
    current.push(event);
    if (Math.abs(filled - beatsPerBar) < 1e-9) { bars.push(current); current = []; filled = 0; }
  }
  if (current.length) throw new RangeError('The last bar is incomplete');
  return bars;
}

/** alphaTex source for alphaTab: standard tuning, one staff in tab-only notation. */
export function toAlphaTex(events: readonly PhraseEvent[], bpm: number, beatsPerBar: number): string {
  const body = splitBars(events, beatsPerBar).map(bar => bar.map(event => event.kind === 'rest'
    ? `r.${DURATIONS.get(event.beats)}`
    : `${event.fret}.${event.string}.${DURATIONS.get(event.beats)}`).join(' ')).join(' | ');
  return `\\tempo ${bpm}\n\\ts ${beatsPerBar} 4\n.\n\\staff {tabs}\n${body} |`;
}

/**
 * Plain-text tab (fallback and screen-reader alternative): one column per event, `|` between bars.
 * Each line starts with the string name, high e first.
 */
export function toTextTab(events: readonly PhraseEvent[], beatsPerBar: number): string[] {
  const lines = new Map<StringNumber, string>(([1, 2, 3, 4, 5, 6] as StringNumber[]).map(string => [string, `${STRING_LABELS[string]}|`]));
  const append = (cells: (string: StringNumber) => string) => lines.forEach((line, string) => lines.set(string, line + cells(string)));
  for (const bar of splitBars(events, beatsPerBar)) {
    append(() => '-');
    for (const event of bar) {
      const fret = event.kind === 'note' ? String(event.fret) : '';
      const width = Math.max(fret.length, 1) + Math.max(1, Math.round(event.beats * 2));
      append(string => event.kind === 'note' && event.string === string ? fret.padEnd(width, '-') : '-'.repeat(width));
    }
    append(() => '|');
  }
  return [...lines.values()];
}

export interface TimedNote { midi: number; start: number; duration: number }

/** Note onsets in beats, for playback through the shared synth. */
export function phraseNotes(events: readonly PhraseEvent[]): { notes: TimedNote[]; beats: number } {
  let beat = 0;
  const notes: TimedNote[] = [];
  for (const event of events) {
    if (event.kind === 'note') notes.push({ midi: midiOn(event), start: beat, duration: event.beats });
    beat += event.beats;
  }
  return { notes, beats: beat };
}
