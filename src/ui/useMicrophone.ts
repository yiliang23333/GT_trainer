import { useCallback, useEffect, useRef, useState } from 'react';
import { classifyMicError, openMicrophone, ANALYSIS_SIZE, type MicError, type MicHandle } from '../audio/microphone';
import { createPitchAnalyzer, levelFromRms, type Frame } from '../audio/pitch';

export type MicStatus = 'off' | 'starting' | 'running' | 'paused' | 'ended' | MicError;
/** `samples` is the shared analysis buffer: read it during the call, never keep it. */
type Listener = (frame: Frame, samples: Float32Array, sampleRate: number) => void;

/**
 * Owns the microphone. Analysis runs on animation frames from an AnalyserNode, so the
 * audio thread only copies samples. Input stops and the microphone is released when the
 * page is hidden or unloaded; restarting needs a new user gesture (iOS Safari).
 */
export function useMicrophone() {
  const [status, setStatus] = useState<MicStatus>('off');
  const [level, setLevel] = useState(0);
  const handle = useRef<MicHandle | null>(null);
  const pending = useRef(false);
  // Bumped by every release so a permission request that resolves later is discarded.
  const generation = useRef(0);
  const frameRequest = useRef(0);
  const listeners = useRef(new Set<Listener>());

  const release = useCallback((next: MicStatus) => {
    generation.current++;
    pending.current = false;
    cancelAnimationFrame(frameRequest.current);
    const current = handle.current;
    handle.current = null;
    current?.stop();
    setLevel(0);
    setStatus(previous => (previous === 'off' && next === 'paused') ? 'off' : next);
  }, []);

  const start = useCallback(() => {
    if (handle.current || pending.current) return;
    pending.current = true;
    const attempt = ++generation.current;
    setStatus('starting');
    let opened: MicHandle | null = null;
    openMicrophone(() => { if (opened && handle.current === opened) release('ended'); }).then(mic => {
      if (attempt !== generation.current) { mic.stop(); return; }
      pending.current = false;
      if (document.visibilityState === 'hidden') { mic.stop(); setStatus('paused'); return; }
      opened = mic;
      handle.current = mic;
      setStatus('running');
      const buffer = new Float32Array(mic.analyser.fftSize);
      const analyze = createPitchAnalyzer(ANALYSIS_SIZE);
      let lastUi = 0;
      const tick = (time: number) => {
        if (handle.current !== mic) return;
        mic.analyser.getFloatTimeDomainData(buffer);
        const frame = analyze(buffer, mic.sampleRate, time);
        for (const listener of listeners.current) listener(frame, buffer, mic.sampleRate);
        if (time - lastUi > 66) { lastUi = time; setLevel(levelFromRms(frame.rms)); }
        frameRequest.current = requestAnimationFrame(tick);
      };
      frameRequest.current = requestAnimationFrame(tick);
    }, (error: unknown) => {
      if (attempt !== generation.current) return;
      pending.current = false;
      console.error('Microphone start failed', error);
      setStatus(classifyMicError(error));
    });
  }, [release]);

  useEffect(() => {
    const active = () => handle.current !== null || pending.current;
    const onHidden = () => { if (document.visibilityState === 'hidden' && active()) release('paused'); };
    const onPageHide = () => { if (active()) release('paused'); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      generation.current++;
      pending.current = false;
      cancelAnimationFrame(frameRequest.current);
      handle.current?.stop();
      handle.current = null;
    };
  }, [release]);

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => { listeners.current.delete(listener); };
  }, []);

  return { status, level, start, stop: () => release('off'), subscribe };
}
