export const MIN_BPM = 30;
export const MAX_BPM = 240;

export type Signature = '2/4' | '3/4' | '4/4' | '6/8';
export const SIGNATURES: readonly Signature[] = ['2/4', '3/4', '4/4', '6/8'];
/** Pulses per bar. In 6/8 the BPM counts eighth notes, with a secondary accent on pulse 4. */
const PULSES: Record<Signature, number> = { '2/4': 2, '3/4': 3, '4/4': 4, '6/8': 6 };
const SECONDARY: Record<Signature, number[]> = { '2/4': [], '3/4': [], '4/4': [], '6/8': [3] };

export type Accent = 'strong' | 'medium' | 'weak';
export interface MeterConfig { bpm: number; signature: Signature; accent: boolean }
/** One scheduled click. `time` is in the scheduler's clock (AudioContext seconds). */
export interface Beat { index: number; pulse: number; accent: Accent; time: number }
export interface ClockState { nextTime: number; index: number }

export function clampBpm(bpm: number): number {
  if (!Number.isFinite(bpm)) return MIN_BPM;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(bpm)));
}

export function pulsesPerBar(signature: Signature): number {
  return PULSES[signature];
}

export function beatSeconds(bpm: number): number {
  return 60 / clampBpm(bpm);
}

export function accentFor(pulse: number, config: MeterConfig): Accent {
  if (!config.accent) return 'weak';
  if (pulse === 0) return 'strong';
  return SECONDARY[config.signature].includes(pulse) ? 'medium' : 'weak';
}

export function startClock(now: number, delay = 0.05): ClockState {
  return { nextTime: now + delay, index: 0 };
}

/**
 * Look-ahead scheduling: returns every beat that falls before `now + lookahead` so the
 * caller can schedule them on the audio clock. A stalled timer (e.g. a throttled tab)
 * skips missed beats instead of firing them in a burst.
 */
export function scheduleBeats(state: ClockState, now: number, lookahead: number, config: MeterConfig): { state: ClockState; beats: Beat[] } {
  const step = beatSeconds(config.bpm);
  const pulses = pulsesPerBar(config.signature);
  let { nextTime, index } = state;
  if (nextTime < now - step) {
    const missed = Math.ceil((now - nextTime) / step);
    nextTime += missed * step;
    index += missed;
  }
  const beats: Beat[] = [];
  while (nextTime < now + lookahead) {
    const pulse = index % pulses;
    beats.push({ index, pulse, accent: accentFor(pulse, config), time: nextTime });
    nextTime += step;
    index++;
  }
  return { state: { nextTime, index }, beats };
}

/** Tap tempo: averages the last few intervals; a pause longer than `resetMs` starts over. */
export function tapTempo(taps: readonly number[], now: number, resetMs = 2000, keep = 5): { taps: number[]; bpm: number | null } {
  const last = taps[taps.length - 1];
  const next = last !== undefined && now - last <= resetMs && now > last ? [...taps, now].slice(-keep) : [now];
  if (next.length < 2) return { taps: next, bpm: null };
  const first = next[0] ?? now;
  const average = (now - first) / (next.length - 1);
  return { taps: next, bpm: clampBpm(60000 / average) };
}

export interface MaskOptions { beforeMs: number; afterMs: number }
/**
 * The click reaches the microphone after output latency and then stays inside the
 * analysis window (≈85 ms at 4096 samples / 48 kHz) plus its own decay, so frames in
 * this window around each audible beat are skipped by pitch detection.
 */
export const DEFAULT_MASK: MaskOptions = { beforeMs: 15, afterMs: 170 };

/** `beatTimes` are performance-clock times when each click is heard. */
export function maskedByBeat(time: number, beatTimes: readonly number[], options: MaskOptions = DEFAULT_MASK): boolean {
  return beatTimes.some(beat => time >= beat - options.beforeMs && time <= beat + options.afterMs);
}
