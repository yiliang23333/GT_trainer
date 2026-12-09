import { describe, expect, it } from 'vitest';
import { notesPlan, progressionPlan } from './schedule';

describe('playback scheduling', () => {
  it('places one bar per chord with beat-one accents and strummed onsets', () => {
    const plan = progressionPlan(['C', 'G'], 120, 4);
    expect(plan.total).toBe(4);
    expect(plan.slots).toEqual([{ label: 'C', start: 0, duration: 2 }, { label: 'G', start: 2, duration: 2 }]);
    expect(plan.events).toHaveLength(2 * 4 * 4);
    expect(plan.events.slice(0, 2)).toEqual([
      { midi: 36, start: 0, duration: 0.475, gain: 0.9 },
      { midi: 48, start: 0.025, duration: 0.475, gain: 0.9 }
    ]);
    expect(plan.events[4]?.gain).toBe(0.55);
  });

  it('plays notes melodically or together and rejects invalid tempo', () => {
    expect(notesPlan([60, 64], false).events.map(e => e.start)).toEqual([0, 0.8]);
    expect(notesPlan([60, 64], true).events.map(e => e.start)).toEqual([0, 0]);
    expect(() => progressionPlan(['C'], 0, 4)).toThrow(RangeError);
  });
});
