import { describe, expect, it } from 'vitest';
import { compParams, pedalCurve, pedalGainDb, reverbImpulse, safeFeedback } from './fx';

describe('effects mappings', () => {
  it('compressor squeezes harder with more sustain and makes up the lost level', () => {
    const light = compParams(0, 0);
    const heavy = compParams(10, 0);
    expect(heavy.threshold).toBeLessThan(light.threshold);
    expect(heavy.ratio).toBeGreaterThan(light.ratio);
    expect(heavy.makeupDb).toBeGreaterThan(light.makeupDb);
    expect(compParams(5, -6).makeupDb).toBeCloseTo(compParams(5, 0).makeupDb - 6);
  });

  it('pedal curves are bounded, monotonic and distortion drives harder than overdrive', () => {
    for (const type of ['overdrive', 'distortion'] as const) {
      const curve = pedalCurve(type, 1025);
      expect(curve[512]).toBeCloseTo(0, 6);
      for (let i = 1; i < curve.length; i++) expect(curve[i]!).toBeGreaterThanOrEqual(curve[i - 1]!);
      expect(Math.max(...curve)).toBeLessThanOrEqual(1);
      expect(Math.min(...curve)).toBeGreaterThanOrEqual(-1);
    }
    // Overdrive is asymmetric (even harmonics); distortion is symmetric hard clipping.
    const od = pedalCurve('overdrive', 1025);
    expect(Math.abs(od[256]!)).not.toBeCloseTo(Math.abs(od[768]!), 2);
    expect(pedalGainDb('distortion', 5)).toBeGreaterThan(pedalGainDb('overdrive', 5));
  });

  it('delay feedback can never reach self-oscillation', () => {
    expect(safeFeedback(2)).toBe(0.85);
    expect(safeFeedback(-1)).toBe(0);
    expect(safeFeedback(Number.NaN)).toBe(0);
    expect(safeFeedback(0.4)).toBe(0.4);
  });

  it('reverb impulse is deterministic, stereo-decorrelated and decays by about 60 dB', () => {
    const [left, right] = reverbImpulse(8000, 2);
    expect(left.length).toBe(16000);
    expect(reverbImpulse(8000, 2)[0]).toEqual(left);
    expect(left).not.toEqual(right);
    const rms = (data: Float32Array, from: number, to: number) => Math.sqrt(data.subarray(from, to).reduce((sum, v) => sum + v * v, 0) / (to - from));
    const head = rms(left, 100, 900);
    const tail = rms(left, 15000, 16000);
    expect(20 * Math.log10(tail / head)).toBeLessThan(-45);
    expect(reverbImpulse(8000, 99)[0].length).toBe(32000);
  });
});