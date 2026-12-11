import { midiToFrequency } from '../theory/neck';
import { outputNode } from './output';
import type { PlaybackPlan } from './schedule';

type AudioContextCtor = typeof AudioContext;

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const legacy = (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  return window.AudioContext ?? legacy;
}

export class AudioUnsupportedError extends Error {}

/**
 * Small output-only Web Audio synth (no microphone). The AudioContext is created or resumed inside a user gesture,
 * as iOS Safari requires. A single shared instance keeps one context for the whole app.
 */
export class Synth {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private voices = new Set<OscillatorNode>();

  static isSupported(): boolean {
    return audioContextCtor() !== undefined;
  }

  /** Call from a click/keydown handler. */
  async unlock(): Promise<AudioContext> {
    const Ctor = audioContextCtor();
    if (!Ctor) throw new AudioUnsupportedError('Web Audio is not available');
    if (!this.context) {
      this.context = new Ctor();
      this.master = this.context.createGain();
      this.master.gain.value = 0.6;
      this.master.connect(outputNode(this.context));
    }
    if (this.context.state !== 'running') await this.context.resume();
    return this.context;
  }

  /** Schedules the plan, replacing anything already playing. */
  async play(plan: PlaybackPlan): Promise<void> {
    const context = await this.unlock();
    this.stop();
    const master = this.master;
    if (!master) throw new AudioUnsupportedError('Audio output not initialised');
    const t0 = context.currentTime + 0.05;
    for (const event of plan.events) {
      const start = t0 + event.start;
      const end = start + event.duration;
      const osc = context.createOscillator();
      const filter = context.createBiquadFilter();
      const gain = context.createGain();
      osc.type = 'triangle';
      osc.frequency.value = midiToFrequency(event.midi);
      filter.type = 'lowpass';
      filter.frequency.value = 2400;
      const peak = 0.18 * event.gain;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(peak * 0.35, start + Math.min(0.25, event.duration / 2));
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(start);
      osc.stop(end + 0.02);
      this.voices.add(osc);
      osc.onended = () => { this.voices.delete(osc); osc.disconnect(); };
    }
  }

  stop(): void {
    for (const osc of this.voices) {
      try { osc.stop(); } catch { /* already stopped */ }
      osc.disconnect();
    }
    this.voices.clear();
  }
}

export const synth = new Synth();
