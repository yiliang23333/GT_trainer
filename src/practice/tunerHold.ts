/**
 * Keeps the last tuner reading on screen after the string stops sounding, so the player can look at
 * "tune up/down" while turning the peg. Signal → live; GRACE_MS without signal → held (shown dimmed);
 * HOLD_MS after the last signal → cleared. Short dropouts inside the grace period never flicker.
 *
 * 4 s: turning a peg and re-plucking usually takes 1–3 s, and a plucked note falls under the detection
 * gate after roughly 2–4 s, so the hint survives one adjust-and-replay cycle but doesn't linger as stale info.
 */
export const GRACE_MS = 350;
export const HOLD_MS = 4000;

export type HoldState = 'live' | 'held';
export interface Timers { set: (fn: () => void, ms: number) => number; clear: (id: number) => void }

const browserTimers: Timers = { set: (fn, ms) => window.setTimeout(fn, ms), clear: id => window.clearTimeout(id) };

export function createTunerHold<T>(onChange: (reading: T | null, state: HoldState) => void, timers: Timers = browserTimers) {
  let reading: T | null = null;
  let grace: number | null = null;
  let expire: number | null = null;
  const cancel = () => {
    if (grace !== null) timers.clear(grace);
    if (expire !== null) timers.clear(expire);
    grace = expire = null;
  };
  return {
    /** A valid reading arrived: show it live and restart the hold. */
    signal(next: T) {
      cancel();
      reading = next;
      onChange(next, 'live');
    },
    /** No usable pitch in this frame; only the first silent frame after a signal starts the timers. */
    lost() {
      if (reading === null || grace !== null || expire !== null) return;
      const held = reading;
      grace = timers.set(() => { grace = null; onChange(held, 'held'); }, GRACE_MS);
      expire = timers.set(() => { expire = null; reading = null; onChange(null, 'held'); }, HOLD_MS);
    },
    /** Input stopped: clear right away. */
    reset() {
      cancel();
      if (reading !== null) { reading = null; onChange(null, 'live'); }
    },
    dispose: cancel
  };
}
