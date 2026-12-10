import { describe, expect, it } from 'vitest';
import { jamChords } from '../theory/jam';
import { advanceJamClock, barOfStep, compMidis, countInEvents, GROOVE_IDS, GROOVES, startJamClock, stepEvents, stepSeconds, stepsPerBar } from './jamPattern';

const chords = jamChords('C', 'major', ['vi', 'IV', 'I', 'V'], 'triad');

describe('groove patterns', () => {
  it('every pattern has one character per step of a 4/4 bar', () => {
    for (const id of GROOVE_IDS) {
      const groove = GROOVES[id];
      for (const pattern of [groove.kick, groove.snare, groove.hat, groove.bass, groove.comp]) expect(pattern).toHaveLength(stepsPerBar(groove));
    }
  });

  it('plays the bar chord on the downbeat and walks the progression', () => {
    const setup = { groove: GROOVES.pop, chords, comp: 'strum' as const, bpm: 120 };
    const bar0 = stepEvents(setup, 0, 0);
    expect(bar0.some(event => event.part === 'drums' && event.sound === 'kick')).toBe(true);
    const bass0 = bar0.find(event => event.part === 'bass');
    expect(bass0 && 'midi' in bass0 ? bass0.midi % 12 : -1).toBe(9); // A
    const bass1 = stepEvents(setup, 8, 0).find(event => event.part === 'bass');
    expect(bass1 && 'midi' in bass1 ? bass1.midi % 12 : -1).toBe(5); // F
    // Loops back to Am after four bars.
    const bass4 = stepEvents(setup, 32, 0).find(event => event.part === 'bass');
    expect(bass4 && 'midi' in bass4 ? bass4.midi % 12 : -1).toBe(9);
  });

  it('holds notes over `-` steps', () => {
    const setup = { groove: GROOVES.pop, chords, comp: 'strum' as const, bpm: 120 };
    const bass = stepEvents(setup, 0, 0).find(event => event.part === 'bass');
    // "R---": four eighths at 120 BPM = 1 s, shortened slightly for articulation.
    expect(bass && 'duration' in bass ? bass.duration : 0).toBeCloseTo(0.9);
  });

  it('walking bass approaches the next root by a semitone', () => {
    const setup = { groove: GROOVES.swing, chords: jamChords('C', 'major', ['ii7', 'V7'], 'asWritten'), comp: 'strum' as const, bpm: 120 };
    const approach = stepEvents(setup, 9, 0).find(event => event.part === 'bass');
    expect(approach && 'midi' in approach ? approach.midi % 12 : -1).toBe(6); // F# → G
  });

  it('comping styles shape the voicing', () => {
    const [am] = chords;
    if (!am) throw new Error('missing');
    expect(compMidis(am, 'power').map(midi => midi % 12)).toEqual([9, 4, 9]);
    expect(compMidis(am, 'strum').map(midi => midi % 12)).toEqual([9, 0, 4]);
    const pad = stepEvents({ groove: GROOVES.pop, chords, comp: 'pad', bpm: 120 }, 0, 0).filter(event => event.part === 'comp');
    expect(pad).toHaveLength(1);
    expect(stepEvents({ groove: GROOVES.pop, chords, comp: 'pad', bpm: 120 }, 3, 0).filter(event => event.part === 'comp')).toHaveLength(0);
    const arpeggio = Array.from({ length: 8 }, (_, step) => stepEvents({ groove: GROOVES.pop, chords, comp: 'arpeggio', bpm: 120 }, step, 0)).flat().filter(event => event.part === 'comp');
    expect(arpeggio).toHaveLength(8);
  });

  it('count-in clicks once per beat with an accent first', () => {
    const groove = GROOVES.shuffle;
    const clicks = Array.from({ length: stepsPerBar(groove) }, (_, index) => countInEvents(groove, index - stepsPerBar(groove), 0)).flat();
    expect(clicks.map(event => event.part === 'drums' ? event.sound : '')).toEqual(['clickAccent', 'click', 'click', 'click']);
  });
});

describe('jam clock', () => {
  it('starts with a one-bar count-in and schedules within the look-ahead', () => {
    const groove = GROOVES.rock;
    const clock = startJamClock(10, groove);
    expect(clock.step).toBe(-8);
    const seconds = stepSeconds(120, groove);
    const { steps } = advanceJamClock(clock, 10, 0.2, seconds);
    expect(steps.map(step => step.step)).toEqual([-8]);
    expect(steps[0]?.time).toBeCloseTo(10.1);
  });

  it('never schedules the same step twice and skips stalled steps', () => {
    const seconds = 0.25;
    let clock = startJamClock(0, GROOVES.pop, 0, 0);
    const seen: number[] = [];
    for (let now = 0; now < 2; now += 0.03) {
      const result = advanceJamClock(clock, now, 0.1, seconds);
      clock = result.clock;
      seen.push(...result.steps.map(step => step.step));
    }
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen).toEqual(Array.from({ length: seen.length }, (_, index) => index));
    const stalled = advanceJamClock(clock, 10, 0.1, seconds);
    expect(stalled.steps.length).toBeLessThanOrEqual(2);
    expect(stalled.steps[0]?.time ?? 0).toBeGreaterThanOrEqual(10 - seconds);
  });

  it('tempo changes apply from the next unscheduled step without restarting', () => {
    let clock = startJamClock(0, GROOVES.pop, 0, 0);
    clock = advanceJamClock(clock, 0, 0.6, 0.25).clock; // steps 0,1,2 at 0, .25, .5; step 3 due at .75
    const faster = advanceJamClock(clock, 0.6, 0.3, 0.1);
    expect(faster.steps.map(step => step.step)).toEqual([3, 4]);
    expect(faster.steps[0]?.time).toBeCloseTo(0.75);
    expect(faster.steps[1]?.time).toBeCloseTo(0.85);
  });

  it('maps steps to bars and beats', () => {
    expect(barOfStep(-8, GROOVES.rock, 4)).toEqual({ bar: -1, beat: 0, countIn: true });
    expect(barOfStep(10, GROOVES.rock, 4)).toEqual({ bar: 1, beat: 1, countIn: false });
    expect(barOfStep(8 * 5, GROOVES.rock, 4).bar).toBe(1);
  });
});
