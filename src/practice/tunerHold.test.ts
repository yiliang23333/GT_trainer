import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTunerHold, GRACE_MS, HOLD_MS } from './tunerHold';

const timers = { set: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number, clear: (id: number) => clearTimeout(id) };

describe('tuner hint hold', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('keeps the last hint (dimmed) for seconds after the signal stops, then clears', () => {
    const seen: [string | null, string][] = [];
    const hold = createTunerHold<string>((reading, state) => seen.push([reading, state]), timers);
    hold.signal('A2 flat');
    hold.lost();
    hold.lost();
    vi.advanceTimersByTime(GRACE_MS + 10);
    expect(seen.at(-1)).toEqual(['A2 flat', 'held']);
    // The old tuner cleared after 350 ms; the hint must still be there at 2 s.
    vi.advanceTimersByTime(2000 - GRACE_MS - 10);
    expect(seen.at(-1)).toEqual(['A2 flat', 'held']);
    vi.advanceTimersByTime(HOLD_MS - 2000);
    expect(seen.at(-1)).toEqual([null, 'held']);
  });

  it('short dropouts inside the grace period do not flicker, and a new pluck goes live again', () => {
    const seen: [string | null, string][] = [];
    const hold = createTunerHold<string>((reading, state) => seen.push([reading, state]), timers);
    hold.signal('E2');
    hold.lost();
    vi.advanceTimersByTime(GRACE_MS - 50);
    hold.signal('E2 sharp');
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(seen).toEqual([['E2', 'live'], ['E2 sharp', 'live']]);
  });

  it('clears immediately when the input stops', () => {
    const seen: [string | null, string][] = [];
    const hold = createTunerHold<string>((reading, state) => seen.push([reading, state]), timers);
    hold.signal('D3');
    hold.lost();
    hold.reset();
    vi.advanceTimersByTime(HOLD_MS);
    expect(seen).toEqual([['D3', 'live'], [null, 'live']]);
  });
});
