import { describe, expect, it } from 'vitest';
import { chordTemplate, chromaFromSamples } from '../audio/chroma';
import { findAttack } from '../audio/onset';
import { midiToFrequency } from '../audio/pitch';
import {
  beatOffset, classifyTiming, judgeChord, judgeNote, playScaleNote, scaleDone, scaleRun, shapeMidis, startScale,
  STRUM_CHORDS, strumFrame, idleStrum, summarizeScale, timingTolerance, type StrumChordId
} from './playalong';

const RATE = 44100;
const SIZE = 4096;

it('strict harmony excludes unsupported, indistinct and tied strums from scoring', () => {
  const c = chordTemplate([0, 4, 7]);
  const am = chordTemplate([9, 0, 4]);
  expect(judgeChord('C', c, true).kind).toBe('correct');
  expect(judgeChord('C', am, true).kind).toBe('wrong');
  expect(judgeChord('C', chordTemplate([5, 9, 0]), true).kind).toBe('uncertain');
  expect(judgeChord('C', c.map((x, i) => x + am[i]!), true).kind).toBe('uncertain');
  expect(judgeChord('C', Array(12).fill(0), true).kind).toBe('uncertain');
});

/** Plucked-string-like tone: decaying harmonics with deterministic phases. */
function strings(midis: readonly number[], options: { harmonics?: number; noise?: number; seed?: number; start?: number } = {}): Float32Array {
  const { harmonics = 8, noise = 0, start = 0 } = options;
  let seed = options.seed ?? 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const out = new Float32Array(SIZE);
  for (const [string, midi] of midis.entries()) {
    const f0 = midiToFrequency(midi);
    for (let h = 1; h <= harmonics; h++) {
      const phase = random() * 2 * Math.PI;
      const amplitude = (0.12 / h) * (0.8 + 0.4 * random()) * (string === 0 ? 1.2 : 1);
      for (let index = start; index < SIZE; index++) {
        const t = (index - start) / RATE;
        out[index]! += amplitude * Math.exp(-t * 3) * Math.sin(2 * Math.PI * f0 * h * t + phase);
      }
    }
  }
  for (let index = 0; index < SIZE; index++) out[index]! += noise * (random() * 2 - 1);
  return out;
}

const judge = (target: StrumChordId, samples: Float32Array) => judgeChord(target, chromaFromSamples(samples, RATE).chroma);

describe('scale runs', () => {
  it('goes one octave up and back from the lowest root at or above E2, spelled by the scale', () => {
    const run = scaleRun('A', 'minorPentatonic');
    expect(run.steps.map(step => step.note)).toEqual(['A', 'C', 'D', 'E', 'G', 'A', 'G', 'E', 'D', 'C', 'A']);
    expect(run.steps.map(step => step.midi)).toEqual([45, 48, 50, 52, 55, 57, 55, 52, 50, 48, 45]);
    expect(run.steps[0]!.position).toEqual({ string: 5, fret: 0 });
    expect(scaleRun('Bb', 'major').steps.slice(0, 4).map(step => step.note)).toEqual(['Bb', 'C', 'D', 'Eb']);
    expect(scaleRun('E', 'major').steps[0]!.midi).toBe(40);
  });

  it('counts wrong notes, stays on the step, then advances with timing', () => {
    let progress = startScale(scaleRun('C', 'major'), false);
    const wrong = playScaleNote(progress, 49, null);
    expect(wrong.event).toEqual({ kind: 'wrong', step: 0, heardMidi: 49 });
    progress = wrong.progress;
    const right = playScaleNote(progress, 60, { timing: 'late', offsetMs: 95.4 });
    expect(right.event).toEqual({ kind: 'correct', step: 0, timing: 'late', offsetMs: 95, firstTry: false });
    progress = right.progress;
    for (const step of progress.run.steps.slice(1)) progress = playScaleNote(progress, step.midi, null).progress;
    expect(scaleDone(progress)).toBe(true);
    expect(summarizeScale(progress)).toEqual({ steps: 15, firstTry: 14, misses: 1, early: 0, on: 0, late: 1, unknown: 14 });
    expect(() => playScaleNote(progress, 48, null)).toThrow(RangeError);
  });

  it('judges pitch class by default and the exact octave in strict mode', () => {
    expect(judgeNote(48, 60, false)).toBe('correct');
    expect(judgeNote(48, 60, true)).toBe('wrong-octave');
    expect(judgeNote(48, 49, false)).toBe('wrong');
    const strict = playScaleNote(startScale(scaleRun('C', 'major'), true), 60, null);
    expect(strict.event.kind).toBe('wrong-octave');
  });
});

describe('timing', () => {
  it('measures the signed offset to the nearest beat', () => {
    expect(beatOffset(1050, 1000, 500)).toBe(50);
    expect(beatOffset(1430, 1000, 500)).toBe(-70);
    expect(beatOffset(250, 1000, 500)).toBe(250);
    expect(beatOffset(3000 - 1, 1000, 500)).toBe(-1);
  });

  it('classifies early, on and late with a tempo-scaled tolerance', () => {
    expect(timingTolerance(1000)).toBe(80);
    expect(timingTolerance(250)).toBe(40);
    expect(classifyTiming(-30, 60)).toBe('on');
    expect(classifyTiming(60, 60)).toBe('on');
    expect(classifyTiming(-61, 60)).toBe('early');
    expect(classifyTiming(90, 60)).toBe('late');
  });

  it('finds a pluck attack in the buffer, not the moment the pitch settles, and ignores clicks', () => {
    const attackAt = 2000;
    const pluck = strings([45], { start: attackAt });
    const ago = findAttack(pluck, RATE);
    expect(ago).not.toBeNull();
    expect(Math.abs(ago! - (SIZE - attackAt) / RATE * 1000)).toBeLessThan(8);

    // A 2 kHz metronome-style click (35 ms exponential decay) over silence is not an attack.
    const click = new Float32Array(SIZE);
    for (let index = 2000; index < SIZE; index++) {
      const t = (index - 2000) / RATE;
      click[index] = 0.8 * Math.exp(-t * 260) * Math.sin(2 * Math.PI * 2000 * t);
    }
    expect(findAttack(click, RATE)).toBeNull();
    // A sustained note with no new attack has none either.
    expect(findAttack(strings([45]), RATE)).toBeNull();
  });
});

describe('strummed chords', () => {
  it('maps open shapes to MIDI', () => {
    expect(shapeMidis('x32010')).toEqual([48, 52, 55, 60, 64]);
    expect(shapeMidis('022000')).toEqual([40, 47, 52, 55, 59, 64]);
  });

  it.each(STRUM_CHORDS.map(chord => [chord.id, chord.shape] as const))('recognizes %s (%s) and does not accept it as other chords', (id, shape) => {
    for (const seed of [3, 11, 29]) {
      const samples = strings(shapeMidis(shape), { seed, noise: 0.005 });
      expect(judge(id, samples).kind).toBe('correct');
    }
    for (const other of STRUM_CHORDS) {
      if (other.id === id) continue;
      const verdict = judge(other.id, strings(shapeMidis(shape), { seed: 5, noise: 0.005 }));
      expect(verdict.kind, `${id} played, ${other.id} asked`).not.toBe('correct');
    }
  });

  it('names the chord that was played instead', () => {
    expect(judge('Am', strings(shapeMidis('022100')))).toMatchObject({ kind: 'wrong', heard: 'E' });
    expect(judge('E', strings(shapeMidis('x02210')))).toMatchObject({ kind: 'wrong', heard: 'Am' });
  });

  it('does not mark noise or silence wrong', () => {
    let seed = 1;
    const noise = Float32Array.from({ length: SIZE }, () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; });
    expect(judge('C', noise).kind).toBe('uncertain');
    expect(judge('C', new Float32Array(SIZE)).kind).toBe('uncertain');
  });

  it('collects the ringing part of a strum, ignores clicks with no sound, and reports short sounds', () => {
    const chroma = () => [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    let state = idleStrum();
    let step = strumFrame(state, { time: 1000, loud: true, chroma }, 1000);
    expect(step.kind).toBe('none');
    state = step.state;
    let judged = null;
    for (let time = 1016; time < 1400 && !judged; time += 16) {
      step = strumFrame(state, { time, loud: true, chroma }, null);
      state = step.state;
      if (step.kind === 'judge') judged = time;
    }
    expect(judged).toBeGreaterThanOrEqual(1120 + 7 * 16);

    // A click: attack but nothing loud afterwards → silently reset, never judged.
    state = idleStrum();
    for (let time = 2000; time < 2600; time += 16) {
      step = strumFrame(state, { time, loud: false, chroma }, time === 2000 ? 2000 : null);
      state = step.state;
      expect(step.kind).toBe('none');
    }
    expect(state.onset).toBeNull();

    // Sound that stops after one usable frame → "short", not a verdict.
    state = strumFrame(idleStrum(), { time: 3000, loud: true, chroma }, 3000).state;
    state = strumFrame(state, { time: 3130, loud: true, chroma }, null).state;
    expect(strumFrame(state, { time: 3150, loud: false, chroma }, null).kind).toBe('short');
  });
});
