import type { JamChord } from '../theory/jam';
import { mod12 } from '../theory/neck';

/**
 * Pure backing-track patterns and timing. Everything here works on step numbers and seconds so it can be
 * tested without Web Audio; `jamPlayer.ts` turns the events into synthesized sound.
 *
 * Pattern strings have one character per step of a 4/4 bar:
 *   drums: `x` hit, `o` soft hit, `.` nothing
 *   bass:  `R` root, `3` third, `5` fifth, `6` sixth, `7` seventh (flat 7 if the chord has none), `8` octave,
 *          `a` chromatic approach to the next bar's root, `-` hold the previous note, `.` silence
 *   comp:  `x` chord hit, `-` hold, `.` silence (ignored by the arpeggio and pad comping styles)
 */
export const GROOVE_IDS = ['pop', 'rock', 'shuffle', 'funk', 'swing', 'gallop'] as const;
export type GrooveId = typeof GROOVE_IDS[number];
export const COMP_STYLES = ['strum', 'arpeggio', 'power', 'pad'] as const;
export type CompStyle = typeof COMP_STYLES[number];
export const JAM_PARTS = ['drums', 'bass', 'comp'] as const;
export type JamPart = typeof JAM_PARTS[number];
export const BEATS_PER_BAR = 4;
export const JAM_MIN_BPM = 40;
export const JAM_MAX_BPM = 220;

export interface Groove {
  id: GrooveId;
  /** 2 = straight eighths, 3 = triplets (shuffle/swing feel), 4 = sixteenths. */
  stepsPerBeat: 2 | 3 | 4;
  kick: string;
  snare: string;
  hat: string;
  cymbal: 'hat' | 'ride';
  bass: string;
  comp: string;
  defaultComp: CompStyle;
}

export const GROOVES: Record<GrooveId, Groove> = {
  pop: { id: 'pop', stepsPerBeat: 2, kick: 'x...x.x.', snare: '..x...x.', hat: 'xoxoxoxo', cymbal: 'hat', bass: 'R---R-5-', comp: 'x--x-x--', defaultComp: 'strum' },
  rock: { id: 'rock', stepsPerBeat: 2, kick: 'x..xx...', snare: '..x...x.', hat: 'xxxxxxxx', cymbal: 'hat', bass: 'RRRRRRRR', comp: 'x-x-x-x-', defaultComp: 'power' },
  // Shuffle: the swung eighths fall on the first and third triplet of each beat.
  shuffle: { id: 'shuffle', stepsPerBeat: 3, kick: 'x.....x.....', snare: '...x.....x..', hat: 'x.xx.xx.xx.x', cymbal: 'hat', bass: 'R.35.67.65.3', comp: '...x-....x-.', defaultComp: 'strum' },
  funk: { id: 'funk', stepsPerBeat: 4, kick: 'x.....x.x.....x.', snare: '....x..o.o..x..o', hat: 'xoxoxoxoxoxoxoxo', cymbal: 'hat', bass: 'R..R..8.R.5.7.R.', comp: '..x...x..x.x..x.', defaultComp: 'strum' },
  // Swing: ride "ding, ding-a, ding, ding-a", walking bass in quarters, Charleston comping.
  swing: { id: 'swing', stepsPerBeat: 3, kick: 'o.....o.....', snare: '........o...', hat: 'x..x.xx..x.x', cymbal: 'ride', bass: 'R--3--5--a--', comp: 'x-...x......', defaultComp: 'strum' },
  // Gallop: an eighth and two sixteenths on every beat.
  gallop: { id: 'gallop', stepsPerBeat: 4, kick: 'x.xxx.xxx.xxx.xx', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', cymbal: 'hat', bass: 'R.RRR.RRR.RRR.RR', comp: 'x.xxx.xxx.xxx.xx', defaultComp: 'power' }
};

export function isGrooveId(value: unknown): value is GrooveId {
  return typeof value === 'string' && (GROOVE_IDS as readonly string[]).includes(value);
}

export function isCompStyle(value: unknown): value is CompStyle {
  return typeof value === 'string' && (COMP_STYLES as readonly string[]).includes(value);
}

export function clampJamBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return JAM_MIN_BPM;
  return Math.min(JAM_MAX_BPM, Math.max(JAM_MIN_BPM, Math.round(bpm)));
}

export const stepsPerBar = (groove: Groove): number => groove.stepsPerBeat * BEATS_PER_BAR;
export const stepSeconds = (bpm: number, groove: Groove): number => 60 / clampJamBpm(bpm) / groove.stepsPerBeat;

export type DrumSound = 'kick' | 'snare' | 'hat' | 'ride' | 'click' | 'clickAccent';
export type JamEvent =
  | { part: 'drums'; sound: DrumSound; time: number; velocity: number }
  | { part: 'bass'; time: number; duration: number; midi: number; velocity: number }
  | { part: 'comp'; time: number; duration: number; midis: number[]; style: CompStyle; velocity: number };

export interface JamSetup {
  groove: Groove;
  chords: readonly JamChord[];
  comp: CompStyle;
  bpm: number;
}

/** Bass register: E1 (MIDI 28) up to D#2. */
export const bassMidi = (root: string | number, semitones = 0): number =>
  28 + mod12((typeof root === 'number' ? root : 0) - 4) + semitones;

function rootChroma(chord: JamChord): number {
  return chord.tones[0]?.chroma ?? 0;
}

/** Interval above the root for a bass pattern character, using the chord's own third/fifth/seventh when it has one. */
function bassInterval(char: string, chord: JamChord): number | null {
  const find = (lo: number, hi: number, fallback: number) => chord.semitones.find(value => value >= lo && value <= hi) ?? fallback;
  switch (char) {
    case 'R': return 0;
    case '3': return find(3, 4, 4);
    case '5': return find(6, 8, 7);
    case '6': return 9;
    case '7': return find(10, 11, 10);
    case '8': return 12;
    default: return null;
  }
}

/** Comping notes: power chords sit low (root, fifth, octave); other styles use a close voicing from C3. */
export function compMidis(chord: JamChord, style: CompStyle): number[] {
  const root = rootChroma(chord);
  if (style === 'power') {
    const low = 40 + mod12(root - 4);
    return [low, low + 7, low + 12];
  }
  const base = 48 + mod12(root);
  return chord.semitones.slice(0, 5).map(semitone => base + semitone);
}

/** Number of steps a note started at `index` lasts: itself plus any following `-` holds within the bar. */
function holdLength(pattern: string, index: number): number {
  let length = 1;
  while (pattern[index + length] === '-') length++;
  return length;
}

const velocityOf = (char: string | undefined): number => char === 'x' ? 1 : char === 'o' ? 0.45 : 0;

/**
 * Events for one absolute step (`step` ≥ 0 counts from the first bar after the count-in).
 * The progression loops forever: bar = floor(step / stepsPerBar) mod chord count.
 */
export function stepEvents(setup: JamSetup, step: number, time: number): JamEvent[] {
  const { groove, chords, comp } = setup;
  if (chords.length === 0) return [];
  const perBar = stepsPerBar(groove);
  const local = mod(step, perBar);
  const barIndex = Math.floor(step / perBar);
  const chord = chords[mod(barIndex, chords.length)];
  const next = chords[mod(barIndex + 1, chords.length)];
  if (!chord || !next) return [];
  const dur = stepSeconds(setup.bpm, groove);
  const events: JamEvent[] = [];
  const drum = (sound: DrumSound, pattern: string) => {
    const velocity = velocityOf(pattern[local]);
    if (velocity > 0) events.push({ part: 'drums', sound, time, velocity });
  };
  drum('kick', groove.kick);
  drum('snare', groove.snare);
  drum(groove.cymbal, groove.hat);

  const bassChar = groove.bass[local] ?? '.';
  const length = holdLength(groove.bass, local) * dur;
  if (bassChar === 'a') {
    events.push({ part: 'bass', time, duration: length * 0.9, midi: bassMidi(rootChroma(next)) - 1 + (bassMidi(rootChroma(next)) - 1 < 28 ? 12 : 0), velocity: 0.8 });
  } else {
    const interval = bassInterval(bassChar, chord);
    if (interval !== null) events.push({ part: 'bass', time, duration: length * 0.9, midi: bassMidi(rootChroma(chord), interval), velocity: local === 0 ? 1 : 0.8 });
  }

  const midis = compMidis(chord, comp);
  if (comp === 'pad') {
    if (local === 0) events.push({ part: 'comp', time, duration: perBar * dur * 0.98, midis, style: comp, velocity: 0.7 });
  } else if (comp === 'arpeggio') {
    // One chord tone per eighth (per triplet pair in 12/8 feels), up then down.
    const every = groove.stepsPerBeat === 3 ? 3 : groove.stepsPerBeat / 2;
    const offsetInBeat = local % groove.stepsPerBeat;
    const onGrid = groove.stepsPerBeat === 3 ? offsetInBeat === 0 || offsetInBeat === 2 : local % every === 0;
    if (onGrid) {
      const order = [...midis, ...midis.slice(1, -1).reverse()];
      const slot = groove.stepsPerBeat === 3 ? Math.floor(local / 3) * 2 + (offsetInBeat === 2 ? 1 : 0) : local / every;
      const midi = order[slot % order.length];
      if (midi !== undefined) events.push({ part: 'comp', time, duration: dur * (groove.stepsPerBeat === 3 ? 2 : every) * 1.6, midis: [midi + 12], style: comp, velocity: slot === 0 ? 0.85 : 0.65 });
    }
  } else if (groove.comp[local] === 'x') {
    events.push({ part: 'comp', time, duration: holdLength(groove.comp, local) * dur * 0.92, midis, style: comp, velocity: local === 0 ? 0.9 : 0.7 });
  }
  return events;
}

/** Count-in clicks before step 0: one per beat, accented on the first. `step` is negative. */
export function countInEvents(groove: Groove, step: number, time: number): JamEvent[] {
  const local = mod(step, stepsPerBar(groove));
  if (local % groove.stepsPerBeat !== 0) return [];
  return [{ part: 'drums', sound: local === 0 ? 'clickAccent' : 'click', time, velocity: 1 }];
}

export interface JamClock { step: number; time: number }

export function startJamClock(now: number, groove: Groove, countInBars = 1, delay = 0.1): JamClock {
  return { step: countInBars > 0 ? -countInBars * stepsPerBar(groove) : 0, time: now + delay };
}

/**
 * Look-ahead scheduling: returns every step that starts before `now + lookahead`. Steps missed while the
 * timer was stalled (throttled/background tab) are skipped instead of being played in a burst.
 */
export function advanceJamClock(clock: JamClock, now: number, lookahead: number, seconds: number): { clock: JamClock; steps: JamClock[] } {
  if (!(seconds > 0)) throw new RangeError('Step length must be positive');
  let { step, time } = clock;
  if (time < now - seconds) {
    const missed = Math.ceil((now - time) / seconds);
    step += missed;
    time += missed * seconds;
  }
  const steps: JamClock[] = [];
  while (time < now + lookahead) {
    steps.push({ step, time });
    step++;
    time += seconds;
  }
  return { clock: { step, time }, steps };
}

/** Bar shown to the player for a step; negative during the count-in. */
export function barOfStep(step: number, groove: Groove, bars: number): { bar: number; beat: number; countIn: boolean } {
  const perBar = stepsPerBar(groove);
  const beat = Math.floor(mod(step, perBar) / groove.stepsPerBeat);
  if (step < 0) return { bar: -1, beat, countIn: true };
  return { bar: mod(Math.floor(step / perBar), Math.max(1, bars)), beat, countIn: false };
}

function mod(value: number, by: number): number {
  return ((value % by) + by) % by;
}
