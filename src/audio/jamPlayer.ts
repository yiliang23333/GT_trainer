import { midiToFrequency } from '../theory/neck';
import {
  advanceJamClock, countInEvents, startJamClock, stepEvents, stepSeconds,
  type DrumSound, type JamClock, type JamEvent, type JamPart, type JamSetup
} from './jamPattern';

export interface JamTimers {
  setInterval: (callback: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
}

const browserTimers: JamTimers = {
  setInterval: (callback, ms) => window.setInterval(callback, ms),
  clearInterval: id => window.clearInterval(id)
};

const LOOKAHEAD = 0.15;
const TICK_MS = 25;

/**
 * Synthesized backing band (no samples): drums from noise/oscillators, a filtered saw bass and
 * triangle/saw comping, each part on its own gain for the mixer. It plays into the AudioContext it is
 * given and never touches the microphone. `stop()` silences everything at once by disconnecting the
 * output bus, and clears its only timer, so repeated start/stop or tempo changes cannot stack sound.
 */
export class JamPlayer {
  private readonly parts: Record<JamPart, GainNode>;
  private readonly volumes: Record<JamPart, number> = { drums: 0.8, bass: 0.8, comp: 0.6 };
  private readonly muted: Record<JamPart, boolean> = { drums: false, bass: false, comp: false };
  private bus: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private clock: JamClock | null = null;
  private setup: JamSetup | null = null;
  private readonly sources = new Set<AudioScheduledSourceNode>();
  /** Recently scheduled steps (for the UI's bar indicator). */
  private readonly history: JamClock[] = [];

  constructor(private readonly context: AudioContext, private readonly output: AudioNode, private readonly timers: JamTimers = browserTimers) {
    const gain = () => context.createGain();
    this.parts = { drums: gain(), bass: gain(), comp: gain() };
    this.applyMix();
  }

  get playing(): boolean { return this.timer !== null; }

  setVolume(part: JamPart, volume: number): void { this.volumes[part] = volume; this.applyMix(); }
  setMuted(part: JamPart, muted: boolean): void { this.muted[part] = muted; this.applyMix(); }

  private applyMix(): void {
    for (const part of ['drums', 'bass', 'comp'] as const) {
      const value = this.muted[part] ? 0 : this.volumes[part];
      const param = this.parts[part].gain;
      param.cancelScheduledValues(this.context.currentTime);
      param.setTargetAtTime(value, this.context.currentTime, 0.02);
    }
  }

  /** Replaces chords/groove/tempo while playing; takes effect from the next scheduled step. */
  update(setup: JamSetup): void { this.setup = setup; }

  start(setup: JamSetup, countInBars = 1): void {
    this.stop();
    this.setup = setup;
    const bus = this.context.createGain();
    bus.gain.value = 0.8;
    bus.connect(this.output);
    for (const node of Object.values(this.parts)) node.connect(bus);
    this.bus = bus;
    this.clock = startJamClock(this.context.currentTime, setup.groove, countInBars);
    this.history.length = 0;
    this.tick();
    this.timer = this.timers.setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) this.timers.clearInterval(this.timer);
    this.timer = null;
    this.clock = null;
    for (const source of this.sources) {
      try { source.stop(); } catch { /* not started or already stopped */ }
      source.disconnect();
    }
    this.sources.clear();
    for (const node of Object.values(this.parts)) node.disconnect();
    this.bus?.disconnect();
    this.bus = null;
    this.history.length = 0;
  }

  /** Step currently sounding (accounting for output latency), or null before the first one. */
  currentStep(): number | null {
    const heard = this.context.currentTime - (this.context.outputLatency ?? 0);
    let found: number | null = null;
    for (const item of this.history) if (item.time <= heard) found = item.step;
    return found;
  }

  private tick(): void {
    const setup = this.setup;
    if (!setup || !this.clock) return;
    if (this.context.state === 'closed') { this.stop(); return; }
    const result = advanceJamClock(this.clock, this.context.currentTime, LOOKAHEAD, stepSeconds(setup.bpm, setup.groove));
    this.clock = result.clock;
    for (const { step, time } of result.steps) {
      const events = step < 0 ? countInEvents(setup.groove, step, time) : stepEvents(setup, step, time);
      for (const event of events) this.play(event);
      this.history.push({ step, time });
    }
    while (this.history.length > 64) this.history.shift();
  }

  /** Starts a source, schedules its stop and keeps it until it ends so `stop()` can silence it. */
  private track(node: AudioScheduledSourceNode, startAt: number, stopAt: number): void {
    this.sources.add(node);
    node.onended = () => { this.sources.delete(node); node.disconnect(); };
    node.start(startAt);
    node.stop(stopAt);
  }

  private noiseBuffer(): AudioBuffer {
    this.noise ??= noiseBuffer(this.context);
    return this.noise;
  }

  private play(event: JamEvent): void {
    if (event.part === 'drums') this.drum(event.sound, event.time, event.velocity);
    else if (event.part === 'bass') this.bass(event.midi, event.time, event.duration, event.velocity);
    else this.comp(event.midis, event.time, event.duration, event.velocity, event.style);
  }

  private drum(sound: DrumSound, time: number, velocity: number): void {
    for (const { node, stopAt } of synthDrum(this.context, this.parts.drums, this.noiseBuffer(), sound, time, velocity)) this.track(node, time, stopAt);
  }
  private bass(midi: number, time: number, duration: number, velocity: number): void {
    const ctx = this.context;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = midiToFrequency(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    const gain = ctx.createGain();
    const peak = 0.45 * velocity;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(peak, time + 0.01);
    gain.gain.setTargetAtTime(peak * 0.6, time + 0.02, 0.15);
    gain.gain.setTargetAtTime(0.0001, time + duration, 0.02);
    osc.connect(filter).connect(gain).connect(this.parts.bass);
    this.track(osc, time, time + duration + 0.15);
  }

  private comp(midis: readonly number[], time: number, duration: number, velocity: number, style: JamSetup['comp']): void {
    const ctx = this.context;
    const pad = style === 'pad';
    const power = style === 'power';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = power ? 1600 : pad ? 1400 : 2600;
    filter.connect(this.parts.comp);
    const per = (power ? 0.16 : 0.11) * velocity / Math.sqrt(midis.length);
    midis.forEach((midi, index) => {
      const start = time + (style === 'strum' ? index * 0.012 : 0);
      const osc = ctx.createOscillator();
      osc.type = power ? 'sawtooth' : pad ? 'sine' : 'triangle';
      osc.frequency.value = midiToFrequency(midi);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(per, start + (pad ? 0.25 : 0.006));
      if (!pad) gain.gain.setTargetAtTime(per * 0.4, start + 0.02, 0.2);
      gain.gain.setTargetAtTime(0.0001, time + duration, pad ? 0.15 : 0.03);
      osc.connect(gain).connect(filter);
      this.track(osc, start, time + duration + (pad ? 0.8 : 0.2));
    });
  }
}

/** Half a second of deterministic noise for snares/hats (no Math.random so tests stay reproducible). */
export function noiseBuffer(context: BaseAudioContext): AudioBuffer {
  const length = Math.floor(context.sampleRate * 0.5);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 22222;
  for (let index = 0; index < length; index++) {
    seed = (seed * 16807) % 2147483647;
    data[index] = seed / 1073741823.5 - 1;
  }
  return buffer;
}

function envelope(context: BaseAudioContext, peak: number, start: number, attack: number, decay: number): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  return gain;
}

/**
 * One synthesized drum hit into `out`. Returns the source nodes (not yet started) with their stop time;
 * the caller starts and tracks them so it can silence them all on stop. Shared by Jam and imported songs.
 */
export function synthDrum(context: BaseAudioContext, out: AudioNode, noise: AudioBuffer, sound: DrumSound, time: number, velocity: number): { node: AudioScheduledSourceNode; stopAt: number }[] {
  if (sound === 'kick') {
    const osc = context.createOscillator();
    osc.frequency.setValueAtTime(140, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.12);
    osc.connect(envelope(context, 0.9 * velocity, time, 0.003, 0.25)).connect(out);
    return [{ node: osc, stopAt: time + 0.3 }];
  }
  if (sound === 'click' || sound === 'clickAccent') {
    const osc = context.createOscillator();
    osc.type = 'square';
    osc.frequency.value = sound === 'clickAccent' ? 1600 : 1100;
    osc.connect(envelope(context, 0.25, time, 0.002, 0.04)).connect(out);
    return [{ node: osc, stopAt: time + 0.06 }];
  }
  const source = context.createBufferSource();
  source.buffer = noise;
  const filter = context.createBiquadFilter();
  const settings = { snare: { type: 'bandpass', freq: 1800, peak: 0.5, decay: 0.16 }, hat: { type: 'highpass', freq: 7000, peak: 0.18, decay: 0.045 }, ride: { type: 'highpass', freq: 5000, peak: 0.12, decay: 0.35 } } as const;
  const setting = settings[sound];
  filter.type = setting.type;
  filter.frequency.value = setting.freq;
  source.connect(filter).connect(envelope(context, setting.peak * velocity, time, 0.002, setting.decay)).connect(out);
  const nodes: { node: AudioScheduledSourceNode; stopAt: number }[] = [{ node: source, stopAt: time + setting.decay + 0.05 }];
  if (sound === 'snare') {
    const body = context.createOscillator();
    body.type = 'triangle';
    body.frequency.value = 190;
    body.connect(envelope(context, 0.3 * velocity, time, 0.002, 0.08)).connect(out);
    nodes.push({ node: body, stopAt: time + 0.12 });
  }
  return nodes;
}