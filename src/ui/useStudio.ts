import { useCallback, useEffect, useRef, useState } from 'react';
import { captureRange, DEFAULT_AMP, StudioEngine, studioError, studioSupportProblem, type AmpSettings, type CaptureRange, type ChannelMode, type InputInfo, type StudioError } from '../audio/studio';
import { concatChunks, encodeWav, loopPhase, MAX_TAKE_SECONDS, measure, MIN_LOOP_SECONDS, mixLayers, overdubInto, toDb, waveformPeaks } from '../audio/studioDsp';
import { reportStorageError, saveRecording, storageProblem, type RecordingKind, type StorageProblem } from '../storage/db';
import { getAudioSettings, updateAudioSettings } from '../storage/audioSettings';
import { setStudioUnsaved } from './studioGuard';
import { claimInput } from './useMicrophone';
import { JamMix } from '../audio/mixdown';

export type InputStatus = 'off' | 'starting' | 'on' | 'paused' | 'ended' | StudioError;
export type LoopState = 'empty' | 'recording' | 'playing' | 'overdub' | 'stopped';
export type Notice = 'takeSilent' | 'takeEmpty' | 'limit' | 'loopShort' | 'rateChanged' | 'released' | 'deviceFallback' | null;
export interface Take { seconds: number; peakDb: number; rmsDb: number; url: string; sampleRate: number; data: Float32Array; mix?: Blob | 'limit' | 'missing'; padded?: boolean }
export interface LoopView { state: LoopState; seconds: number; layers: number; url: string | null }
export interface Level { peakDb: number; rmsDb: number; clip: boolean }
export interface Device { deviceId: string; label: string }
/** Library state of the current take or loop mix: only saved means the write really finished. */
export interface SaveStatus { state: 'unsaved' | 'saving' | 'saved' | 'error'; problem?: StorageProblem }

interface LoopData { layers: Float32Array[]; length: number; sampleRate: number; startFrame: number; node: AudioBufferSourceNode | null; url: string | null }
interface Active { range: CaptureRange; finish: () => void }

const SILENT_DB = -70;
const wavUrl = (data: Float32Array, sampleRate: number) => URL.createObjectURL(new Blob([encodeWav(data, sampleRate)], { type: 'audio/wav' }));

/** Stores audio in the local library; the name stays empty until the user renames it. */
function storeAudio(kind: RecordingKind, data: Float32Array, sampleRate: number): Promise<number> {
  const wav = encodeWav(data, sampleRate);
  return saveRecording({ name: '', kind, createdAt: Date.now(), seconds: data.length / sampleRate, sampleRate, peakDb: toDb(measure(data).peak), peaks: waveformPeaks(data), bytes: wav.byteLength }, wav);
}

/**
 * Owns the Studio audio engine. Audio stays on this device and is never uploaded: finished takes are
 * saved to the local library automatically, a loop mix only when the user saves a snapshot.
 * Hiding the page or leaving the module releases the input, stops every sound and closes the
 * AudioContext; recorded audio is kept and can be played again after a new tap.
 */
export function useStudio({ shared = true, captureJam = false }: { shared?: boolean; captureJam?: boolean } = {}) {
  const [initial] = useState(getAudioSettings);
  const engine = useRef<StudioEngine | null>(null);
  const generation = useRef(0);
  // Bumped only when the Studio releases audio (left, hidden, unmounted); opening/closing the input keeps it.
  const releaseEpoch = useRef(0);
  const [input, setInput] = useState<InputStatus>(() => studioSupportProblem() ?? 'off');
  const [info, setInfo] = useState<InputInfo | null>(null);
  const [devices, setDevices] = useState<Device[]>([]);
  const [channel, setChannelState] = useState<ChannelMode>(initial.input.channel);
  const [trim, setTrimState] = useState(initial.input.trim);
  const [amp, setAmpState] = useState<AmpSettings>(shared ? initial.amp : DEFAULT_AMP);
  const [monitor, setMonitorState] = useState(false);
  const [monitorVolume, setMonitorVolumeState] = useState(0.7);
  const [takeVolume, setTakeVolumeState] = useState(1);
  const [loopVolume, setLoopVolumeState] = useState(0.8);
  const [level, setLevel] = useState<Level>({ peakDb: -90, rmsDb: -90, clip: false });
  const [sides, setSides] = useState<[number, number] | null>(null);
  const releaseListeners = useRef(new Set<() => void>());
  const [latency, setLatency] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [recording, setRecording] = useState<'idle' | 'recording' | 'finishing'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [take, setTake] = useState<Take | null>(null);
  const [takePlaying, setTakePlaying] = useState(false);
  const [loopView, setLoopView] = useState<LoopView>({ state: 'empty', seconds: 0, layers: 0, url: null });
  const [takeSave, setTakeSave] = useState<SaveStatus>({ state: 'unsaved' });
  const [loopSave, setLoopSave] = useState<SaveStatus>({ state: 'unsaved' });
  const [clipPlaying, setClipPlaying] = useState<number | null>(null);
  const clipNode = useRef<AudioBufferSourceNode | null>(null);
  const loopVersion = useRef(0);
  const mounted = useRef(true);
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
    const created = new StudioEngine(captureJam);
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
  }, [captureJam]);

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
  /** A failure after the take was replaced or the module closed still reaches the app-wide notice. */
  const persistTake = useCallback((target: Take) => {
    setTakeSave({ state: 'saving' });
    storeAudio('take', target.data, target.sampleRate).then(() => {
      if (takeRef.current === target) setTakeSave({ state: 'saved' });
    }, (error: unknown) => {
      if (!mounted.current || takeRef.current !== target) { reportStorageError('recording', error); return; }
      console.error('Saving take failed', error);
      setTakeSave({ state: 'error', problem: storageProblem(error) });
    });
  }, []);

  const finishTake = useCallback((chunks: Float32Array[], sampleRate: number, mix?: JamMix) => {
    takeCapture.current = null;
    setRecording('idle');
    const data = concatChunks(chunks);
    if (data.length === 0) { setNotice('takeEmpty'); return; }
    const { peak, rms } = measure(data);
    if (takeRef.current) URL.revokeObjectURL(takeRef.current.url);
    const next: Take = { seconds: data.length / sampleRate, peakDb: toDb(peak), rmsDb: toDb(rms), url: wavUrl(data, sampleRate), sampleRate, data };
    if (mix) {
      next.mix = mix.finish(data.length, sampleRate);
      next.padded = mix.padded;
    }
    takeRef.current = next;
    setTake(next);
    // A silent take is kept on screen but only saved if the user asks for it.
    if (next.peakDb < SILENT_DB) { setNotice('takeSilent'); setTakeSave({ state: 'unsaved' }); }
    else persistTake(next);
  }, [persistTake]);

  const startTake = useCallback(() => {
    const current = engine.current;
    if (!current?.inputOpen || takeCapture.current) return;
    const chunks: Float32Array[] = [];
    const sampleRate = current.sampleRate;
    const limit = MAX_TAKE_SECONDS * sampleRate;
    captured.current = 0;
    setNotice(null);
    const mix = captureJam ? new JamMix() : undefined;
    const range = captureRange(current, (data, frame, band) => {
      const gap = mix?.padGap(frame, sampleRate);
      if (gap) {
        chunks.push(gap);
        captured.current += gap.length;
      }
      mix?.append(data, frame, band);
      chunks.push(data);
      captured.current += data.length;
      if (captured.current >= limit && takeCapture.current) { setNotice('limit'); stopTakeRef.current(); }
    });
    takeCapture.current = { range, finish: () => finishTake(chunks, sampleRate, mix) };
    setElapsed(0);
    setRecording('recording');
  }, [finishTake, captureJam]);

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

  const stopClip = useCallback(() => {
    const node = clipNode.current;
    clipNode.current = null;
    if (node) { node.onended = null; try { node.stop(); } catch { /* not started */ } }
    setClipPlaying(null);
  }, []);

  const playTake = useCallback(() => {
    const current = takeRef.current;
    if (!current) return;
    stopTakePlayback();
    stopClip();
    const studio = ensureEngine();
    const node = studio.play(studio.buffer(current.data, current.sampleRate), 'take', studio.context.currentTime + 0.02, 0, () => {
      if (takeNode.current === node) { takeNode.current = null; setTakePlaying(false); }
    });
    takeNode.current = node;
    setTakePlaying(true);
  }, [ensureEngine, stopTakePlayback, stopClip]);

  /**
   * Library playback (on the take bus). Call prepare in the tap first and pass its token: the audio loads
   * asynchronously, and a load that resolves after a release (module left, app hidden) must not reopen audio.
   */
  const playClip = useCallback((id: number, samples: Float32Array, sampleRate: number, token: number) => {
    if (!mounted.current || token !== releaseEpoch.current) return false;
    stopClip();
    stopTakePlayback();
    const studio = ensureEngine();
    const node = studio.play(studio.buffer(samples, sampleRate), 'take', studio.context.currentTime + 0.02, 0, () => {
      if (clipNode.current === node) { clipNode.current = null; setClipPlaying(null); }
    });
    clipNode.current = node;
    setClipPlaying(id);
    return true;
  }, [ensureEngine, stopClip, stopTakePlayback]);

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
    loopVersion.current++;
    setLoopSave({ state: 'unsaved' });
  }, []);

  /** Saves the current mix as one recording; the layers themselves are not a saved project. */
  const saveLoop = useCallback(() => {
    const data = loop.current;
    if (!data || loopState.current === 'recording' || loopState.current === 'overdub') return;
    const version = loopVersion.current;
    setLoopSave({ state: 'saving' });
    storeAudio('loop', mixLayers(data.layers, data.length), data.sampleRate).then(() => {
      if (loop.current === data && loopVersion.current === version) setLoopSave({ state: 'saved' });
    }, (error: unknown) => {
      if (!mounted.current || loop.current !== data) { reportStorageError('recording', error); return; }
      console.error('Saving loop failed', error);
      setLoopSave({ state: 'error', problem: storageProblem(error) });
    });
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

  const openInput = useCallback((deviceId?: string, fromStore = false) => {
    const problem = studioSupportProblem();
    if (problem) { setInput(problem); return; }
    let studio: StudioEngine;
    try { studio = ensureEngine(); } catch (error) { setInput(studioError(error)); return; }
    // The app-wide practice input lets go first so the device is opened once.
    claimInput();
    const stored = getAudioSettings().input.deviceId;
    const wanted = deviceId ?? (stored || undefined);
    const remembered = fromStore || (deviceId === undefined && !!stored);
    flushCaptures();
    const attempt = ++generation.current;
    setInput('starting');
    setNotice(null);
    studio.openInput(wanted, () => {
      if (engine.current !== studio) return;
      flushCaptures();
      setInput('ended');
    }).then(opened => {
      if (attempt !== generation.current || engine.current !== studio) { studio.closeInput(); return; }
      setInfo(opened);
      setInput('on');
      setLatency(studio.latencyMs());
      refreshDevices();
      if (shared && wanted) updateAudioSettings(value => ({ ...value, input: { ...value.input, deviceId: opened.deviceId || wanted, label: opened.label } }));
    }, (error: unknown) => {
      if (attempt !== generation.current) return;
      const name = typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : '';
      if (remembered && (name === 'OverconstrainedError' || name === 'NotFoundError')) {
        // The remembered interface is not connected: fall back to the default input and say so.
        openInputRef.current('', false);
        setNotice('deviceFallback');
        return;
      }
      console.error('Studio input failed', error);
      setInput(studioError(error));
    });
  }, [ensureEngine, flushCaptures, refreshDevices, shared]);
  const openInputRef = useRef(openInput);
  openInputRef.current = openInput;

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
    releaseEpoch.current++;
    for (const listener of releaseListeners.current) listener();
    flushCaptures();
    stopTakePlayback();
    stopClip();
    stopLoopNode();
    if (loop.current && loopState.current === 'playing') publishLoop('stopped');
    const studio = engine.current;
    engine.current = null;
    studio?.close();
    setMonitorState(false);
    setLevel({ peakDb: -90, rmsDb: -90, clip: false });
    setSides(null);
    setInput(current => (current === 'on' || current === 'starting') ? (reason ?? 'off') : current);
    if (reason && studio) setNotice('released');
  }, [flushCaptures, publishLoop, stopClip, stopLoopNode, stopTakePlayback]);

  useEffect(() => {
    mounted.current = true;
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
      mounted.current = false;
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
        const pair = studio.channelMeters();
        setSides(pair ? [toDb(pair[0].peak), toDb(pair[1].peak)] : null);
        if (takeCapture.current) setElapsed(captured.current / studio.sampleRate);
      }
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [input]);

  const unsavedTake = take !== null && (takeSave.state === 'unsaved' || takeSave.state === 'error');
  const unsavedLoop = loopView.state !== 'empty' && (loopSave.state === 'unsaved' || loopSave.state === 'error');
  const unsaved = unsavedTake || unsavedLoop || recording !== 'idle' || loopView.state === 'recording' || loopView.state === 'overdub';
  useEffect(() => { setStudioUnsaved(unsaved); }, [unsaved]);
  useEffect(() => () => setStudioUnsaved(false), []);

  const onRelease = useCallback((listener: () => void) => {
    releaseListeners.current.add(listener);
    return () => { releaseListeners.current.delete(listener); };
  }, []);

  return {
    input, info, devices, latency, level, sides, notice,
    /** Creates or returns the shared engine; call inside a user gesture. Throws if Web Audio is unavailable. */
    engine: ensureEngine,
    latencyParts: () => engine.current?.latencyParts() ?? null,
    /** Runs when the Studio audio is released (left, hidden, unmounted); returns an unsubscribe. */
    onRelease,
    openInput, closeInput,
    channel, setChannel: (mode: ChannelMode) => { setChannelState(mode); engine.current?.setChannel(mode); if (shared) updateAudioSettings(value => ({ ...value, input: { ...value.input, channel: mode } })); },
    trim, setTrim: (db: number) => { setTrimState(db); engine.current?.setTrim(db); if (shared) updateAudioSettings(value => ({ ...value, input: { ...value.input, trim: db } })); },
    amp, setAmp: (next: AmpSettings, preset?: string | null) => {
      setAmpState(next);
      engine.current?.setAmp(next);
      if (shared) updateAudioSettings(value => ({ ...value, amp: next, ampPreset: preset === undefined ? value.ampPreset : preset }));
    },
    monitor, monitorVolume,
    setMonitor: (on: boolean) => { setMonitorState(on); engine.current?.setMonitor(on, monitorVolume); },
    setMonitorVolume: (volume: number) => { setMonitorVolumeState(volume); engine.current?.setMonitor(monitor, volume); },
    recording, elapsed, take, takePlaying, startTake, stopTake, playTake, stopTakePlayback, discardTake,
    takeSave, saveTake: () => { if (takeRef.current) persistTake(takeRef.current); }, unsavedTake,
    loopSave, saveLoop, unsavedLoop,
    prepare: () => { ensureEngine(); return releaseEpoch.current; }, playClip, stopClip, clipPlaying,
    takeVolume, setTakeVolume: (volume: number) => { setTakeVolumeState(volume); engine.current?.setTakeVolume(volume); },
    loop: loopView, recordLoop, closeLoop, startOverdub, stopOverdub, stopLoop, playLoop, undoLayer, clearLoop,
    loopVolume, setLoopVolume: (volume: number) => { setLoopVolumeState(volume); engine.current?.setLoopVolume(volume); }
  };
}

export type Studio = ReturnType<typeof useStudio>;
