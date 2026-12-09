import { frequencyToMidi } from './pitch';

/**
 * Pitch-class profile (chroma) of a strummed chord from one analysis buffer: spectral peaks
 * between 75 Hz and 1.5 kHz are mapped to the nearest semitone. Partials more than 35 cents
 * from a semitone (noise, inharmonic hiss) are dropped. Returned vector sums to 1, or is all
 * zero when no usable peak was found.
 */
export const CHROMA_MIN_HZ = 75;
export const CHROMA_MAX_HZ = 1500;

export function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  if (n !== im.length || n === 0 || (n & (n - 1)) !== 0) throw new RangeError('FFT size must be a power of two');
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j] ?? 0, re[i] ?? 0];
      [im[i], im[j]] = [im[j] ?? 0, im[i] ?? 0];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = -2 * Math.PI / size;
    const wr = Math.cos(angle), wi = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let cr = 1, ci = 0;
      for (let k = 0; k < size / 2; k++) {
        const a = start + k, b = a + size / 2;
        const br = (re[b] ?? 0) * cr - (im[b] ?? 0) * ci;
        const bi = (re[b] ?? 0) * ci + (im[b] ?? 0) * cr;
        re[b] = (re[a] ?? 0) - br; im[b] = (im[a] ?? 0) - bi;
        re[a] = (re[a] ?? 0) + br; im[a] = (im[a] ?? 0) + bi;
        const next = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = next;
      }
    }
  }
}

export interface ChromaFrame { chroma: number[]; peaks: number }

export function chromaFromSamples(samples: ArrayLike<number>, sampleRate: number): ChromaFrame {
  const n = samples.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let index = 0; index < n; index++) re[index] = (samples[index] ?? 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * index / (n - 1)));
  fft(re, im);
  const half = n / 2;
  const magnitude = new Float64Array(half);
  for (let bin = 0; bin < half; bin++) magnitude[bin] = Math.hypot(re[bin] ?? 0, im[bin] ?? 0);
  const binHz = sampleRate / n;
  const low = Math.max(2, Math.floor(CHROMA_MIN_HZ / binHz));
  const high = Math.min(half - 2, Math.ceil(CHROMA_MAX_HZ / binHz));
  let loudest = 0;
  for (let bin = low; bin <= high; bin++) loudest = Math.max(loudest, magnitude[bin] ?? 0);
  const chroma = new Array<number>(12).fill(0);
  let peaks = 0;
  if (loudest <= 0) return { chroma, peaks };
  for (let bin = low; bin <= high; bin++) {
    const value = magnitude[bin] ?? 0;
    if (value < loudest * 0.05 || value < (magnitude[bin - 1] ?? 0) || value < (magnitude[bin + 1] ?? 0)) continue;
    // Parabolic interpolation on log magnitude for a sub-bin frequency estimate.
    const a = Math.log((magnitude[bin - 1] ?? 0) + 1e-12), b = Math.log(value + 1e-12), c = Math.log((magnitude[bin + 1] ?? 0) + 1e-12);
    const denominator = a - 2 * b + c;
    const shift = denominator === 0 ? 0 : 0.5 * (a - c) / denominator;
    const exact = frequencyToMidi((bin + shift) * binHz);
    const midi = Math.round(exact);
    if (Math.abs(exact - midi) > 0.35) continue;
    chroma[((midi % 12) + 12) % 12]! += Math.sqrt(value / loudest);
    peaks++;
  }
  return { chroma: normalize(chroma), peaks };
}

function normalize(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  return total > 0 ? values.map(value => value / total) : values.map(() => 0);
}

/** Adds chroma frames together (then normalizes) so one strum is judged on several buffers. */
export function averageChroma(frames: readonly number[][]): number[] {
  const sum = new Array<number>(12).fill(0);
  for (const frame of frames) frame.forEach((value, index) => { sum[index]! += value; });
  return normalize(sum);
}

/**
 * Expected chroma for a set of pitch classes, including the first harmonics a guitar string
 * adds (octave, octave + fifth, two octaves) with decaying weight.
 */
export function chordTemplate(pitchClasses: readonly number[], decay = 0.6): number[] {
  const template = new Array<number>(12).fill(0);
  const harmonicSemitones = [0, 12, 19, 24];
  for (const pc of pitchClasses) {
    harmonicSemitones.forEach((offset, index) => { template[(pc + offset) % 12]! += decay ** index; });
  }
  return normalize(template);
}

export function cosine(a: readonly number[], b: readonly number[]): number {
  let dot = 0, na = 0, nb = 0;
  for (let index = 0; index < 12; index++) {
    const x = a[index] ?? 0, y = b[index] ?? 0;
    dot += x * y; na += x * x; nb += y * y;
  }
  return na === 0 || nb === 0 ? 0 : dot / Math.sqrt(na * nb);
}
