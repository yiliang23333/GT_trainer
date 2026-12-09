import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaybackPlan } from '../audio/schedule';
import { AudioUnsupportedError, Synth, synth } from '../audio/synth';

export type PlaybackStatus = 'idle' | 'playing' | 'unsupported' | 'error';

/** Plays a plan through the shared synth and tracks which slot (bar/chord) is sounding for highlighting. */
export function usePlayback() {
  const [status, setStatus] = useState<PlaybackStatus>(() => Synth.isSupported() ? 'idle' : 'unsupported');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [slot, setSlot] = useState<number>(-1);
  const timers = useRef<number[]>([]);

  const clearTimers = () => { timers.current.forEach(id => window.clearTimeout(id)); timers.current = []; };

  const stop = useCallback(() => {
    clearTimers();
    synth.stop();
    setPlayingId(null);
    setSlot(-1);
    setStatus(current => current === 'playing' ? 'idle' : current);
  }, []);

  const play = useCallback(async (id: string, plan: PlaybackPlan) => {
    clearTimers();
    try {
      await synth.play(plan);
    } catch (error) {
      setStatus(error instanceof AudioUnsupportedError ? 'unsupported' : 'error');
      setPlayingId(null);
      return;
    }
    setStatus('playing');
    setPlayingId(id);
    setSlot(plan.slots.length ? 0 : -1);
    plan.slots.forEach((item, index) => {
      if (index > 0) timers.current.push(window.setTimeout(() => setSlot(index), (item.start + 0.05) * 1000));
    });
    timers.current.push(window.setTimeout(() => { setPlayingId(null); setSlot(-1); setStatus('idle'); }, (plan.total + 0.2) * 1000));
  }, []);

  useEffect(() => {
    // Like the metronome and microphone, stop when the page is hidden (iOS suspends audio in the background anyway).
    const onHidden = () => { if (document.visibilityState === 'hidden') stop(); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', stop);
      clearTimers();
      synth.stop();
    };
  }, [stop]);

  return { status, playingId, slot, play, stop };
}
