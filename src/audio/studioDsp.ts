/** Pure helpers for the Studio: no DOM or Web Audio, so they are unit-tested directly. */

/** Takes and loop passes stop automatically after this long to bound memory (mono float32 ≈ 35 MB at 48 kHz). */
export const MAX_TAKE_SECONDS = 180;
export const MIN_LOOP_SECONDS = 0.25;
export const DB_FLOOR = -90;

export interface Meter { peak: number; rms: number }

export function measure(samples: Float32Array): Meter {
  let peak = 0;
  let sum = 0;
  for (const value of samples) {
    const magnitude = Math.abs(value);
    if (magnitude > peak) peak = magnitude;
    sum += value * value;
  }
  return { peak, rms: samples.length ? Math.sqrt(sum / samples.length) : 0 };
}

export function toDb(value: number): number {
  if (!(value > 0)) return DB_FLOOR;
  return Math.max(DB_FLOOR, 20 * Math.log10(value));
}

export const dbToGain = (db: number): number => 10 ** (db / 20);

/** Drive 0–10 maps to 0–36 dB of pre-gain into the saturator. */
export function driveGain(drive: number): number {
  if (!Number.isFinite(drive) || drive < 0 || drive > 10) throw new RangeError('Drive must be 0–10');
  return dbToGain(drive * 3.6);
}

/** Symmetric tanh saturation curve for a WaveShaperNode; inputs beyond ±1 clamp to the curve ends. */
export function driveCurve(size = 2048): Float32Array {
  if (!Number.isInteger(size) || size < 3) throw new RangeError('Curve size must be an integer ≥ 3');
  const curve = new Float32Array(size);
  const norm = Math.tanh(2.5);
  for (let index = 0; index < size; index++) {
    const x = (index / (size - 1)) * 2 - 1;
    curve[index] = Math.tanh(2.5 * x) / norm;
  }
  return curve;
}

/** Tone 0–10 sets the speaker-style low-pass cutoff (1.2–7.2 kHz). */
export function toneCutoff(tone: number): number {
  if (!Number.isFinite(tone) || tone < 0 || tone > 10) throw new RangeError('Tone must be 0–10');
  return 1200 * 6 ** (tone / 10);
}

export function concatChunks(chunks: readonly Float32Array[]): Float32Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** 16-bit PCM mono WAV; samples are clamped to ±1. */
export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  new Uint8Array(buffer).set(new Uint8Array(wavHeader(samples.length, sampleRate)));
  writePcm(new DataView(buffer, 44), samples);
  return buffer;
}

export function wavHeader(frames: number, sampleRate: number): ArrayBuffer {
  if (!Number.isInteger(sampleRate) || sampleRate < 3000 || sampleRate > 768000) throw new RangeError('Invalid sample rate');
  if (!Number.isSafeInteger(frames) || frames < 0 || frames * 2 > 0xffffffff - 36) throw new RangeError('Invalid WAV length');
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); };
  text(0, 'RIFF');
  view.setUint32(4, 36 + frames * 2, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * 2, true);
  return buffer;
}

export function writePcm(view: DataView, samples: Float32Array): void {
  for (let index = 0; index < samples.length; index++) {
    const value = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(index * 2, value < 0 ? Math.round(value * 0x8000) : Math.round(value * 0x7fff), true);
  }
}

/** Reads back a WAV written by `encodeWav` (16-bit PCM mono); anything else is rejected, not guessed. */
export function decodeWav(buffer: ArrayBuffer): { samples: Float32Array; sampleRate: number } {
  const view = new DataView(buffer);
  const text = (offset: number) => String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
  if (buffer.byteLength < 44 || text(0) !== 'RIFF' || text(8) !== 'WAVE' || text(12) !== 'fmt ' || text(36) !== 'data') throw new RangeError('Not a GT Trainer WAV');
  if (view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16) throw new RangeError('Only 16-bit PCM mono WAV is supported');
  const sampleRate = view.getUint32(24, true);
  const count = Math.min(view.getUint32(40, true), buffer.byteLength - 44) >> 1;
  const samples = new Float32Array(count);
  for (let index = 0; index < count; index++) {
    const value = view.getInt16(44 + index * 2, true);
    samples[index] = value < 0 ? value / 0x8000 : value / 0x7fff;
  }
  return { samples, sampleRate };
}

/** Peak magnitude per bucket (0–1), for a small waveform drawn from the real recording. */
export function waveformPeaks(samples: Float32Array, buckets = 48): number[] {
  if (!Number.isInteger(buckets) || buckets < 1) throw new RangeError('Buckets must be a positive integer');
  if (samples.length === 0) return [];
  const size = samples.length / buckets;
  return Array.from({ length: buckets }, (_, bucket) => {
    let peak = 0;
    const end = Math.min(samples.length, Math.round((bucket + 1) * size));
    for (let index = Math.round(bucket * size); index < end; index++) peak = Math.max(peak, Math.abs(samples[index] ?? 0));
    return Math.round(Math.min(1, peak) * 1000) / 1000;
  });
}

/**
 * Loop sample that was sounding when the player produced input captured at `frame`:
 * the capture is late by the round-trip (output + input) latency.
 */
export function loopPhase(frame: number, loopStartFrame: number, latencyFrames: number, length: number): number {
  if (!Number.isInteger(length) || length <= 0) throw new RangeError('Loop length must be a positive integer');
  const offset = Math.round(frame - latencyFrames - loopStartFrame);
  return ((offset % length) + length) % length;
}

/** Adds a captured batch into an overdub layer starting at `phase`, wrapping around the loop end. */
export function overdubInto(layer: Float32Array, chunk: Float32Array, phase: number): void {
  if (!Number.isInteger(phase) || phase < 0 || phase >= layer.length) throw new RangeError('Phase out of range');
  let position = phase;
  for (const value of chunk) {
    layer[position] = (layer[position] ?? 0) + value;
    position = position + 1 === layer.length ? 0 : position + 1;
  }
}

export function mixLayers(layers: readonly Float32Array[], length: number): Float32Array {
  const out = new Float32Array(length);
  for (const layer of layers) {
    if (layer.length !== length) throw new RangeError('Layer length mismatch');
    for (let index = 0; index < length; index++) out[index] = (out[index] ?? 0) + (layer[index] ?? 0);
  }
  return out;
}

export function formatSeconds(seconds: number): string {
  const whole = Math.max(0, seconds);
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${(whole - minutes * 60).toFixed(1).padStart(4, '0')}`;
}
