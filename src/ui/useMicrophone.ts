import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { classifyMicError, CLIP_LEVEL, openMicrophone, peakOf, ANALYSIS_SIZE, type MicError, type MicHandle, type MicInfo } from '../audio/microphone';
import { createPitchAnalyzer, levelFromRms, type Frame } from '../audio/pitch';
import { getAudioSettings, subscribeAudioSettings, updateAudioSettings } from '../storage/audioSettings';

export type MicStatus = 'off' | 'starting' | 'running' | 'paused' | 'ended' | MicError;
/** `samples` is the shared analysis buffer: read it during the call, never keep it. */
type Listener = (frame: Frame, samples: Float32Array, sampleRate: number) => void;
export interface InputDevice { deviceId: string; label: string }

/** Dispatched by modules that open their own input (Studio/Jam recording) so the shared input lets go first. */
export const INPUT_CLAIM_EVENT = 'gt-input-claim';
export const claimInput = () => window.dispatchEvent(new Event(INPUT_CLAIM_EVENT));

const CLIP_HOLD_MS = 1500;

export const useAudioSettings = () => useSyncExternalStore(subscribeAudioSettings, getAudioSettings);

/**
 * The app-wide practice input. The user turns it on; it then stays on across practice modules with the
 * remembered device, channel, input gain and amp. Analysis runs on animation frames from the dry (pre-amp)
 * signal. Input stops and the device is released when the page is hidden or unloaded, when the user turns it
 * off, or when a recording module claims the input; restarting needs a new user gesture (iOS Safari).
 */
export function useMicrophone() {
  const [status, setStatus] = useState<MicStatus>('off');
  const [level, setLevel] = useState(0);
  const [clipping, setClipping] = useState(false);
  const [info, setInfo] = useState<MicInfo | null>(null);
  const [devices, setDevices] = useState<InputDevice[]>([]);
  const [monitor, setMonitorState] = useState(false);
  const [monitorVolume, setMonitorVolumeState] = useState(0.7);
  const settings = useAudioSettings();
  const handle = useRef<MicHandle | null>(null);
  const pending = useRef(false);
  // Bumped by every release so a permission request that resolves later is discarded.
  const generation = useRef(0);
  const frameRequest = useRef(0);
  const listeners = useRef(new Set<Listener>());
  const monitorRef = useRef({ on: false, volume: 0.7 });

  const release = useCallback((next: MicStatus) => {
    generation.current++;
    pending.current = false;
    cancelAnimationFrame(frameRequest.current);
    const current = handle.current;
    handle.current = null;
    current?.stop();
    setLevel(0);
    setClipping(false);
    // Monitoring never survives a release: the next start is silent until the user enables it again.
    monitorRef.current = { ...monitorRef.current, on: false };
    setMonitorState(false);
    setStatus(previous => (previous === 'off' && next === 'paused') ? 'off' : next);
  }, []);

  const listDevices = useCallback(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices.enumerateDevices().then(items => {
      setDevices(items.filter(item => item.kind === 'audioinput' && item.deviceId).map(item => ({ deviceId: item.deviceId, label: item.label })));
    }, (error: unknown) => console.error('Listing inputs failed', error));
  }, []);

  const start = useCallback(() => {
    if (handle.current || pending.current) return;
    pending.current = true;
    const attempt = ++generation.current;
    setStatus('starting');
    let opened: MicHandle | null = null;
    const current = getAudioSettings();
    const options = { deviceId: current.input.deviceId, channel: current.input.channel, trimDb: current.input.trim, amp: current.amp };
    openMicrophone(() => { if (opened && handle.current === opened) release('ended'); }, options).then(mic => {
      if (attempt !== generation.current) { mic.stop(); return; }
      pending.current = false;
      if (document.visibilityState === 'hidden') { mic.stop(); setStatus('paused'); return; }
      opened = mic;
      handle.current = mic;
      setInfo(mic.info);
      setStatus('running');
      listDevices();
      if (!mic.info.fellBack && current.input.deviceId && mic.info.label && mic.info.label !== current.input.label) {
        updateAudioSettings(value => ({ ...value, input: { ...value.input, label: mic.info.label } }));
      }
      const buffer = new Float32Array(mic.analyser.fftSize);
      const analyze = createPitchAnalyzer(ANALYSIS_SIZE);
      let lastUi = 0;
      let clipAt = -Infinity;
      const tick = (time: number) => {
        if (handle.current !== mic) return;
        mic.analyser.getFloatTimeDomainData(buffer);
        const frame = analyze(buffer, mic.sampleRate, time);
        for (const listener of listeners.current) listener(frame, buffer, mic.sampleRate);
        if (peakOf(buffer) >= CLIP_LEVEL) clipAt = time;
        if (time - lastUi > 66) {
          lastUi = time;
          setLevel(levelFromRms(frame.rms));
          setClipping(time - clipAt < CLIP_HOLD_MS);
        }
        frameRequest.current = requestAnimationFrame(tick);
      };
      frameRequest.current = requestAnimationFrame(tick);
    }, (error: unknown) => {
      if (attempt !== generation.current) return;
      pending.current = false;
      console.error('Microphone start failed', error);
      setStatus(classifyMicError(error));
    });
  }, [release, listDevices]);

  // Gain, channel and amp changes apply live to the open input.
  useEffect(() => {
    const mic = handle.current;
    if (!mic) return;
    mic.setTrim(settings.input.trim);
    mic.setChannel(settings.input.channel);
    mic.setAmp(settings.amp);
  }, [settings.input.trim, settings.input.channel, settings.amp, status]);

  /** Remembers the device and reopens the input with it when the input is on. */
  const selectDevice = useCallback((deviceId: string) => {
    const label = devices.find(item => item.deviceId === deviceId)?.label ?? '';
    updateAudioSettings(value => ({ ...value, input: { ...value.input, deviceId, label } }));
    if (handle.current || pending.current) {
      release('off');
      start();
    }
  }, [devices, release, start]);

  const setMonitor = useCallback((on: boolean) => {
    monitorRef.current = { ...monitorRef.current, on };
    setMonitorState(on);
    handle.current?.setMonitor(on, monitorRef.current.volume);
  }, []);
  const setMonitorVolume = useCallback((volume: number) => {
    monitorRef.current = { ...monitorRef.current, volume };
    setMonitorVolumeState(volume);
    handle.current?.setMonitor(monitorRef.current.on, volume);
  }, []);

  useEffect(() => {
    const active = () => handle.current !== null || pending.current;
    const onHidden = () => { if (document.visibilityState === 'hidden' && active()) release('paused'); };
    const onPageHide = () => { if (active()) release('paused'); };
    const onClaim = () => { if (active()) release('off'); };
    const onDeviceChange = () => { if (handle.current) listDevices(); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener(INPUT_CLAIM_EVENT, onClaim);
    navigator.mediaDevices?.addEventListener?.('devicechange', onDeviceChange);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener(INPUT_CLAIM_EVENT, onClaim);
      navigator.mediaDevices?.removeEventListener?.('devicechange', onDeviceChange);
      generation.current++;
      pending.current = false;
      cancelAnimationFrame(frameRequest.current);
      handle.current?.stop();
      handle.current = null;
    };
  }, [release, listDevices]);

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => { listeners.current.delete(listener); };
  }, []);

  const stop = useCallback(() => release('off'), [release]);
  return { status, level, clipping, info, devices, monitor, monitorVolume, start, stop, selectDevice, setMonitor, setMonitorVolume, subscribe };
}

export type Mic = ReturnType<typeof useMicrophone>;
