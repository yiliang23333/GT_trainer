import { describe, expect, it } from 'vitest';
import { createPitchAnalyzer, describePitch, levelFromRms, midiToFrequency, rms, tunerReading } from './pitch';
import { createTracker, trackFrame, rearmTracker, type Detection } from './tracker';
import type { Frame } from './pitch';

const RATE = 48000;
const SIZE = 4096;

function tone(frequency: number, harmonics: number[] = [1], amplitude = 0.3, cents = 0): Float32Array {
  const f = frequency * 2 ** (cents / 1200);
  return Float32Array.from({ length: SIZE }, (_, n) =>
    amplitude * harmonics.reduce((sum, weight, index) => sum + weight * Math.sin(2 * Math.PI * f * (index + 1) * n / RATE), 0)
  );
}

describe('pitch detection with pitchy', () => {
  const analyze = createPitchAnalyzer(SIZE);
  it('finds sine and harmonic-rich guitar-like tones, including low E with a loud 2nd harmonic', () => {
    for (const [midi, harmonics] of [[40, [0.6, 1, 0.5, 0.3]], [45, [1]], [57, [1, 0.7, 0.5, 0.3, 0.2]], [64, [1, 0.4]], [76, [1, 0.5]]] as const) {
      const frame = analyze(tone(midiToFrequency(midi), [...harmonics]), RATE, 0);
      expect(frame.clarity).toBeGreaterThan(0.9);
      expect(describePitch(frame.frequency!).midi).toBe(midi);
      expect(Math.abs(describePitch(frame.frequency!).cents)).toBeLessThanOrEqual(3);
    }
  });
  it('reports low level and no trusted pitch for silence and noise', () => {
    const silent = analyze(new Float32Array(SIZE), RATE, 0);
    expect(silent.rms).toBe(0);
    expect(silent.frequency === null || silent.clarity < 0.9).toBe(true);
    let seed = 1;
    const noise = Float32Array.from({ length: SIZE }, () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 0.2; });
    const frame = analyze(noise, RATE, 0);
    expect(frame.frequency === null || frame.clarity < 0.9).toBe(true);
  });
});

describe('tuner math', () => {
  it('names notes with octave and cents, and picks the nearest standard-tuning string', () => {
    expect(describePitch(440)).toMatchObject({ note: 'A', octave: 4, midi: 69, cents: 0 });
    expect(describePitch(midiToFrequency(61))).toMatchObject({ note: 'C#', octave: 4 });
    const flatLowE = tunerReading(midiToFrequency(40) * 2 ** (-20 / 1200));
    expect(flatLowE).toMatchObject({ string: 6, stringCents: -20, inTune: false, note: 'E', octave: 2 });
    expect(tunerReading(midiToFrequency(59) * 2 ** (4 / 1200))).toMatchObject({ string: 2, stringCents: 4, inTune: true });
    expect(tunerReading(midiToFrequency(52))).toMatchObject({ string: 4, stringCents: 200 });
    expect(() => describePitch(0)).toThrow(RangeError);
  });
  it('maps RMS to a 0–1 meter over −60…0 dBFS', () => {
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(1)).toBe(1);
    expect(levelFromRms(0.001)).toBeCloseTo(0);
    expect(rms(tone(440, [1], 1))).toBeCloseTo(Math.SQRT1_2, 2);
  });
});

function run(frames: Frame[], state = createTracker()) {
  const detections: Detection[] = [];
  const signals: string[] = [];
  for (const frame of frames) {
    const result = trackFrame(state, frame);
    state = result.state;
    signals.push(state.signal);
    if (result.detection) detections.push(result.detection);
  }
  return { state, detections, signals };
}
const quiet = (time: number): Frame => ({ time, rms: 0.001, frequency: null, clarity: 0 });
const note = (time: number, midi: number, rmsValue = 0.05, clarity = 0.97, cents = 0): Frame => ({ time, rms: rmsValue, frequency: midiToFrequency(midi + cents / 100), clarity });
const span = (from: number, to: number, make: (time: number) => Frame) => Array.from({ length: Math.floor((to - from) / 16) + 1 }, (_, index) => make(from + index * 16));

describe('stable note tracker', () => {
  it('judges once after the note holds steady, ignoring a short transient on another pitch', () => {
    const { detections } = run([...span(0, 80, quiet), note(96, 52, 0.2, 0.92), ...span(112, 400, time => note(time, 57, 0.15, 0.96, 6))]);
    expect(detections).toHaveLength(1);
    expect(detections[0]).toMatchObject({ midi: 57, note: 'A', octave: 3, cents: 6, clarity: 0.96 });
    expect(detections[0]!.durationMs).toBeGreaterThanOrEqual(150);
  });
  it('keeps silence, low clarity and off-pitch frames distinct and never judges them', () => {
    const { detections, signals } = run([...span(0, 80, quiet), ...span(96, 400, time => note(time, 57, 0.05, 0.6)), ...span(416, 700, time => note(time, 57, 0.05, 0.97, 49))]);
    expect(detections).toHaveLength(0);
    expect(signals).toContain('silent');
    expect(signals).toContain('unclear');
  });
  it('does not let a ringing note answer the next question until it is plucked again', () => {
    const first = run([...span(0, 80, quiet), ...span(96, 300, time => note(time, 57))]);
    expect(first.detections).toHaveLength(1);
    const ringing = run(span(316, 700, time => note(time, 57, 0.04)), rearmTracker(first.state));
    expect(ringing.detections).toHaveLength(0);
    expect(ringing.signals.at(-1)).toBe('waiting');
    const replucked = run(span(716, 1000, time => note(time, 60, 0.12)), ringing.state);
    expect(replucked.detections.map(detection => detection.note)).toEqual(['C']);
  });
});
