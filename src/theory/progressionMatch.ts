import { chroma } from './neck';

/** Chord quality reduced from its intervals; extensions (9, 11, 13) do not change it. */
export type Quality = 'M' | 'm' | '7' | 'maj7' | 'm7' | 'mM7' | 'm7b5' | 'dim' | 'dim7' | 'aug' | '5' | 'sus';

export interface ChordToken { root: number; quality: Quality }

/**
 * How a song section relates to the user's loop, strongest first.
 * exact: same chords in the same order (possibly in another key);
 * rotation: same loop, starting on a different chord;
 * extended: same after merging repeated bars;
 * skeleton: same roots/order, triad vs seventh (or power-chord) qualities differ;
 * segment: a stretch of at least three chords (or the whole short section) appears in the loop.
 */
export const MATCH_TIERS = ['exact', 'rotation', 'extended', 'skeleton', 'segment'] as const;
export type MatchTier = typeof MATCH_TIERS[number];

export interface ProgressionMatch {
  tier: MatchTier;
  /** Number of chords (after merging repeats for extended/skeleton/segment) that line up. */
  length: number;
  /** True when only the triad skeleton matched (e.g. G vs G7). */
  approx: boolean;
  /** Semitones to move the song's chords to land on the user's chords (0 = same pitches). */
  shift: number;
}

export function qualityOf(semitones: readonly number[]): Quality {
  const has = (value: number) => semitones.some(item => ((item % 12) + 12) % 12 === value);
  if (has(3) && has(6)) return has(10) ? 'm7b5' : has(9) ? 'dim7' : 'dim';
  if (has(3) && has(7)) return has(10) ? 'm7' : has(11) ? 'mM7' : 'm';
  if (has(4) && has(8) && !has(7)) return 'aug';
  if (has(4)) return has(10) ? '7' : has(11) ? 'maj7' : 'M';
  if (has(3)) return 'm';
  return has(2) || has(5) ? 'sus' : '5';
}

export function tokenize(chords: readonly { root: string; semitones: readonly number[] }[]): ChordToken[] {
  return chords.map(chord => ({ root: chroma(chord.root), quality: qualityOf(chord.semitones) }));
}

const FAMILY: Record<Quality, string> = {
  M: 'M', '7': 'M', maj7: 'M', m: 'm', m7: 'm', mM7: 'm', m7b5: 'o', dim: 'o', dim7: 'o', aug: '+', '5': '5', sus: 'sus'
};

function sameQuality(a: Quality, b: Quality, skeleton: boolean): boolean {
  if (a === b) return true;
  if (!skeleton) return false;
  const fa = FAMILY[a];
  const fb = FAMILY[b];
  // A power chord has no third, so it can stand in for a major or minor chord on the same root.
  return fa === fb || (fa === '5' && (fb === 'M' || fb === 'm')) || (fb === '5' && (fa === 'M' || fa === 'm'));
}

const mod12 = (value: number) => ((value % 12) + 12) % 12;

/** Merges repeated neighbours; in a loop the last chord also merges with the first. */
export function collapse(tokens: readonly ChordToken[], loop: boolean): ChordToken[] {
  const result: ChordToken[] = [];
  for (const token of tokens) {
    const last = result[result.length - 1];
    if (!last || last.root !== token.root || last.quality !== token.quality) result.push(token);
  }
  if (loop) {
    while (result.length > 1) {
      const first = result[0]!;
      const last = result[result.length - 1]!;
      if (first.root !== last.root || first.quality !== last.quality) break;
      result.pop();
    }
  }
  return result;
}

/** Compares `song` with `user` read from `start` (cyclically), allowing any transposition. Returns the shift or null. */
function alignAt(user: readonly ChordToken[], start: number, song: readonly ChordToken[], skeleton: boolean): number | null {
  if (song.length === 0 || user.length === 0) return null;
  const first = user[start % user.length]!;
  const shift = mod12(first.root - song[0]!.root);
  for (let index = 0; index < song.length; index++) {
    const a = user[(start + index) % user.length]!;
    const b = song[index]!;
    if (mod12(a.root - b.root) !== shift || !sameQuality(a.quality, b.quality, skeleton)) return null;
  }
  return shift;
}

function wholeLoop(user: readonly ChordToken[], song: readonly ChordToken[], skeleton: boolean): { start: number; shift: number } | null {
  if (user.length !== song.length) return null;
  for (let start = 0; start < user.length; start++) {
    const shift = alignAt(user, start, song, skeleton);
    if (shift !== null) return { start, shift };
  }
  return null;
}

/** Longest contiguous stretch of `song` (cyclic when it loops) found anywhere in the looping `user` chords. */
function longestSegment(user: readonly ChordToken[], song: readonly ChordToken[], songLoops: boolean, skeleton: boolean): { length: number; shift: number } | null {
  const max = Math.min(song.length, user.length);
  for (let length = max; length >= 2; length--) {
    // A two-chord move only counts when it is the whole section (e.g. a ii–V opening), with exact qualities.
    if (length < 3 && (length !== song.length || skeleton)) break;
    const starts = songLoops && length >= 3 ? song.length : song.length - length + 1;
    for (let from = 0; from < starts; from++) {
      const window = Array.from({ length }, (_, index) => song[(from + index) % song.length]!);
      for (let start = 0; start < user.length; start++) {
        const shift = alignAt(user, start, window, skeleton);
        if (shift !== null) return { length, shift };
      }
    }
  }
  return null;
}

/**
 * Relates one song section to the user's looping progression. Order and chord quality both matter;
 * a shared set of chords in another order does not match.
 */
export function matchProgression(user: readonly ChordToken[], song: readonly ChordToken[], songLoops: boolean, wholeOnly = false): ProgressionMatch | null {
  if (user.length === 0 || song.length === 0) return null;
  if (songLoops) {
    const whole = wholeLoop(user, song, false);
    if (whole) return { tier: whole.start === 0 ? 'exact' : 'rotation', length: song.length, approx: false, shift: whole.shift };
  }
  const userShort = collapse(user, true);
  const songShort = collapse(song, songLoops);
  if (songLoops) {
    for (const skeleton of [false, true]) {
      const whole = wholeLoop(userShort, songShort, skeleton);
      if (whole) return { tier: skeleton ? 'skeleton' : 'extended', length: songShort.length, approx: skeleton, shift: whole.shift };
    }
  }
  // Form-level facts (e.g. "a twelve-bar blues") do not pin down each bar, so only whole loops count.
  if (wholeOnly) return null;
  for (const skeleton of [false, true]) {
    const part = longestSegment(userShort, songShort, songLoops, skeleton);
    if (part) return { tier: 'segment', length: part.length, approx: skeleton, shift: part.shift };
  }
  return null;
}

export function tierRank(tier: MatchTier): number {
  return MATCH_TIERS.indexOf(tier);
}
