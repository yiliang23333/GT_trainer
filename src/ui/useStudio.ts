import { useCallback, useEffect, useRef, useState } from 'react';
import { captureRange, DEFAULT_AMP, StudioEngine, studioError, studioSupportProblem, type AmpSettings, type CaptureRange, type ChannelMode, type InputInfo, type StudioError } from '../audio/studio';
import { concatChunks, encodeWav, loopPhase, MAX_TAKE_SECONDS, measure, MIN_LOOP_SECONDS, mixLayers, overdubInto, toDb } from '../audio/studioDsp';

export type InputStatus = 'off' | 'starting' | 'on' | 'paused' | 'ended' | StudioError;
export type LoopState = 'empty' | 'recording' | 'playing' | 'overdub' | 'stopped';
export type Notice = 'takeSilent' | 'takeEmpty' | 'limit' | 'loopShort' | 'rateChanged' | 'released' | null;
export interface Take { seconds: number; peakDb: number; rmsDb: number; url: string; sampleRate: number; data: Float32Array }
export interface LoopView { state: LoopState; seconds: number; layers: number; url: string | null }
export interface Level { peakDb: number; rmsDb: number; clip: boolean }
export interface Device { deviceId: string; label: string }

interface LoopData { layers: Float32Array[]; length: number; sampleRate: number; startFrame: number; node: AudioBufferSourceNode | null; url: string | null }
interface Active { range: CaptureRange; finish: () => void }

const SILENT_DB = -70;
const wavUrl = (data: Float32Array, sampleRate: number) => URL.createObjectURL(new Blob([encodeWav(data, sampleRate)], { type: 'audio/wav' }));

/**
 * Owns the Studio audio engine. Everything stays in memory on this device; nothing is uploaded.
 * Hiding the page or leaving the module releases the input, stops every sound and closes the
 * AudioContext; recorded audio is kept and can be played again after a new tap.
 */
export function useStudio() {
  const engine = useRef<StudioEngine | null>(null);
  const generation = useRef(0);
  const [input, setInput] = useState<InputStatus>(() => studioSupportProblem() ?? 'off');
  const [info, setInfo] = useState<InputInfo | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [channel, setChannelState] = useState<ChannelMode>('mix');
  const [trim, setTrimState] = useState(0);
  const [amp, setAmpState] = useState<AmpSettings>(DEFAULT_AMP);
  const [monitor, setMonitorState] = useState(false);
  const [monitorVolume, setMonitorVolumeState] = useState(0.7);
  const [takeVolume, setTakeVolumeState] = useState(1);
  const [loopVolume, setLoopVolumeState] = useState(0.8);
  const [level, setLevel] = useState<Level>({ peakDb: -90, rmsDb: -90, clip: false });
  const [latency, setLatency] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [recording, setRecording] = useState<'idle' | 'recording' | 'finishing'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [takePlaying, setTakePlaying] = useState(false);
  const [loopView, setLoopView] = useState<LoopView>({ state: 'empty', seconds: 0, layers: 0, url: null });
  const takeRef = useRef<Take | null>(null);
  const takeNode = useRef<AudioBufferSourceNode | null>(null);
  const takeCapture = useRef<Active | null>(null);
  const loopCapture = useRef<Active | null>(null);
  const loop = useRef<LoopData | null>(null);
  const loopState = useRef<LoopState>('empty');
  const captured = useRef(0);
  const clipUntil = useRef(0);
  const settings = useRef({ trim, amp, takeVolume, loopVolume, channel });
  settings.current = { trim, amp, takeVolume, loopVolume, channel };

  /** Creates the AudioContext on demand; must run synchronously inside a tap/click. */
  const ensureEngine = useCallback((): StudioEngine => {
    if (engine.current) return engine.current;
    const created = new StudioEngine();
    const current = settings.current;
    created.setTrim(current.trim);
    created.setAmp(current.amp);
    created.setTakeVolume(current.takeVolume);
    created.setLoopVolume(current.loopVolume);
    created.setChannel(current.channel);
    created.setMonitor(false, 0);
    engine.current = created;
    setLatency(created.latencyMs());
    return created;
  }, []);

  const publishLoop = useCallback((state: LoopState) => {
    loopState.current = state;
    const data = loop.current;
    setLoopView({ state, seconds: data ? data.length / data.sampleRate : 0, layers: data?.layers.length ?? 0, url: data?.url ?? null });
  }, []);

  const refreshDevices = useCallback(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(list => {
      setDevices(list.filter(item => item.kind === 'audioinput' && item.deviceId).map((item, index) => ({ deviceId: item.deviceId, label: item.label || `#${index + 1}` })));
    }, (error: unknown) => console.error('Listing inputs failed', error));
  }, []);

  // ---- take recorder ----
  const finishTake = useCallback((chunks: Float32Array[], sampleRate: number) => {
    takeCapture.current = null;
    setRecording('idle');
    const data = concatChunks(chunks);
    if (data.length === 0) { setNotice('takeEmpty'); return; }
    const { peak, rms } = measure(data);
    if (takeRef.current) URL.revokeObjectURL(takeRef.current.url);
    const next: Take = { seconds: data.length / sampleRate, peakDb: toDb(peak), rmsDb: toDb(rms), url: wavUrl(data, sampleRate), sampleRate, data };
    takeRef.current = next;
    setTake(next);
    if (next.peakDb < SILENT_DB) setNotice('takeSilent');
  }, []);

  const startTake = useCallback(() => {
    const current = engine.current;
    if (!current?.inputOpen || takeCapture.current) return;
    const chunks: Float32Array[] = [];
    const sampleRate = current.sampleRate;
    const limit = MAX_TAKE_SECONDS * sampleRate;
    captured.current = 0;
    setNotice(null);
    const range = captureRange(current, data => {
      chunks.push(data);
      captured.current += data.length;
      if (captured.current >= limit && takeCapture.current) { setNotice('limit'); stopTakeRef.current(); }
    });
    takeCapture.current = { range, finish: () => finishTake(chunks, sampleRate) };
    setElapsed(0);
    setRecording('recording');
  }, [finishTake]);

  const stopTake = useCallback(() => {
    const active = takeCapture.current;
    if (!active) return;
    setRecording('finishing');
    active.range.stop(active.finish);
  }, []);
  const stopTakeRef = useRef(stopTake);
  stopTakeRef.current = stopTake;

  const stopTakePlayback = useCallback(() => {
    const node = takeNode.current;
    takeNode.current = null;
    if (node) { node.onended = null; try { node.stop(); } catch { /* not started */ } }
    setTakePlaying(false);
  }, []);

  const playTake = useCallback(() => {
    const current = takeRef.current;
    if (!current) return;
    stopTakePlayback();
    const studio = ensureEngine();
    const node = studio.play(studio.buffer(current.data, current.sampleRate), 'take', studio.context.currentTime + 0.02, 0, () => {
      if (takeNode.current === node) { takeNode.current = null; setTakePlaying(false); }
    });
    takeNode.current = node;
    setTakePlaying(true);
  }, [ensureEngine, stopTakePlayback]);

  const discardTake = useCallback(() => {
    stopTakePlayback();
    if (takeRef.current) URL.revokeObjectURL(takeRef.current.url);
    takeRef.current = null;
    setTake(null);
  }, [stopTakePlayback]);

  // ---- looper ----
  const stopLoopNode = useCallback(() => {
    const node = loop.current?.node;
    if (loop.current) loop.current.node = null;
    if (node) try { node.stop(); } catch { /* not started */ }
  }, []);

  /** (Re)starts looping so that loop sample 0 lines up with `startFrame` (mod length). */
  const runLoop = useCallback((studio: StudioEngine, startFrame?: number) => {
    const data = loop.current;
    if (!data) return;
    const when = studio.context.currentTime + 0.03;
    const whenFrame = Math.round(when * studio.sampleRate);
    data.startFrame = startFrame ?? whenFrame;
    const phase = loopPhase(whenFrame, data.startFrame, 0, data.length);
    const previous = data.node;
    data.node = studio.play(studio.buffer(mixLayers(data.layers, data.length), data.sampleRate), 'loop', when, phase / data.sampleRate);
    if (previous) try { previous.stop(when); } catch { /* not started */ }
  }, []);

  const remix = useCallback(() => {
    const data = loop.current;
    if (!data) return;
    if (data.url) URL.revokeObjectURL(data.url);
    data.url = wavUrl(mixLayers(data.layers, data.length), data.sampleRate);
  }, []);

  const recordLoop = useCallback(() => {
    const studio = engine.current;
    if (!studio?.inputOpen || loopState.current !== 'empty') return;
    const chunks: Float32Array[] = [];
    const sampleRate = studio.sampleRate;
    let total = 0;
    setNotice(null);
    const range = captureRange(studio, data => {
      chunks.push(data);
      total += data.length;
      if (total >= MAX_TAKE_SECONDS * sampleRate && loopCapture.current) { setNotice('limit'); closeLoopRef.current(); }
    });
    loopCapture.current = {
      range,
      finish: () => {
        loopCapture.current = null;
        const data = concatChunks(chunks);
        if (data.length < MIN_LOOP_SECONDS * sampleRate) { setNotice('loopShort'); loop.current = null; publishLoop('empty'); return; }
        loop.current = { layers: [data], length: data.length, sampleRate, startFrame: 0, node: null, url: null };
        remix();
        const live = engine.current;
        // Phase 0 is the frame where the pass was closed, so playback continues seamlessly from the tap.
        if (live === studio && loopState.current === 'recording') { runLoop(live, closedAt); publishLoop('playing'); }
        else publishLoop('stopped');
      }
    };
    let closedAt = 0;
    closeAtRef.current = () => { closedAt = studio.frameNow(); };
    publishLoop('recording');
  }, [publishLoop, remix, runLoop]);
  const closeAtRef = useRef<() => void>(() => undefined);

  const closeLoop = useCallback(() => {
    const active = loopCapture.current;
    if (!active || loopState.current !== 'recording') return;
    closeAtRef.current();
    active.range.stop(active.finish);
  }, []);
  const closeLoopRef = useRef(closeLoop);
  closeLoopRef.current = closeLoop;

  const startOverdub = useCallback(() => {
    const studio = engine.current;
    const data = loop.current;
    if (!studio?.inputOpen || !data || loopState.current !== 'playing') return;
    if (data.sampleRate !== studio.sampleRate) { setNotice('rateChanged'); return; }
    const layer = new Float32Array(data.length);
    const latency = studio.latencyFrames();
    const range = captureRange(studio, (part, frame) => overdubInto(layer, part, loopPhase(frame, data.startFrame, latency, data.length)));
    loopCapture.current = {
      range,
      finish: () => {
        loopCapture.current = null;
        if (loop.current !== data) return;
        data.layers.push(layer);
        remix();
        const live = engine.current;
        if (live && data.node && loopState.current === 'overdub') { runLoop(live, data.startFrame); publishLoop('playing'); }
        else publishLoop('stopped');
      }
    };
    setNotice(null);
    publishLoop('overdub');
  }, [publishLoop, remix, runLoop]);

  const stopOverdub = useCallback(() => {
    const active = loopCapture.current;
    if (!active || loopState.current !== 'overdub') return;
    active.range.stop(active.finish);
  }, []);

  const stopLoop = useCallback(() => {
    const active = loopCapture.current;
    if (active && loopState.current === 'overdub') {
      loopState.current = 'stopped';
      active.range.flush(active.finish);
    }
    stopLoopNode();
    if (loop.current) publishLoop('stopped');
  }, [publishLoop, stopLoopNode]);

  const playLoop = useCallback(() => {
    if (!loop.current || loopState.current !== 'stopped') return;
    runLoop(ensureEngine());
    publishLoop('playing');
  }, [ensureEngine, publishLoop, runLoop]);

  const undoLayer = useCallback(() => {
    const data = loop.current;
    if (!data || data.layers.length < 2 || loopState.current === 'overdub' || loopState.current === 'recording') return;
    data.layers.pop();
    remix();
    if (loopState.current === 'playing' && engine.current) runLoop(engine.current, data.startFrame);
    publishLoop(loopState.current);
  }, [publishLoop, remix, runLoop]);

  const clearLoop = useCallback(() => {
    if (loopState.current === 'recording' || loopState.current === 'overdub') return;
    stopLoopNode();
    if (loop.current?.url) URL.revokeObjectURL(loop.current.url);
    loop.current = null;
    publishLoop('empty');
  }, [publishLoop, stopLoopNode]);

  // ---- input ----
  /** Ends any capture with what has arrived so far, so audio is kept when input or the page goes away. */
  const flushCaptures = useCallback(() => {
    const take = takeCapture.current;
    if (take) take.range.flush(take.finish);
    const pass = loopCapture.current;
    if (pass) {
      if (loopState.current === 'recording') { loopState.current = 'stopped'; closeAtRef.current(); }
      else if (loopState.current === 'overdub') loopState.current = 'stopped';
      pass.range.flush(pass.finish);
    }
  }, []);

  const openInput = useCallback((deviceId?: string) => {
    const problem = studioSupportProblem();
    if (problem) { setInput(problem); return; }
    let studio: StudioEngine;
    try { studio = ensureEngine(); } catch (error) { setInput(studioError(error)); return; }
    flushCaptures();
    const attempt = ++generation.current;
    setInput('starting');
    setNotice(null);
    studio.openInput(deviceId, () => {
      if (engine.current !== studio) return;
      flushCaptures();
      setInput('ended');
    }).then(opened => {
      if (attempt !== generation.current || engine.current !== studio) { studio.closeInput(); return; }
      setInfo(opened);
      setInput('on');
      setLatency(studio.latencyMs());
      refreshDevices();
    }, (error: unknown) => {
      if (attempt !== generation.current) return;
      console.error('Studio input failed', error);
      setInput(studioError(error));
    });
  }, [ensureEngine, flushCaptures, refreshDevices]);

  const closeInput = useCallback(() => {
    generation.current++;
    flushCaptures();
    engine.current?.closeInput();
    setMonitorState(false);
    engine.current?.setMonitor(false, 0);
    setInput('off');
  }, [flushCaptures]);

  /** Releases everything: input, monitoring, playback and the AudioContext. Recorded audio stays in memory. */
  const release = useCallback((reason: 'paused' | null) => {
    generation.current++;
    flushCaptures();
    stopTakePlayback();
    stopLoopNode();
    if (loop.current && loopState.current === 'playing') publishLoop('stopped');
    const studio = engine.current;
    engine.current = null;
    studio?.close();
    setMonitorState(false);
    setLevel({ peakDb: -90, rmsDb: -90, clip: false });
    setInput(current => (current === 'on' || current === 'starting') ? (reason ?? 'off') : current);
    if (reason && studio) setNotice('released');
  }, [flushCaptures, publishLoop, stopLoopNode, stopTakePlayback]);

  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === 'hidden' && engine.current) release('paused'); };
    const onPageHide = () => { if (engine.current) release('paused'); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    navigator.mediaDevices?.addEventListener?.('devicechange', refreshDevices);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices);
      release(null);
      if (takeRef.current) URL.revokeObjectURL(takeRef.current.url);
      if (loop.current?.url) URL.revokeObjectURL(loop.current.url);
    };
  }, [release, refreshDevices]);

  // Level meter and recording clock, ~15 updates per second on animation frames.
  useEffect(() => {
    if (input !== 'on') return;
    let request = 0;
    let last = 0;
    const tick = (time: number) => {
      const studio = engine.current;
      if (!studio?.inputOpen) return;
      if (time - last > 66) {
        last = time;
        const { peak, rms } = studio.meter();
        if (peak >= 0.99) clipUntil.current = time + 1500;
        setLevel({ peakDb: toDb(peak), rmsDb: toDb(rms), clip: time < clipUntil.current });
        if (takeCapture.current) setElapsed(captured.current / studio.sampleRate);
      }
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [input]);

  return {
    input, info, devices, latency, level, notice,
    openInput, closeInput,
    channel, setChannel: (mode: ChannelMode) => { setChannelState(mode); engine.current?.setChannel(mode); },
    trim, setTrim: (db: number) => { setTrimState(db); engine.current?.setTrim(db); },
    amp, setAmp: (next: AmpSettings) => { setAmpState(next); engine.current?.setAmp(next); },
    monitor, monitorVolume,
    setMonitor: (on: boolean) => { setMonitorState(on); engine.current?.setMonitor(on, monitorVolume); },
    setMonitorVolume: (volume: number) => { setMonitorVolumeState(volume); engine.current?.setMonitor(monitor, volume); },
    recording, elapsed, take, takePlaying, startTake, stopTake, playTake, stopTakePlayback, discardTake,
    takeVolume, setTakeVolume: (volume: number) => { setTakeVolumeState(volume); engine.current?.setTakeVolume(volume); },
    loop: loopView, recordLoop, closeLoop, startOverdub, stopOverdub, stopLoop, playLoop, undoLayer, clearLoop,
    loopVolume, setLoopVolume: (volume: number) => { setLoopVolumeState(volume); engine.current?.setLoopVolume(volume); }
  };
}

export type Studio = ReturnType<typeof useStudio>;
