import { getAudioSettings, subscribeAudioSettings, type AudioSettings } from '../storage/audioSettings';

/** Linear gain applied after every app output; 1 (the default) keeps the original loudness. */
export const masterGain = (master: AudioSettings['master']): number => master.muted ? 0 : master.volume;

const outputs = new Map<BaseAudioContext, GainNode>();
let watching = false;

function applyAll(): void {
  const value = masterGain(getAudioSettings().master);
  for (const [context, node] of outputs) {
    if ((context as AudioContext).state === 'closed') { outputs.delete(context); continue; }
    node.gain.cancelScheduledValues(context.currentTime);
    node.gain.setTargetAtTime(value, context.currentTime, 0.02);
  }
}

/**
 * The master output for a context: every sound the app makes connects here instead of to the destination,
 * so one volume/mute control covers metronome, synth, Jam, playback, monitoring and drums. Inputs never pass
 * through it, so it does not change recorded or detected levels.
 */
export function outputNode(context: BaseAudioContext): GainNode {
  let node = outputs.get(context);
  if (!node) {
    for (const known of outputs.keys()) if ((known as AudioContext).state === 'closed') outputs.delete(known);
    node = context.createGain();
    node.gain.value = masterGain(getAudioSettings().master);
    node.connect(context.destination);
    outputs.set(context, node);
  }
  if (!watching) {
    watching = true;
    subscribeAudioSettings(applyAll);
  }
  return node;
}
