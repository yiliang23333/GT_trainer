import { useCallback, useEffect, useRef, useState } from 'react';
import { outputNode } from '../audio/output';
import { beatSeconds, clampBpm, DEFAULT_MASK, maskedByBeat, scheduleBeats, startClock, type Accent, type Beat, type MeterConfig, type Signature } from '../audio/metronome';

/** A beat as seen by the UI, on the performance clock (ms) at the moment it is heard. */
export interface BeatEvent { index: number; pulse: number; accent: Accent; time: number; beatMs: number }
type Listener = (beat: BeatEvent) => void;
export type Cue = 'correct' | 'wrong';

const LOOKAHEAD_S = 0.12;
const TIMER_MS = 25;
// Click pitches sit above the pitch detector's 1400 Hz ceiling, which keeps them from being
// heard as notes; frames around each click are additionally masked.
const CLICK_HZ: Record<Accent, number> = { strong: 2400, medium: 2000, weak: 1650 };
const CLICK_GAIN: Record<Accent, number> = { strong: 1, medium: 0.75, weak: 0.55 };

function createContext(): AudioContext {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) throw new Error('Web Audio is not available');
  return new Context({ latencyHint: 'interactive' });
}

function blip(ctx: AudioContext, out: AudioNode, frequency: number, at: number, gain: number, length: number) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.value = frequency;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.002);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.01);
}

/**
 * Metronome on the Web Audio clock: a short timer only looks ahead and schedules clicks on
 * the audio clock, so timing does not depend on the timer's jitter. It also plays optional
 * answer cues. The sound stops when the page is hidden; browsers suspend audio in the
 * background anyway and iOS has no vibration API, so there is no haptic fallback.
 */
export function useMetronome() {
  const [running, setRunning] = useState(false);
  const [bpm, setBpmState] = useState(80);
  const [signature, setSignature] = useState<Signature>('4/4');
  const [accent, setAccent] = useState(true);
  const [volume, setVolume] = useState(0.8);
  const [beat, setBeat] = useState<BeatEvent | null>(null);
  const [stoppedInBackground, setStoppedInBackground] = useState(false);
  const [error, setError] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  const master = useRef<GainNode | null>(null);
  const config = useRef<MeterConfig>({ bpm, signature, accent });
  const clock = useRef(startClock(0));
  const timer = useRef(0);
  const pending = useRef(new Set<number>());
  const heard = useRef<number[]>([]);
  const listeners = useRef(new Set<Listener>());
  const runningRef = useRef(false);
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { config.current = { bpm, signature, accent }; }, [bpm, signature, accent]);
  useEffect(() => { if (master.current) master.current.gain.value = volume; }, [volume]);

  const ensure = useCallback((): AudioContext | null => {
    try {
      if (!ctx.current) {
        ctx.current = createContext();
        master.current = ctx.current.createGain();
        master.current.gain.value = volume;
        master.current.connect(outputNode(ctx.current));
      }
      // Must run inside the user's gesture on iOS Safari.
      void ctx.current.resume();
      return ctx.current;
    } catch (cause) {
      console.error('Audio output failed', cause);
      setError(true);
      return null;
    }
  }, [volume]);

  const tick = useCallback(() => {
    const audio = ctx.current;
    const out = master.current;
    if (!audio || !out) return;
    const { state, beats } = scheduleBeats(clock.current, audio.currentTime, LOOKAHEAD_S, config.current);
    clock.current = state;
    const latency = (audio.outputLatency || audio.baseLatency || 0) * 1000;
    const beatMs = beatSeconds(config.current.bpm) * 1000;
    for (const item of beats) schedule(audio, out, item, latency, beatMs);
  }, []);

  function schedule(audio: AudioContext, out: AudioNode, item: Beat, latency: number, beatMs: number) {
    blip(audio, out, CLICK_HZ[item.accent], item.time, CLICK_GAIN[item.accent], 0.035);
    const when = performance.now() + (item.time - audio.currentTime) * 1000 + latency;
    heard.current = [...heard.current.filter(time => time > when - 2000), when];
    const event: BeatEvent = { index: item.index, pulse: item.pulse, accent: item.accent, time: when, beatMs };
    const id = window.setTimeout(() => {
      pending.current.delete(id);
      setBeat(event);
      for (const listener of listeners.current) listener(event);
    }, Math.max(0, when - performance.now()));
    pending.current.add(id);
  }

  const stop = useCallback(() => {
    window.clearInterval(timer.current);
    for (const id of pending.current) window.clearTimeout(id);
    pending.current.clear();
    heard.current = [];
    setRunning(false);
    setBeat(null);
  }, []);

  const start = useCallback(() => {
    const audio = ensure();
    if (!audio) return;
    stop();
    setStoppedInBackground(false);
    setError(false);
    clock.current = startClock(audio.currentTime, 0.1);
    tick();
    timer.current = window.setInterval(tick, TIMER_MS);
    setRunning(true);
  }, [ensure, stop, tick]);

  const cue = useCallback((kind: Cue) => {
    const audio = ctx.current;
    const out = master.current;
    if (!audio || !out || audio.state !== 'running') return;
    const at = audio.currentTime + 0.01;
    if (kind === 'correct') { blip(audio, out, 1568, at, 0.5, 0.09); blip(audio, out, 2093, at + 0.09, 0.5, 0.14); }
    else blip(audio, out, 1480, at, 0.4, 0.22);
    // Cues are masked like clicks so the detector never judges them.
    const now = performance.now();
    heard.current = [...heard.current, now, now + 120];
  }, []);

  useEffect(() => {
    const pause = () => { if (runningRef.current) { setStoppedInBackground(true); stop(); } };
    const onHidden = () => { if (document.visibilityState === 'hidden') pause(); };
    const onPageHide = pause;
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      stop();
      void ctx.current?.close();
      ctx.current = null;
    };
  }, [stop]);

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => { listeners.current.delete(listener); };
  }, []);
  /** True when a frame at this performance time may contain a click or cue. */
  const masked = useCallback((time: number) => maskedByBeat(time, heard.current, DEFAULT_MASK), []);

  return {
    running, bpm, signature, accent, volume, beat, stoppedInBackground, error,
    setBpm: (value: number) => setBpmState(clampBpm(value)), setSignature, setAccent, setVolume,
    start, stop, ensure, cue, subscribe, masked
  };
}

export type Metronome = ReturnType<typeof useMetronome>;
