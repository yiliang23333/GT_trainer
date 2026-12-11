/**
 * Pure helpers for user-imported stems ("songs"): which files to import, what each stem is, the mixer
 * gains, bar/beat timing, the per-bar chord chart, the generated drum part and loop segments. Nothing here
 * touches Web Audio, so it is tested directly; `stemPlayer.ts` plays the result.
 */
export const STEM_ROLES = ['guitar', 'bass', 'drums', 'vocals', 'keys', 'other'] as const;
export type StemRole = typeof STEM_ROLES[number];

export function isStemRole(value: unknown): value is StemRole {
  return typeof value === 'string' && (STEM_ROLES as readonly string[]).includes(value);
}

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'wave', 'm4a', 'aac', 'mp4', 'ogg', 'oga', 'opus', 'flac', 'aif', 'aiff', 'caf', 'webm'];

const baseName = (path: string): string => path.split(/[\\/]/).pop() ?? path;

/** ZIP entries worth importing: audio files only, without macOS resource forks (`__MACOSX/`, `._name`). */
export function isAudioEntry(path: string): boolean {
  if (path.endsWith('/')) return false;
  if (path.split(/[\\/]/).some(part => part === '__MACOSX')) return false;
  const name = baseName(path);
  if (name.startsWith('._') || name.startsWith('.')) return false;
  const extension = name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : '';
  return AUDIO_EXTENSIONS.includes(extension);
}

/** File name without folders or extension, for display. */
export function stemTitle(path: string): string {
  const name = baseName(path);
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/**
 * Guesses a stem's role from its file name ("lead guitar.mp3", "GuitarRhythm.mp3", "VoxBg.mp3" …).
 * Bass is checked before guitar so "bass guitar" is bass; anything unknown is "other" and the user can change it.
 */
export function classifyStem(path: string): StemRole {
  const words = stemTitle(path)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ');
  const has = (pattern: RegExp) => pattern.test(words);
  if (has(/\bbass\b|\bbs\b/)) return 'bass';
  if (has(/guitar|\bgtr\b|\bgtrs\b|\bgt\b/)) return 'guitar';
  if (has(/drum|\bkick\b|\bsnare\b|\bhats?\b|\bperc|\boverheads?\b|\btoms?\b|\bcymbals?\b|\bloop\b/)) return 'drums';
  if (has(/\bvox\b|vocal|\bvoice|\bsing|\blead vox\b|\bbvs?\b|\bchoir\b|\bbg\b/)) return 'vocals';
  if (has(/organ|rhodes|\bkeys?\b|piano|synth|\bpad\b|\bep\b|wurl|clav/)) return 'keys';
  return 'other';
}

export interface StemMix { volume: number; muted: boolean; solo: boolean }

/** Effective gain per stem: any solo silences the non-soloed stems; mute always wins. */
export function stemGains(stems: readonly StemMix[]): number[] {
  const soloing = stems.some(stem => stem.solo);
  return stems.map(stem => stem.muted || (soloing && !stem.solo) ? 0 : Math.max(0, stem.volume));
}

/** Indices to mute for "practise over the rest": every guitar and bass stem. */
export function guitarAndBass(roles: readonly StemRole[]): number[] {
  return roles.flatMap((role, index) => role === 'guitar' || role === 'bass' ? [index] : []);
}

// ---- timing ----
export const SONG_MIN_BPM = 30;
export const SONG_MAX_BPM = 260;
export const SONG_METERS = [2, 3, 4, 5, 6, 7] as const;

export interface SongTiming {
  bpm: number;
  beatsPerBar: number;
  /** Seconds from the start of the audio to the downbeat of bar 1. */
  offset: number;
}

export function clampSongBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return 120;
  return Math.min(SONG_MAX_BPM, Math.max(SONG_MIN_BPM, Math.round(bpm * 10) / 10));
}

export const beatSeconds = (timing: SongTiming): number => 60 / clampSongBpm(timing.bpm);
export const barSeconds = (timing: SongTiming): number => beatSeconds(timing) * timing.beatsPerBar;

/** Bar index (0-based) and beat within the bar at a song time; bar is -1 before the first downbeat. */
export function barAt(time: number, timing: SongTiming): { bar: number; beat: number } {
  const since = time - timing.offset;
  if (since < 0) return { bar: -1, beat: 0 };
  const bar = Math.floor(since / barSeconds(timing) + 1e-9);
  const beat = Math.floor((since - bar * barSeconds(timing)) / beatSeconds(timing) + 1e-9);
  return { bar, beat: Math.min(timing.beatsPerBar - 1, beat) };
}

export const barStart = (bar: number, timing: SongTiming): number => timing.offset + bar * barSeconds(timing);

/** Tempo from tap times (ms): median of the last intervals; null until two taps. Taps > 2 s apart restart. */
export function tapTempo(times: readonly number[]): number | null {
  const recent: number[] = [];
  for (const time of times) {
    const last = recent[recent.length - 1];
    if (last !== undefined && time - last > 2000) recent.length = 0;
    recent.push(time);
  }
  const intervals = recent.slice(-9).flatMap((time, index, list) => index === 0 ? [] : [time - (list[index - 1] ?? time)]).filter(gap => gap > 0);
  if (intervals.length === 0) return null;
  const sorted = [...intervals].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const median = sorted.length % 2 ? sorted[Math.floor(middle)]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return clampSongBpm(60000 / median);
}

// ---- chord chart ----
/** One entry per bar: a numeral understood by `jamChords`, or null for "no chord / no drums". */
export type ChartBar = string | null;

/** Chord for a bar; the chart repeats when `repeat` is on, otherwise bars past its end are empty. */
export function chartAt(chart: readonly ChartBar[], bar: number, repeat: boolean): ChartBar {
  if (bar < 0 || chart.length === 0) return null;
  if (bar >= chart.length && !repeat) return null;
  return chart[bar % chart.length] ?? null;
}

/** Current and next chord for the display; "next" looks ahead to the next bar with a chord change or rest. */
export function currentAndNext(chart: readonly ChartBar[], bar: number, repeat: boolean): { current: ChartBar; next: ChartBar; nextBar: number | null } {
  const current = chartAt(chart, bar, repeat);
  const limit = Math.max(chart.length, 1);
  for (let ahead = 1; ahead <= limit; ahead++) {
    const candidate = chartAt(chart, bar + ahead, repeat);
    if (candidate !== current) return { current, next: candidate, nextBar: bar + ahead };
  }
  return { current, next: null, nextBar: null };
}

// ---- generated drums ----
export type SongDrum = 'kick' | 'snare' | 'hat';
export interface DrumHit { time: number; sound: SongDrum; velocity: number }

/**
 * A simple practice beat that follows the chart: eighth-note hats, kick on 1 (and the middle of even
 * meters), snare on the other strong beats; bars without a chord are silent, and a bar where the chord
 * changes gets a stronger kick so the change is easy to hear. Returns hits with song times in [from, to).
 */
export function drumHits(chart: readonly ChartBar[], repeat: boolean, timing: SongTiming, from: number, to: number): DrumHit[] {
  const hits: DrumHit[] = [];
  const beat = beatSeconds(timing);
  const meter = timing.beatsPerBar;
  const first = Math.max(0, Math.floor((from - timing.offset) / barSeconds(timing)));
  for (let bar = first; barStart(bar, timing) < to; bar++) {
    const chord = chartAt(chart, bar, repeat);
    if (chord === null) {
      if (!repeat && bar >= chart.length) break;
      continue;
    }
    const changed = bar === 0 || chartAt(chart, bar - 1, repeat) !== chord;
    const start = barStart(bar, timing);
    for (let index = 0; index < meter; index++) {
      const at = start + index * beat;
      const push = (time: number, sound: SongDrum, velocity: number) => { if (time >= from && time < to) hits.push({ time, sound, velocity }); };
      push(at, 'hat', index === 0 ? 0.9 : 0.7);
      push(at + beat / 2, 'hat', 0.45);
      const half = meter % 2 === 0 && meter > 2 && index === meter / 2;
      if (index === 0) push(at, 'kick', changed ? 1 : 0.8);
      else if (half && meter !== 4) push(at, 'kick', 0.7);
      if (meter === 4 ? index === 1 || index === 3 : index > 0 && !half) push(at, 'snare', 0.8);
      if (meter === 4 && index === 2) push(at, 'kick', 0.75);
    }
  }
  return hits.sort((a, b) => a.time - b.time);
}

// ---- playback windows ----
export interface LoopRange { a: number; b: number }

/** Accepts an A–B loop only inside the audio and at least half a second long. */
export function normalizeLoop(a: number, b: number, duration: number): LoopRange | null {
  const start = Math.max(0, Math.min(a, b));
  const end = Math.min(duration, Math.max(a, b));
  return end - start >= 0.5 ? { a: start, b: end } : null;
}

/** Song time heard `elapsed` seconds after starting at `start`; inside a loop it wraps from B back to A. */
export function songTimeAt(elapsed: number, start: number, loop: LoopRange | null): number {
  if (!loop) return start + elapsed;
  const length = loop.b - loop.a;
  const position = start + elapsed;
  if (position < loop.b) return position;
  return loop.a + ((position - loop.b) % length);
}

export interface Segment { songFrom: number; songTo: number; elapsedAt: number }

/**
 * Splits an elapsed-time window into continuous song-time pieces (it breaks at the loop end), so generated
 * drums can be scheduled on the audio clock in step with the looping stems.
 */
export function songSegments(e0: number, e1: number, start: number, loop: LoopRange | null): Segment[] {
  const segments: Segment[] = [];
  let elapsed = e0;
  let guard = 0;
  while (elapsed < e1 - 1e-9 && guard++ < 1000) {
    const song = songTimeAt(elapsed, start, loop);
    const remaining = loop ? Math.max(1e-6, loop.b - song) : e1 - elapsed;
    const take = Math.min(remaining, e1 - elapsed);
    segments.push({ songFrom: song, songTo: song + take, elapsedAt: elapsed });
    elapsed += take;
  }
  return segments;
}

// ---- memory ----
/** Decoded mono 32-bit float size in bytes. */
export const decodedBytes = (seconds: number, sampleRate: number, channels = 1): number => Math.ceil(seconds * sampleRate) * 4 * channels;

/** Phones decode to 22.05 kHz mono (enough for practising along); computers keep the device rate, mono. */
export const PHONE_DECODE_RATE = 22050;
/** Decoded-audio budgets: past the soft one we suggest a computer, past the hard one import stops. */
export const MEMORY_BUDGET = { phone: { soft: 120e6, hard: 220e6 }, desktop: { soft: 600e6, hard: 1200e6 } } as const;

export function memoryVerdict(bytes: number, phone: boolean): 'ok' | 'large' | 'tooLarge' {
  const budget = phone ? MEMORY_BUDGET.phone : MEMORY_BUDGET.desktop;
  return bytes > budget.hard ? 'tooLarge' : bytes > budget.soft ? 'large' : 'ok';
}