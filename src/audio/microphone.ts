import { AmpChain, type AmpSettings, type ChannelMode } from './amp';
import { outputNode } from './output';
import { dbToGain } from './studioDsp';

export type MicError = 'unsupported' | 'denied' | 'no-device' | 'busy' | 'error';

export function classifyMicError(error: unknown): MicError {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : '';
  if (name === 'UnsupportedError' || name === 'TypeError') return 'unsupported';
  if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'DevicesNotFoundError') return 'no-device';
  if (name === 'NotReadableError' || name === 'AbortError' || name === 'TrackStartError') return 'busy';
  return 'error';
}


/** Dry input for recognition: browser voice processing would distort pitch and level. */
export const MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 } },
  video: false
};

export const ANALYSIS_SIZE = 4096;

export interface MicOptions { deviceId: string; channel: ChannelMode; trimDb: number; amp: AmpSettings }
export interface MicInfo {
  label: string;
  deviceId: string;
  channels: number;
  /** The remembered device could not be opened, so the browser's default input is used instead. */
  fellBack: boolean;
}

export interface MicHandle {
  /** Dry signal after channel pick and input gain, before the amp: used for pitch detection and meters. */
  analyser: AnalyserNode;
  sampleRate: number;
  info: MicInfo;
  setChannel: (mode: ChannelMode) => void;
  setTrim: (db: number) => void;
  setAmp: (amp: AmpSettings) => void;
  /** Amp sound to the speakers/headphones through the master output; 0 (off) unless the user enables it. */
  setMonitor: (on: boolean, volume: number) => void;
  stop: () => void;
}

const DEFAULT_OPTIONS: MicOptions = { deviceId: '', channel: 'mix', trimDb: 0, amp: { enabled: false, drive: 0, tone: 5, level: 0 } };
const missingDevice = (error: unknown) => {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String((error as { name: unknown }).name) : '';
  return name === 'OverconstrainedError' || name === 'NotFoundError' || name === 'DevicesNotFoundError';
};

/**
 * Must be called synchronously from a user gesture: the AudioContext is created and
 * resumed before awaiting permission so iOS Safari allows audio to start.
 *
 *   input ? channel pick ? trim ? analyser (dry: detection, level, clip)
 *                               +? amp ? monitor (0 unless enabled) ? master output
 */
export async function openMicrophone(onEnded: () => void, options: MicOptions = DEFAULT_OPTIONS): Promise<MicHandle> {
  const AudioContextClass = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !AudioContextClass) throw Object.assign(new Error('Microphone unsupported'), { name: 'UnsupportedError' });
  const context = new AudioContextClass({ latencyHint: 'interactive' });
  const resumed = context.resume();
  const base = MIC_CONSTRAINTS.audio as MediaTrackConstraints;
  let stream: MediaStream;
  let fellBack = false;
  try {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: options.deviceId ? { ...base, deviceId: { exact: options.deviceId } } : base, video: false });
    } catch (error) {
      if (!options.deviceId || !missingDevice(error)) throw error;
      fellBack = true;
      stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
    }
    await resumed;
  } catch (error) {
    void context.close();
    throw error;
  }
  const source = context.createMediaStreamSource(stream);
  const splitter = context.createChannelSplitter(2);
  const trim = context.createGain();
  trim.gain.value = dbToGain(options.trimDb);
  const analyser = context.createAnalyser();
  analyser.fftSize = ANALYSIS_SIZE;
  analyser.smoothingTimeConstant = 0;
  const amp = new AmpChain(context, options.amp);
  const monitor = context.createGain();
  monitor.gain.value = 0;
  trim.connect(analyser);
  trim.connect(amp.input);
  amp.output.connect(monitor).connect(outputNode(context));
  let pick: GainNode | null = null;
  const track = stream.getAudioTracks()[0];
  const settings = track?.getSettings() ?? {};
  const channels = settings.channelCount ?? 1;
  const setChannel = (mode: ChannelMode) => {
    pick?.disconnect();
    source.disconnect();
    splitter.disconnect();
    const next = context.createGain();
    next.channelCount = 1;
    next.channelCountMode = 'explicit';
    next.channelInterpretation = 'speakers';
    if (mode === 'mix' || channels < 2) source.connect(next);
    else {
      source.connect(splitter);
      splitter.connect(next, mode === '1' ? 0 : 1);
    }
    next.connect(trim);
    pick = next;
  };
  setChannel(options.channel);
  const ramp = (param: AudioParam, value: number) => {
    param.cancelScheduledValues(context.currentTime);
    param.setTargetAtTime(value, context.currentTime, 0.015);
  };
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const item of stream.getTracks()) {
      item.removeEventListener('ended', handleEnded);
      item.stop();
    }
    source.disconnect();
    monitor.disconnect();
    void context.close();
  };
  function handleEnded() {
    stop();
    onEnded();
  }
  for (const item of stream.getTracks()) item.addEventListener('ended', handleEnded);
  return {
    analyser, sampleRate: context.sampleRate,
    info: { label: track?.label ?? '', deviceId: settings.deviceId ?? '', channels, fellBack },
    setChannel: mode => { if (!stopped) setChannel(mode); },
    setTrim: db => ramp(trim.gain, dbToGain(db)),
    setAmp: settings => amp.set(settings),
    setMonitor: (on, volume) => ramp(monitor.gain, on ? volume : 0),
    stop
  };
}

/** Labels that suggest the built-in microphone, where monitoring through speakers can howl. */
export function likelyBuiltIn(label: string): boolean {
  return !label.trim() || /built-?in|internal|macbook|iphone|ipad|default|内置|麦克风阵列|microphone array/i.test(label);
}

/** Highest absolute sample; = CLIP_LEVEL means the input gain is too high (or the interface clips). */
export function peakOf(samples: Float32Array): number {
  let peak = 0;
  for (let index = 0; index < samples.length; index++) {
    const value = Math.abs(samples[index] ?? 0);
    if (value > peak) peak = value;
  }
  return peak;
}
export const CLIP_LEVEL = 0.98;