import { expect, test } from 'vitest';
import { JamMix, mixStems } from './mixdown';
import { decodeWav, measure } from './studioDsp';
import { stemGains } from './stems';
import { captureRange, type CaptureBatch } from './studio';

const track = (pcm: Float32Array<ArrayBuffer>, sampleRate = 8000) => ({
  length: pcm.length, sampleRate, getChannelData: () => pcm
});
const range = { from: 0.25, end: 0.75, speed: 1, phone: true };
const signal = new AbortController().signal;
const progress = () => {};

test('capture crops both lanes together and never doubles repeated render timestamps', () => {
  let send!: (batch: CaptureBatch) => void;
  const received: number[][] = [];
  captureRange({
    frameNow: () => 101,
    onCapture: fn => { send = fn; return () => {}; }
  }, (solo, frame, band) => received.push([frame, ...solo, ...band!]));
  const data = Float32Array.of(1, 2, 3);
  const band = Float32Array.of(4, 5, 6);
  for (const frame of [100, 100, 102]) send({ frame, data, band });
  expect(received).toEqual([[101, 2, 3, 5, 6], [103, 2, 3, 5, 6]]);
});

test('same-frame Jam mix spans trimmed batches, preserving solo and silence before the band starts', async () => {
  const mix = new JamMix();
  const solo = Float32Array.of(0.5, 0, -0.5);
  mix.append(solo, 127, Float32Array.of(0, 0, 0.5));
  mix.append(Float32Array.of(0, 0), 130, Float32Array.of(1, 0));
  const result = mix.finish(5, 48000);
  if (!(result instanceof Blob)) throw new Error(result);
  const { samples, sampleRate } = decodeWav(await result.arrayBuffer());
  expect(sampleRate).toBe(48000);
  expect(samples).toHaveLength(5);
  expect(samples[0]).toBeCloseTo(0.25, 4);
  expect(samples[2]).toBe(0);
  expect(samples[3]).toBeCloseTo(0.5, 4);
  expect([...solo]).toEqual([0.5, 0, -0.5]);
});

test('a bounded clock gap is marked and padded at the same frame on both lanes', async () => {
  const mix = new JamMix();
  const pulse = Float32Array.of(0.5);
  mix.append(pulse, 100, pulse);
  const gap = mix.padGap(2149, 48000);
  expect(gap).toEqual(new Float32Array(2048));
  mix.append(pulse, 2149, pulse);
  const result = mix.finish(2050, 48000);
  if (!(result instanceof Blob)) throw new Error(result);
  const { samples } = decodeWav(await result.arrayBuffer());
  expect(samples.subarray(1, 2049)).toEqual(gap);
  expect(samples[2049]).toBeCloseTo(0.5, 4);
  expect(mix.padded).toBe(true);
});

test('silent, incomplete or discontinuous accompaniment cannot be downloaded as a mix', () => {
  const mix = new JamMix();
  const zero = Float32Array.of(0);
  mix.append(zero, 0, zero);
  expect(mix.finish(1, 48000)).toBe('missing');
  mix.append(zero, 1, Float32Array.of(1));
  expect(mix.finish(3, 48000)).toBe('missing');
  mix.append(zero, 3, zero);
  expect(mix.finish(3, 48000)).toBe('missing');
});

test('stem gains and aligned transients survive cropping; short tracks end in silence', async () => {
  const a = new Float32Array(8000);
  const b = new Float32Array(3000);
  a[2100] = b[2100] = 0.5;
  a[5500] = 1;
  const gains = stemGains([
    { volume: 0.5, solo: true, muted: false }, { volume: 1, solo: true, muted: false },
    { volume: 1, solo: true, muted: true }, { volume: 1, solo: false, muted: false }
  ]);
  const mix = await mixStems([a, b, a, b].map(pcm => track(pcm)), gains, range, signal, progress);
  const { samples } = decodeWav(await mix.blob.arrayBuffer());
  expect(samples.length).toBe(4000);
  expect(samples[100]).toBeCloseTo(0.75, 4);
  expect(samples[3500]).toBeCloseTo(0.5, 4);
  expect(measure(samples).rms).toBeCloseTo(Math.sqrt(0.8125 / 4000), 5);
  expect(a[2100]).toBe(0.5);
});

test('invalid, muted, mismatched or oversized mixes fail before reading PCM', async () => {
  const source = { length: 20000000, sampleRate: 48000, getChannelData: (): never => { throw Error('unexpected read'); } };
  for (const gain of [NaN, -1, 0]) {
    await expect(mixStems([source], [gain], range, signal, progress)).rejects.toThrow(RangeError);
  }
  await expect(mixStems([source, { ...source, sampleRate: 22050 }], [1, 1], range, signal, progress)).rejects.toThrow(RangeError);
  await expect(mixStems([source], [1], { ...range, end: 400 }, signal, progress)).rejects.toThrow(/budget/);
});
