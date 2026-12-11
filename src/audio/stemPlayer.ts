import { noiseBuffer, synthDrum } from './jamPlayer';
import { drumHits, songSegments, songTimeAt, type ChartBar, type LoopRange, type SongTiming } from './stems';

export interface StemTimers {
  setInterval: (callback: () => void, ms: number) => number;
  clearInterval: (id: number) => void;
}
const browserTimers: StemTimers = {
  setInterval: (callback, ms) => window.setInterval(callback, ms),
  clearInterval: id => window.clearInterval(id)
};

const LOOKAHEAD = 0.2;
const TICK_MS = 25;
const START_DELAY = 0.1;

export interface PlayOptions {
  from: number;
  loop: LoopRange | null;
  countInBeats: number;
  timing: SongTiming;
  chart: readonly ChartBar[];
  repeat: boolean;
}

/**
 * Plays decoded stems in sync: every source is an AudioBufferSourceNode started at the same `when` and
 * offset on one AudioContext, so the stems stay sample-aligned (all buffers share one sample rate). The
 * A–B loop uses the sources' own loopStart/loopEnd, and the generated drums are scheduled on the same
 * clock from the chord chart. `stop()` stops every source and clears its only timer.
 */
export class StemPlayer {
  private readonly gains: GainNode[] = [];
  private readonly drumGain: GainNode;
  private readonly clickGain: GainNode;
  private readonly bus: GainNode;
  private buffers: AudioBuffer[] = [];
  private sources: AudioBufferSourceNode[] = [];
  private readonly extras = new Set<AudioScheduledSourceNode>();
  private timer: number | null = null;
  private noise: AudioBuffer | null = null;
  private options: PlayOptions | null = null;
  private startAt = 0;
  private scheduledTo = 0;
  private drumsOn = false;
  onEnded: (() => void) | null = null;

  constructor(private readonly context: AudioContext, output: AudioNode, private readonly timers: StemTimers = browserTimers) {
    this.bus = context.createGain();
    this.bus.connect(output);
    this.drumGain = context.createGain();
    this.drumGain.gain.value = 0;
    this.drumGain.connect(this.bus);
    this.clickGain = context.createGain();
    this.clickGain.gain.value = 0.8;
    this.clickGain.connect(this.bus);
  }

  get playing(): boolean { return this.options !== null; }
  get duration(): number { return Math.max(0, ...this.buffers.map(buffer => buffer.duration)); }

  setBuffers(buffers: AudioBuffer[]): void {
    this.stop();
    for (const gain of this.gains) gain.disconnect();
    this.gains.length = 0;
    this.buffers = buffers;
    for (let index = 0; index < buffers.length; index++) {
      const gain = this.context.createGain();
      gain.connect(this.bus);
      this.gains.push(gain);
    }
  }

  /** Effective per-stem gains (from `stemGains`), applied with a short ramp to avoid clicks. */
  setGains(values: readonly number[]): void {
    this.gains.forEach((gain, index) => {
      gain.gain.cancelScheduledValues(this.context.currentTime);
      gain.gain.setTargetAtTime(values[index] ?? 0, this.context.currentTime, 0.015);
    });
  }

  setDrums(on: boolean, volume: number): void {
    this.drumsOn = on;
    this.drumGain.gain.cancelScheduledValues(this.context.currentTime);
    this.drumGain.gain.setTargetAtTime(on ? volume : 0, this.context.currentTime, 0.015);
  }

  /** Chart/timing edits while playing take effect for drums not yet scheduled. */
  updateChart(timing: SongTiming, chart: readonly ChartBar[], repeat: boolean): void {
    if (this.options) this.options = { ...this.options, timing, chart, repeat };
  }

  play(options: PlayOptions): void {
    this.stop();
    const loop = options.loop;
    const from = loop && (options.from < loop.a || options.from >= loop.b) ? loop.a : Math.max(0, Math.min(options.from, this.duration));
    this.options = { ...options, from };
    const now = this.context.currentTime;
    const beat = 60 / options.timing.bpm;
    const count = Math.max(0, Math.round(options.countInBeats));
    for (let index = 0; index < count; index++) this.click(now + START_DELAY + index * beat, index === 0);
    this.startAt = now + START_DELAY + count * beat;
    this.sources = this.buffers.map((buffer, index) => {
      const source = this.context.createBufferSource();
      source.buffer = buffer;
      if (loop) {
        source.loop = true;
        source.loopStart = loop.a;
        source.loopEnd = loop.b;
      }
      source.connect(this.gains[index]!);
      source.start(this.startAt, from);
      return source;
    });
    this.scheduledTo = 0;
    this.tick();
    this.timer = this.timers.setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) this.timers.clearInterval(this.timer);
    this.timer = null;
    for (const source of [...this.sources, ...this.extras]) {
      try { source.stop(); } catch { /* not started or already stopped */ }
      source.disconnect();
    }
    this.sources = [];
    this.extras.clear();
    this.options = null;
  }

  /** Song position heard now (negative during the count-in), or null when stopped. */
  position(): number | null {
    if (!this.options) return null;
    const elapsed = this.context.currentTime - (this.context.outputLatency ?? 0) - this.startAt;
    if (elapsed < 0) return this.options.from + elapsed;
    return songTimeAt(elapsed, this.options.from, this.options.loop);
  }

  /** Start times of the sources, for tests that check the stems really start together. */
  get startTime(): number { return this.startAt; }

  dispose(): void {
    this.stop();
    for (const gain of this.gains) gain.disconnect();
    this.drumGain.disconnect();
    this.clickGain.disconnect();
    this.bus.disconnect();
  }

  private tick(): void {
    const options = this.options;
    if (!options) return;
    if (this.context.state === 'closed') { this.stop(); return; }
    const elapsedNow = this.context.currentTime - this.startAt;
    if (!options.loop && options.from + elapsedNow > this.duration + 0.05) {
      this.stop();
      this.onEnded?.();
      return;
    }
    if (!this.drumsOn) { this.scheduledTo = Math.max(this.scheduledTo, elapsedNow + LOOKAHEAD); return; }
    const from = Math.max(this.scheduledTo, elapsedNow, 0);
    const to = elapsedNow + LOOKAHEAD;
    if (to <= from) return;
    for (const segment of songSegments(from, to, options.from, options.loop)) {
      for (const hit of drumHits(options.chart, options.repeat, options.timing, segment.songFrom, segment.songTo)) {
        const time = this.startAt + segment.elapsedAt + (hit.time - segment.songFrom);
        for (const { node, stopAt } of synthDrum(this.context, this.drumGain, this.noiseBuffer(), hit.sound, time, hit.velocity)) this.track(node, time, stopAt);
      }
    }
    this.scheduledTo = to;
  }

  private click(time: number, accent: boolean): void {
    for (const { node, stopAt } of synthDrum(this.context, this.clickGain, this.noiseBuffer(), accent ? 'clickAccent' : 'click', time, 1)) this.track(node, time, stopAt);
  }

  private track(node: AudioScheduledSourceNode, startAt: number, stopAt: number): void {
    this.extras.add(node);
    node.onended = () => { this.extras.delete(node); node.disconnect(); };
    node.start(startAt);
    node.stop(stopAt);
  }

  private noiseBuffer(): AudioBuffer {
    this.noise ??= noiseBuffer(this.context);
    return this.noise;
  }
}

/**
 * Decodes one file to mono at `rate`. An OfflineAudioContext decodes straight to the target rate, so a phone
 * never holds the stereo full-rate copy of all stems at once; it falls back to the live context if needed.
 */
export async function decodeMono(data: ArrayBuffer, rate: number, fallback: BaseAudioContext): Promise<AudioBuffer> {
  let decoded: AudioBuffer;
  try {
    decoded = await new OfflineAudioContext(1, 1, rate).decodeAudioData(data.slice(0));
  } catch (error) {
    if (error instanceof DOMException && error.name === 'EncodingError') throw error;
    decoded = await fallback.decodeAudioData(data.slice(0));
  }
  if (decoded.numberOfChannels === 1) return decoded;
  const mono = new AudioBuffer({ length: decoded.length, numberOfChannels: 1, sampleRate: decoded.sampleRate });
  const out = mono.getChannelData(0);
  for (let channel = 0; channel < decoded.numberOfChannels; channel++) {
    const input = decoded.getChannelData(channel);
    for (let index = 0; index < out.length; index++) out[index]! += input[index]! / decoded.numberOfChannels;
  }
  return mono;
}
