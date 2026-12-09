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
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  video: false
};

export const ANALYSIS_SIZE = 4096;

export interface MicHandle { analyser: AnalyserNode; sampleRate: number; stop: () => void }

/**
 * Must be called synchronously from a user gesture: the AudioContext is created and
 * resumed before awaiting permission so iOS Safari allows audio to start.
 * Nothing is connected to the speakers, so there is no monitoring or feedback.
 */
export async function openMicrophone(onEnded: () => void): Promise<MicHandle> {
  const AudioContextClass = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!navigator.mediaDevices?.getUserMedia || !AudioContextClass) throw Object.assign(new Error('Microphone unsupported'), { name: 'UnsupportedError' });
  const context = new AudioContextClass();
  const resumed = context.resume();
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia(MIC_CONSTRAINTS);
    await resumed;
  } catch (error) {
    void context.close();
    throw error;
  }
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = ANALYSIS_SIZE;
  analyser.smoothingTimeConstant = 0;
  source.connect(analyser);
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    for (const track of stream.getTracks()) {
      track.removeEventListener('ended', handleEnded);
      track.stop();
    }
    source.disconnect();
    void context.close();
  };
  function handleEnded() {
    stop();
    onEnded();
  }
  for (const track of stream.getTracks()) track.addEventListener('ended', handleEnded);
  return { analyser, sampleRate: context.sampleRate, stop };
}
