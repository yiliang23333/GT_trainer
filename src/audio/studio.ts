import { classifyMicError, type MicError } from './microphone';
import { dbToGain, driveCurve, driveGain, measure, toneCutoff, type Meter } from './studioDsp';

export type StudioError = MicError | 'insecure' | 'no-worklet';
export type ChannelMode = 'mix' | '1' | '2';
export interface AmpSettings { enabled: boolean; drive: number; tone: number; level: number }
export interface CaptureBatch { frame: number; data: Float32Array }
/** Browser voice processing reported by the track (null = the browser did not say). */
export interface InputProcessing { echoCancellation: boolean | null; noiseSuppression: boolean | null; autoGainControl: boolean | null }
export interface InputInfo {
  label: string;
  deviceId: string;
  channels: number;
  /** AudioContext rate used for recording; the device's own rate if the browser reports it. */
  sampleRate: number;
  trackSampleRate: number | null;
  /** Input latency reported by the browser in ms (often missing or 0). */
  inputLatencyMs: number | null;
  processing: InputProcessing;
}

const flag = (value: unknown): boolean | null => typeof value === 'boolean' ? value : null;

export const DEFAULT_AMP: AmpSettings = { enabled: true, drive: 6, tone: 5, level: -6 };
const CAPTURE_FRAMES = 2048;

// Inline worklet source loaded from a Blob URL: works under the /GT_trainer/ subpath and offline
// without a separate precached file. The audio thread only copies samples into fixed batches.
const CAPTURE_WORKLET = `
class GtCapture extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = new Float32Array(${CAPTURE_FRAMES}); this.filled = 0; this.start = 0; }
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) {
      if (this.filled === 0) this.start = currentFrame;
      this.buffer.set(channel, this.filled);
      this.filled += channel.length;
      if (this.filled >= this.buffer.length) {
        this.port.postMessage({ frame: this.start, data: this.buffer }, [this.buffer.buffer]);
        this.buffer = new Float32Array(${CAPTURE_FRAMES});
        this.filled = 0;
      }
    }
    return true;
  }
}
registerProcessor('gt-capture', GtCapture);
`;

type Ctor = typeof AudioContext;
const audioContextClass = (): Ctor | undefined => typeof window === 'undefined' ? undefined
  : window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;

/** Reasons the Studio cannot record in this browser, checked before asking for any device. */
export function studioSupportProblem(): StudioError | null {
  if (typeof window === 'undefined') return 'unsupported';
  if (!window.isSecureContext) return 'insecure';
  const Context = audioContextClass();
  if (!navigator.mediaDevices?.getUserMedia || !Context) return 'unsupported';
  if (typeof AudioWorkletNode === 'undefined' || !('audioWorklet' in Context.prototype)) return 'no-worklet';
  return null;
}

export function studioError(error: unknown): StudioError {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : '';
  if (name === 'NoWorkletError') return 'no-worklet';
  return classifyMicError(error);
}

/**
 * Studio audio graph (one AudioContext, separate from the practice microphone and module synth):
 *
 *   input → channel pick → trim → analyser (meter)
 *                               ├→ amp (HPF → drive → tanh → cab LPF → level) ┐
 *                               └→ bypass ────────────────────────────────────┴→ fx → capture worklet (recording)
 *                                                                                   └→ monitor gain (0 unless enabled) → speakers
 *   take / loop players → their gains → speakers
 *
 * Recordings are the processed (fx) signal, so the amp is audible on playback even with monitoring off.
 */
export class StudioEngine {
  readonly context: AudioContext;
  private readonly trim: GainNode;
  private readonly analyser: AnalyserNode;
  private readonly ampGain: GainNode;
  private readonly bypassGain: GainNode;
  private readonly drive: GainNode;
  private readonly cab: BiquadFilterNode;
  private readonly ampLevel: GainNode;
  private readonly fx: GainNode;
  private readonly monitor: GainNode;
  readonly takeGain: GainNode;
  readonly loopGain: GainNode;
  /** Output for the Jam backing band; never routed into the recording. */
  readonly backingGain: GainNode;
  private readonly meterBuffer: Float32Array<ArrayBuffer>;
  /** Raw left/right input meters for the device check, independent of the channel pick. */
  private readonly sideSplitter: ChannelSplitterNode;
  private readonly sideAnalysers: [AnalyserNode, AnalyserNode];
  private channelCount = 0;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private pick: GainNode | null = null;
  private capture: AudioWorkletNode | null = null;
  private workletReady: Promise<void> | null = null;
  private readonly listeners = new Set<(batch: CaptureBatch) => void>();
  private channelMode: ChannelMode = 'mix';
  private inputLatency = 0;
  private closed = false;

  /** Call synchronously inside a user gesture so iOS Safari lets the context run. */
  constructor() {
    const Context = audioContextClass();
    if (!Context) throw Object.assign(new Error('Web Audio unsupported'), { name: 'UnsupportedError' });
    const context = new Context({ latencyHint: 'interactive' });
    this.context = context;
    void context.resume();
    const gain = (value: number) => { const node = context.createGain(); node.gain.value = value; return node; };
    this.trim = gain(1);
    this.analyser = context.createAnalyser();
    this.analyser.fftSize = 2048;
    this.meterBuffer = new Float32Array(this.analyser.fftSize);
    this.ampGain = gain(0);
    this.bypassGain = gain(1);
    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 90;
    this.drive = gain(1);
    const shaper = context.createWaveShaper();
    shaper.curve = driveCurve() as Float32Array<ArrayBuffer>;
    shaper.oversample = '4x';
    this.cab = context.createBiquadFilter();
    this.cab.type = 'lowpass';
    this.cab.Q.value = 0.9;
    this.ampLevel = gain(1);
    this.fx = gain(1);
    this.monitor = gain(0);
    this.takeGain = gain(1);
    this.loopGain = gain(0.8);
    this.trim.connect(this.analyser);
    this.trim.connect(this.bypassGain).connect(this.fx);
    this.trim.connect(highpass).connect(this.drive).connect(shaper).connect(this.cab).connect(this.ampLevel).connect(this.ampGain).connect(this.fx);
    this.fx.connect(this.monitor).connect(context.destination);
    this.takeGain.connect(context.destination);
    this.loopGain.connect(context.destination);
    this.backingGain = gain(1);
    this.backingGain.connect(context.destination);
    this.sideSplitter = context.createChannelSplitter(2);
    const silent = gain(0);
    silent.connect(context.destination);
    const side = () => { const node = context.createAnalyser(); node.fftSize = 2048; node.connect(silent); return node; };
    this.sideAnalysers = [side(), side()];
    this.sideSplitter.connect(this.sideAnalysers[0], 0);
    this.sideSplitter.connect(this.sideAnalysers[1], 1);
    this.setAmp(DEFAULT_AMP);
  }

  get sampleRate(): number { return this.context.sampleRate; }
  get inputOpen(): boolean { return this.stream !== null; }

  private loadWorklet(): Promise<void> {
    if (!this.context.audioWorklet) return Promise.reject(Object.assign(new Error('AudioWorklet unsupported'), { name: 'NoWorkletError' }));
    this.workletReady ??= (async () => {
      const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: 'text/javascript' }));
      try { await this.context.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
    })();
    return this.workletReady;
  }

  /** Opens (or switches) the input device. Nothing reaches the speakers unless monitoring is enabled. */
  async openInput(deviceId: string | undefined, onEnded: () => void): Promise<InputInfo> {
    const ready = this.loadWorklet();
    const audio: MediaTrackConstraints = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } };
    if (deviceId) audio.deviceId = { exact: deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
    try {
      await ready;
      await this.context.resume();
    } catch (error) {
      for (const track of stream.getTracks()) track.stop();
      throw error;
    }
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      throw Object.assign(new Error('Studio closed'), { name: 'AbortError' });
    }
    this.closeInput();
    this.stream = stream;
    const track = stream.getAudioTracks()[0];
    const settings: MediaTrackSettings & { latency?: number } = track?.getSettings() ?? {};
    const channels = settings.channelCount ?? 1;
    this.channelCount = channels;
    this.inputLatency = typeof settings.latency === 'number' ? settings.latency : 0;
    track?.addEventListener('ended', () => { if (this.stream === stream) { this.closeInput(); onEnded(); } });
    this.source = this.context.createMediaStreamSource(stream);
    this.splitter = this.context.createChannelSplitter(2);
    this.capture = new AudioWorkletNode(this.context, 'gt-capture', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit', channelInterpretation: 'speakers' });
    this.capture.port.onmessage = (event: MessageEvent<CaptureBatch>) => { for (const listener of this.listeners) listener(event.data); };
    this.fx.connect(this.capture);
    // The worklet outputs silence; connecting it keeps it pulled by the rendering graph in every browser.
    this.capture.connect(this.context.destination);
    this.setChannel(this.channelMode);
    return {
      label: track?.label ?? '', deviceId: settings.deviceId ?? deviceId ?? '', channels,
      sampleRate: this.context.sampleRate,
      trackSampleRate: typeof settings.sampleRate === 'number' ? settings.sampleRate : null,
      inputLatencyMs: typeof settings.latency === 'number' ? Math.round(settings.latency * 1000) : null,
      processing: { echoCancellation: flag(settings.echoCancellation), noiseSuppression: flag(settings.noiseSuppression), autoGainControl: flag(settings.autoGainControl) }
    };
  }

  setChannel(mode: ChannelMode): void {
    this.channelMode = mode;
    if (!this.source || !this.splitter) return;
    this.pick?.disconnect();
    this.source.disconnect();
    this.splitter.disconnect();
    const pick = this.context.createGain();
    pick.channelCount = 1;
    pick.channelCountMode = 'explicit';
    pick.channelInterpretation = 'speakers';
    if (mode === 'mix') this.source.connect(pick);
    else {
      this.source.connect(this.splitter);
      this.splitter.connect(pick, mode === '1' ? 0 : 1);
    }
    this.source.connect(this.sideSplitter);
    pick.connect(this.trim);
    this.pick = pick;
  }

  closeInput(): void {
    if (this.stream) for (const track of this.stream.getTracks()) track.stop();
    this.stream = null;
    this.source?.disconnect();
    this.splitter?.disconnect();
    this.pick?.disconnect();
    if (this.capture) {
      this.capture.port.onmessage = null;
      this.capture.disconnect();
      try { this.fx.disconnect(this.capture); } catch { /* already disconnected */ }
    }
    this.source = null;
    this.splitter = null;
    this.pick = null;
    this.capture = null;
  }

  onCapture(listener: (batch: CaptureBatch) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  /** Current audio-clock frame; capture batches use the same clock. */
  frameNow(): number { return Math.round(this.context.currentTime * this.context.sampleRate); }

  /** Estimated round trip (output + input) used to line overdubs up with what the player heard. */
  latencyFrames(): number {
    const output = (this.context.baseLatency ?? 0) + (this.context.outputLatency ?? 0);
    return Math.round((output + this.inputLatency) * this.context.sampleRate);
  }

  latencyMs(): number { return Math.round(this.latencyFrames() / this.context.sampleRate * 1000); }

  meter(): Meter {
    if (!this.stream) return { peak: 0, rms: 0 };
    this.analyser.getFloatTimeDomainData(this.meterBuffer);
    return measure(this.meterBuffer);
  }

  /** Left/right input levels before the channel pick; null for mono inputs or when input is off. */
  channelMeters(): [Meter, Meter] | null {
    if (!this.stream || this.channelCount < 2) return null;
    const read = (node: AnalyserNode) => { node.getFloatTimeDomainData(this.meterBuffer); return measure(this.meterBuffer); };
    return [read(this.sideAnalysers[0]), read(this.sideAnalysers[1])];
  }

  /** Output latency parts in ms as reported by the browser (estimates, not a measured round trip). */
  latencyParts(): { baseMs: number; outputMs: number; inputMs: number } {
    return {
      baseMs: Math.round((this.context.baseLatency ?? 0) * 1000),
      outputMs: Math.round((this.context.outputLatency ?? 0) * 1000),
      inputMs: Math.round(this.inputLatency * 1000)
    };
  }

  private ramp(param: AudioParam, value: number): void {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, 0.015);
  }

  setTrim(db: number): void { this.ramp(this.trim.gain, dbToGain(db)); }

  setAmp(settings: AmpSettings): void {
    this.ramp(this.ampGain.gain, settings.enabled ? 1 : 0);
    this.ramp(this.bypassGain.gain, settings.enabled ? 0 : 1);
    this.ramp(this.drive.gain, driveGain(settings.drive));
    this.ramp(this.cab.frequency, toneCutoff(settings.tone));
    this.ramp(this.ampLevel.gain, dbToGain(settings.level));
  }

  setMonitor(on: boolean, volume: number): void { this.ramp(this.monitor.gain, on ? volume : 0); }
  setTakeVolume(volume: number): void { this.ramp(this.takeGain.gain, volume); }
  setLoopVolume(volume: number): void { this.ramp(this.loopGain.gain, volume); }

  buffer(data: Float32Array, sampleRate: number): AudioBuffer {
    const buffer = this.context.createBuffer(1, Math.max(1, data.length), sampleRate);
    buffer.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
    return buffer;
  }

  /** Plays a buffer once (take) or looped (loop) into the matching volume control. */
  play(buffer: AudioBuffer, target: 'take' | 'loop', when: number, offsetSeconds = 0, onEnded?: () => void): AudioBufferSourceNode {
    const node = this.context.createBufferSource();
    node.buffer = buffer;
    node.loop = target === 'loop';
    node.connect(target === 'take' ? this.takeGain : this.loopGain);
    if (onEnded) node.onended = onEnded;
    node.start(when, offsetSeconds);
    return node;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.closeInput();
    this.listeners.clear();
    void this.context.close();
  }
}

export interface CaptureRange {
  /** Ends at the current audio frame; `done` runs once the tail batch arrives (or after a short timeout). */
  stop(done: () => void): void;
  /** Ends immediately with whatever has arrived (used when the page is hidden). */
  flush(done: () => void): void;
}

/** Collects processed input from the current frame on; `onData` gets each trimmed part with its first frame. */
export function captureRange(engine: StudioEngine, onData: (data: Float32Array, frame: number) => void): CaptureRange {
  const from = engine.frameNow();
  let until = Infinity;
  let finish: (() => void) | null = null;
  let timer = 0;
  const end = () => {
    unsubscribe();
    window.clearTimeout(timer);
    const callback = finish;
    finish = null;
    callback?.();
  };
  const unsubscribe = engine.onCapture(({ frame, data }) => {
    const start = Math.max(0, from - frame);
    const stop = Math.min(data.length, until - frame);
    if (stop > start) onData(data.subarray(start, stop), frame + start);
    if (frame + data.length >= until) end();
  });
  return {
    stop(done) {
      if (finish) return;
      until = engine.frameNow();
      finish = done;
      timer = window.setTimeout(end, 400);
    },
    flush(done) {
      finish = done;
      end();
    }
  };
}
