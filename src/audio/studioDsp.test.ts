import { describe, expect, it } from 'vitest';
import { concatChunks, decodeWav, driveCurve, driveGain, encodeWav, formatSeconds, loopPhase, measure, mixLayers, overdubInto, toDb, toneCutoff, waveformPeaks } from './studioDsp';

describe('studio DSP', () => {
  it('reads back its own WAV for library playback and rejects other formats', () => {
    const source = new Float32Array([0, 0.5, -0.5, 1, -1]);
    const { samples, sampleRate } = decodeWav(encodeWav(source, 44100));
    expect(sampleRate).toBe(44100);
    expect(samples.length).toBe(5);
    source.forEach((value, index) => expect(samples[index]).toBeCloseTo(value, 3));
    expect(() => decodeWav(new ArrayBuffer(10))).toThrow(RangeError);
  });

  it('builds waveform peaks per bucket from real samples', () => {
    const samples = new Float32Array(100);
    samples[10] = -0.8;
    samples[90] = 0.3;
    const peaks = waveformPeaks(samples, 4);
    expect(peaks).toEqual([0.8, 0, 0, 0.3]);
    expect(waveformPeaks(new Float32Array(), 4)).toEqual([]);
  });

  it('measures peak/RMS and converts to dBFS with a floor', () => {
    const { peak, rms } = measure(new Float32Array([0.5, -1, 0.5, 0]));
    expect(peak).toBe(1);
    expect(rms).toBeCloseTo(Math.sqrt(1.5 / 4));
    expect(toDb(1)).toBe(0);
    expect(toDb(0.5)).toBeCloseTo(-6.02, 2);
    expect(toDb(0)).toBe(-90);
    expect(measure(new Float32Array()).rms).toBe(0);
  });

  it('saturates with drive and darkens with tone', () => {
    const curve = driveCurve(101);
    expect(curve[0]).toBeCloseTo(-1);
    expect(curve[50]).toBeCloseTo(0);
    expect(curve[100]).toBeCloseTo(1);
    expect(curve[75]!).toBeGreaterThan(0.5);
    expect(driveGain(0)).toBe(1);
    expect(driveGain(10)).toBeCloseTo(63.1, 1);
    expect(() => driveGain(11)).toThrow(RangeError);
    expect(toneCutoff(0)).toBe(1200);
    expect(toneCutoff(10)).toBeCloseTo(7200);
  });

  it('encodes clamped 16-bit mono WAV', () => {
    const wav = new DataView(encodeWav(new Float32Array([0, 1, -1, 2]), 48000));
    const text = (offset: number) => String.fromCharCode(...Array.from({ length: 4 }, (_, i) => wav.getUint8(offset + i)));
    expect([text(0), text(8), text(36)]).toEqual(['RIFF', 'WAVE', 'data']);
    expect(wav.byteLength).toBe(52);
    expect(wav.getUint32(24, true)).toBe(48000);
    expect(wav.getUint32(40, true)).toBe(8);
    expect([0, 1, 2, 3].map(i => wav.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767]);
    expect(() => encodeWav(new Float32Array(1), 0)).toThrow(RangeError);
  });

  it('concatenates capture batches', () => {
    expect(Array.from(concatChunks([new Float32Array([1]), new Float32Array([2, 3])]))).toEqual([1, 2, 3]);
  });

  it('aligns overdubs to the loop with latency compensation and wraps', () => {
    expect(loopPhase(1000, 1000, 0, 400)).toBe(0);
    expect(loopPhase(1500, 1000, 0, 400)).toBe(100);
    expect(loopPhase(1050, 1000, 100, 400)).toBe(350);
    const layer = new Float32Array(4);
    overdubInto(layer, new Float32Array([1, 1, 1]), 2);
    overdubInto(layer, new Float32Array([0.5]), 0);
    expect(Array.from(layer)).toEqual([1.5, 0, 1, 1]);
    expect(() => overdubInto(layer, new Float32Array(1), 4)).toThrow(RangeError);
    expect(Array.from(mixLayers([new Float32Array([1, 0]), new Float32Array([0.5, 0.5])], 2))).toEqual([1.5, 0.5]);
    expect(() => mixLayers([new Float32Array(3)], 2)).toThrow(RangeError);
  });

  it('formats durations', () => {
    expect(formatSeconds(0)).toBe('0:00.0');
    expect(formatSeconds(65.25)).toBe('1:05.3');
  });
});
