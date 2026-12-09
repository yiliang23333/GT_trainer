/**
 * Pluck/strum attack estimation. The pitch tracker only reports a note after it has held
 * steady for ~150 ms, so its start time is late by design; the attack is instead found as a
 * jump in low-band energy inside the raw analysis buffer. The band is low-passed so the
 * metronome clicks (≥ 1650 Hz) barely register. Times are on the same performance clock as
 * the analysis frames and do not include the (unknown, uncalibrated) input latency.
 */
export interface AttackOptions {
  /** Samples per energy block. */
  blockSize: number;
  /** A block this many times louder than the blocks before it is an attack. */
  ratio: number;
  /** Low-band RMS below this is ignored. */
  gate: number;
  cutoffHz: number;
  /** Number of earlier blocks averaged as the reference level. */
  history: number;
  /**
   * The level must stay up over this many following blocks. A metronome click dies within
   * ~20 ms while a plucked string rings, so this rejects clicks that leak through the filter.
   */
  sustainBlocks: number;
}

export const DEFAULT_ATTACK: AttackOptions = { blockSize: 256, ratio: 3, gate: 0.004, cutoffHz: 900, history: 3, sustainBlocks: 6 };

/** Two cascaded RBJ low-pass biquads (Q = 0.707), i.e. a 4th-order low-pass. */
export function lowPass(samples: ArrayLike<number>, sampleRate: number, cutoffHz: number): Float32Array {
  if (!(sampleRate > 0) || !(cutoffHz > 0) || cutoffHz >= sampleRate / 2) throw new RangeError('Invalid filter settings');
  const w0 = 2 * Math.PI * cutoffHz / sampleRate;
  const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w0);
  const a0 = 1 + alpha;
  const b0 = (1 - cos) / 2 / a0;
  const b1 = (1 - cos) / a0;
  const b2 = b0;
  const a1 = -2 * cos / a0;
  const a2 = (1 - alpha) / a0;
  let input = Float32Array.from(samples);
  for (let stage = 0; stage < 2; stage++) {
    const output = new Float32Array(input.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let index = 0; index < input.length; index++) {
      const x = input[index] ?? 0;
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      output[index] = y;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
    }
    input = output;
  }
  return input;
}

export function blockRms(samples: ArrayLike<number>, blockSize: number): number[] {
  const blocks: number[] = [];
  for (let start = 0; start + blockSize <= samples.length; start += blockSize) {
    let sum = 0;
    for (let index = start; index < start + blockSize; index++) {
      const value = samples[index] ?? 0;
      sum += value * value;
    }
    blocks.push(Math.sqrt(sum / blockSize));
  }
  return blocks;
}

/**
 * Milliseconds before the end of the buffer at which the latest attack starts, or null.
 * The first block is skipped because the filter starts from rest at every buffer.
 */
export function findAttack(samples: ArrayLike<number>, sampleRate: number, options: AttackOptions = DEFAULT_ATTACK): number | null {
  const blocks = blockRms(lowPass(samples, sampleRate, options.cutoffHz), options.blockSize);
  let found: number | null = null;
  let previousHit = -Infinity;
  for (let index = 1 + options.history; index + options.sustainBlocks < blocks.length; index++) {
    const level = blocks[index] ?? 0;
    if (level < options.gate) continue;
    let reference = 0;
    for (let back = 1; back <= options.history; back++) reference += blocks[index - back] ?? 0;
    reference /= options.history;
    if (level < reference * options.ratio) continue;
    let tail = 0;
    for (let ahead = 3; ahead <= options.sustainBlocks; ahead++) tail += blocks[index + ahead] ?? 0;
    tail /= options.sustainBlocks - 2;
    if (tail < Math.max(options.gate, reference * options.ratio / 2)) continue;
    // Consecutive hits belong to one rising attack; keep where it began.
    if (index - previousHit > options.history) found = index;
    previousHit = index;
  }
  if (found === null) return null;
  return (samples.length - found * options.blockSize) / sampleRate * 1000;
}

/** Recent attacks on the performance clock. Overlapping buffers see the same attack; those are merged. */
export interface AttackLog { times: number[] }
export const MERGE_MS = 60;
const KEEP_MS = 3000;

export function logAttack(log: AttackLog, frameTime: number, agoMs: number | null): AttackLog {
  const kept = log.times.filter(time => time > frameTime - KEEP_MS);
  if (agoMs === null) return kept.length === log.times.length ? log : { times: kept };
  const at = frameTime - agoMs;
  if (kept.some(time => Math.abs(time - at) < MERGE_MS)) return kept.length === log.times.length ? log : { times: kept };
  return { times: [...kept, at] };
}

/**
 * The attack that started a note whose pitch first held at `pitchStart`: the latest attack
 * shortly before it. Null when none was seen (timing is then reported as unknown, never guessed).
 */
export function attackFor(log: AttackLog, pitchStart: number, lookbackMs = 400): number | null {
  const candidates = log.times.filter(time => time <= pitchStart + 20 && time >= pitchStart - lookbackMs);
  return candidates.length ? Math.max(...candidates) : null;
}
