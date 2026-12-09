import { describe, expect, it } from 'vitest';
import { clampBpm, maskedByBeat, scheduleBeats, startClock, tapTempo, type MeterConfig } from './metronome';
import { createPitchAnalyzer, midiToFrequency, type Frame } from './pitch';
import { createTracker, trackFrame, type Detection } from './tracker';

const four: MeterConfig = { bpm: 120, signature: '4/4', accent: true };

describe('metronome look-ahead scheduler', () => {
  it('schedules evenly spaced beats inside the look-ahead window with a downbeat accent', () => {
    let state = startClock(10, 0.1);
    const times: number[] = [];
    const accents: string[] = [];
    for (let now = 10; now < 12.05; now += 0.025) {
      const result = scheduleBeats(state, now, 0.1, four);
      state = result.state;
      times.push(...result.beats.map(beat => beat.time));
      accents.push(...result.beats.map(beat => beat.accent));
    }
    expect(times.slice(0, 5).map(time => Math.round(time * 1000) / 1000)).toEqual([10.1, 10.6, 11.1, 11.6, 12.1]);
    expect(new Set(times).size).toBe(times.length);
    expect(accents.slice(0, 5)).toEqual(['strong', 'weak', 'weak', 'weak', 'strong']);
  });
  it('counts 6/8 in eighth-note pulses with a secondary accent and no accents when disabled', () => {
    const { beats } = scheduleBeats(startClock(0, 0), 0, 3, { bpm: 120, signature: '6/8', accent: true });
    expect(beats.map(beat => beat.accent)).toEqual(['strong', 'weak', 'weak', 'medium', 'weak', 'weak']);
    expect(scheduleBeats(startClock(0, 0), 0, 1, { ...four, accent: false }).beats.every(beat => beat.accent === 'weak')).toBe(true);
  });
  it('skips beats missed by a stalled timer instead of playing a burst', () => {
    const { beats, state } = scheduleBeats(startClock(0, 0), 5.01, 0.1, four);
    expect(beats.length).toBeLessThanOrEqual(1);
    expect(state.nextTime).toBeGreaterThan(5);
  });
  it('clamps BPM to 30–240', () => {
    expect([clampBpm(10), clampBpm(120.4), clampBpm(400), clampBpm(Number.NaN)]).toEqual([30, 120, 240, 30]);
  });
});

describe('tap tempo', () => {
  it('averages recent taps and restarts after a long pause', () => {
    let taps: number[] = [];
    let bpm: number | null = null;
    for (const time of [0, 500, 1000, 1500]) ({ taps, bpm } = tapTempo(taps, time));
    expect(bpm).toBe(120);
    ({ taps, bpm } = tapTempo(taps, 5000));
    expect(bpm).toBeNull();
    expect(taps).toEqual([5000]);
    expect(tapTempo([0], 100).bpm).toBe(240);
  });
});

describe('masking the metronome click', () => {
  const RATE = 48000;
  const SIZE = 4096;
  const analyze = createPitchAnalyzer(SIZE);
  const wave = (frequency: number, amplitude: number) => Float32Array.from({ length: SIZE }, (_, n) => amplitude * Math.sin(2 * Math.PI * frequency * n / RATE));

  function run(frames: Frame[], beats: number[], mask: boolean): Detection[] {
    let state = createTracker();
    const found: Detection[] = [];
    for (const frame of frames) {
      if (mask && maskedByBeat(frame.time, beats)) continue;
      const result = trackFrame(state, frame);
      state = result.state;
      if (result.detection) found.push(result.detection);
    }
    return found;
  }

  it('ignores clicks heard during silence but still detects a held note across beats', () => {
    // A loud in-range click (A5) that rings in the analysis window during silence would be judged as a played note.
    const beats = [100, 600];
    const clickFrames: Frame[] = [];
    for (let time = 0; time < 1000; time += 16) {
      const click = beats.some(beat => time >= beat && time < beat + 185);
      clickFrames.push(analyze(click ? wave(880, 0.4) : new Float32Array(SIZE), RATE, time));
    }
    expect(run(clickFrames, beats, false).map(item => item.midi)).toContain(81);
    expect(run(clickFrames, beats, true)).toEqual([]);

    // A plucked G3 overlapping a click: masked frames are skipped, the note is still judged once.
    const note = wave(midiToFrequency(55), 0.3);
    const noteFrames: Frame[] = [];
    for (let time = 0; time < 600; time += 16) noteFrames.push(analyze(time < 200 ? new Float32Array(SIZE) : note, RATE, time));
    const found = run(noteFrames, [210], true);
    expect(found.map(item => item.midi)).toEqual([55]);
  });
  it('uses the window around each audible beat', () => {
    expect(maskedByBeat(995, [1000])).toBe(true);
    expect(maskedByBeat(1160, [1000])).toBe(true);
    expect(maskedByBeat(1200, [1000])).toBe(false);
    expect(maskedByBeat(950, [1000])).toBe(false);
  });
});
