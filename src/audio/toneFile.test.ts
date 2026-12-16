import { expect, test } from 'vitest';
import { addCustomPreset, CLASSIC_ROCK } from './ampPresets';
import { cabinetKernel, readIR } from './cabinetIR';
import { encodeWav } from './studioDsp';
import { readTone, toneFile } from './toneFile';

const wav = () => encodeWav(Float32Array.of(1, 0, -1, 0), 48000);

test('portable tones retain switches, order, inactive IR and every setting, not global audio settings', () => {
  const amp = { ...CLASSIC_ROCK, ir: { ...readIR(wav()), on: false }, gate: { on: true, threshold: -65 } };
  const file = toneFile('Glass', amp);
  expect(readTone(JSON.stringify(file))).toEqual({ name: 'Glass', amp });
  for (const invalid of [{ version: 2 }, { order: [...file.order].reverse() }, { input: 'device' },
    { amp: { ...amp, drive: 11 } }, { amp: { ...amp, delay: { ...amp.delay, feedback: 1 } } },
    { amp: { ...amp, ir: { ...amp.ir, pcm: '!!!' } } }, { amp: { ...amp, gate: undefined } }]) {
    expect(() => readTone(JSON.stringify({ ...file, ...invalid }))).toThrow();
  }
  const preset = { ...amp, enabled: true };
  const list = addCustomPreset([], ' Glass ', preset, 1)!;
  expect(addCustomPreset(list, 'glass', preset, 2)).toBeNull();
  expect(addCustomPreset(list, 'Warm', preset, 1)![1]!.id).not.toBe(list[0]!.id);
});

test('resampled IR preserves tap timing and limits peak gain even with multiple full-scale taps', () => {
  const kernel = cabinetKernel(readIR(wav()), 96000);
  expect(kernel).toHaveLength(8);
  expect(kernel[0]).toBeCloseTo(0.5, 4);
  expect(kernel[4]).toBeCloseTo(-0.5, 4);
  expect(kernel.reduce((sum, x) => sum + Math.abs(x), 0)).toBeLessThanOrEqual(1.000001);
});

test('reads signed 24-bit PCM and skips ancillary chunks', () => {
  const raw = new Uint8Array(60);
  raw.set(new Uint8Array(wav(), 0, 36));
  raw.set(new TextEncoder().encode('JUNK'), 36);
  raw.set(new TextEncoder().encode('data'), 46);
  const view = new DataView(raw.buffer);
  view.setUint32(4, 52, true);
  view.setUint32(28, 144000, true);
  view.setUint16(32, 3, true);
  view.setUint16(34, 24, true);
  view.setUint32(40, 2, true);
  view.setUint32(50, 6, true);
  raw.set([0, 0, 32, 0, 0, 192], 54);
  expect([...cabinetKernel(readIR(raw.buffer), 48000)]).toEqual([0.25, -0.5]);
});

test('rejects stereo, unsupported rates, floats, damaged sizes, silence and long bounces', () => {
  for (const [offset, value] of [[22, 2], [24, 8000], [20, 3], [40, 77], [34, 8]] as const) {
    const file = wav();
    new DataView(file).setUint16(offset, value, true);
    expect(() => readIR(file)).toThrow();
  }
  for (const length of [9601, 48000]) expect(() => readIR(encodeWav(new Float32Array(length).fill(1), 48000))).toThrow();
  expect(() => readIR(encodeWav(new Float32Array(24), 48000))).toThrow();
});
