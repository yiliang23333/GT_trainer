import { noiseBuffer, synthDrum } from './jamPlayer';
import { StemStretch } from './stemPlayerStretch';
import { mixStems, type MixRange } from './mixdown';
import { drumHits, memoryVerdict, songSegments, songTimeAt, type ChartBar, type LoopRange, type SongTiming } from './stems';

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
  speed: number;
  phone: boolean;
  loop: LoopRange | null;
  countInBeats: number;
  timing: SongTiming;
  chart: readonly ChartBar[];
  repeat: boolean;
}

/**
 * Plays decoded stems in sync: every source is an AudioBufferSourceNode started at the same `when` and
 * offset on one AudioContext. At reduced speed a bounded queue of shared-timeline WSOLA blocks replaces
 * native looping. Chart, seek and loop positions always refer to the original recording.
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
  private blocks: Generator<{ when: number; buffers: AudioBuffer[] }> | null = null;
  private queuedUntil = 0;
  private nextShortLoop = Infinity;
  onEnded: (() => void) | null = null;
  onStretchFailed: ((position: number) => void) | null = null;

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

  exportMix(gains: number[], range: MixRange, signal: AbortSignal, progress: (percent: number) => void) {
    return mixStems(this.buffers, gains, range, signal, progress);
  }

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
    const beat = 60 / options.timing.bpm / options.speed;
    const count = Math.max(0, Math.round(options.countInBeats));
    for (let index = 0; index < count; index++) this.click(now + START_DELAY + index * beat, index === 0);
    this.startAt = now + START_DELAY + count * beat;
    if (options.speed !== 1) {
      this.blocks = this.stretchedBlocks(from, loop, options.speed, options.phone);
      this.queuedUntil = this.startAt;
    } else {
      this.sources = this.buffers.map((buffer, index) => {
        const source = this.context.createBufferSource();
        source.buffer = buffer;
        if (loop && buffer.duration >= loop.b) {
          source.loop = true;
          source.loopStart = loop.a;
          source.loopEnd = loop.b;
        } else if (loop && buffer.duration > loop.a) {
          // A native loop beyond a short stem's end wraps early. Restart it only at the band's A.
          this.nextShortLoop = this.startAt + loop.b - from;
        }
        source.connect(this.gains[index]!);
        source.start(this.startAt, from);
        return source;
      });
    }
    this.scheduledTo = 0;
    this.tick();
    if (this.playing) this.timer = this.timers.setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) this.timers.clearInterval(this.timer);
    this.timer = null;
    for (const source of [...this.sources, ...this.extras]) {
      try { source.stop(); } catch { /* not started or already stopped */ }
      source.disconnect();
    }
    this.sources = [];
    this.blocks = null;
    this.nextShortLoop = Infinity;
    this.extras.clear();
    this.options = null;
  }

  /** Keep the selected chord/cursor during count-in, including when starting mid-loop. */
  position(): number | null {
    if (!this.options) return null;
    const elapsed = this.context.currentTime - (this.context.outputLatency ?? 0) - this.startAt;
    return songTimeAt(Math.max(0, elapsed) * this.options.speed, this.options.from, this.options.loop);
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
    const elapsedNow = (this.context.currentTime - this.startAt) * options.speed;
    if (!options.loop && options.from + elapsedNow > this.duration + 0.05 * options.speed) {
      this.stop();
      this.onEnded?.();
      return;
    }
    if (this.blocks) {
      try {
        this.queueBlocks();
      } catch {
        const position = this.position() ?? options.from;
        this.stop();
        this.onStretchFailed?.(position);
        return;
      }
    }
    const loop = options.loop;
    if (loop && this.nextShortLoop < this.context.currentTime + LOOKAHEAD) {
      const period = loop.b - loop.a;
      this.nextShortLoop += Math.max(0, Math.floor((this.context.currentTime - this.nextShortLoop) / period)) * period;
      const when = Math.max(this.nextShortLoop, this.context.currentTime);
      const offset = loop.a + (when - this.nextShortLoop);
      this.buffers.forEach((buffer, index) => {
        if (buffer.duration > offset && buffer.duration < loop.b) this.startBlock(buffer, index, when, offset);
      });
      this.nextShortLoop += period;
    }
    const to = elapsedNow + LOOKAHEAD * options.speed;
    if (!this.drumsOn) { this.scheduledTo = Math.max(this.scheduledTo, to); return; }
    const from = Math.max(this.scheduledTo, elapsedNow, 0);
    if (to <= from) return;
    for (const segment of songSegments(from, to, options.from, options.loop)) {
      for (const hit of drumHits(options.chart, options.repeat, options.timing, segment.songFrom, segment.songTo)) {
        const time = this.startAt + (segment.elapsedAt + hit.time - segment.songFrom) / options.speed;
        for (const { node, stopAt } of synthDrum(this.context, this.drumGain, this.noiseBuffer(), hit.sound, time, hit.velocity)) this.track(node, time, stopAt);
      }
    }
    this.scheduledTo = to;
  }

  private *stretchedBlocks(from: number, loop: LoopRange | null, speed: number, phone: boolean) {
    const rate = this.buffers[0]!.sampleRate;
    // Cap both node churn and working PCM (one second including queued and playing blocks).
    const workingBytes = rate * (this.buffers.length + 1) * 4;
    const decoded = this.buffers.reduce((sum, buffer) => sum + buffer.length * 4, 0);
    if (!(speed >= 0.5 && speed < 1) || this.buffers.length > 24 || workingBytes > 8e6 ||
        memoryVerdict(decoded + workingBytes, phone) === 'tooLarge' ||
        this.buffers.some(buffer => buffer.sampleRate !== rate)) throw new Error('Unsupported stretch format');
    const tracks = this.buffers.map(buffer => buffer.getChannelData(0));
    const end = loop?.b ?? this.duration;
    let frame = 0;
    let boundary = (end - from) * rate / speed;
    do {
      const stretch = new StemStretch(tracks, rate, speed, Math.round(from * rate), Math.round(end * rate));
      // Round cumulative boundaries, not individual loop lengths (fractional frames must not drift).
      while (frame < Math.round(boundary)) {
        const length = Math.min(stretch.blockSize, Math.round(boundary) - frame);
        const buffers = tracks.map(() => this.context.createBuffer(1, length, rate));
        stretch.render(buffers.map(buffer => buffer.getChannelData(0)));
        yield { when: this.startAt + frame / rate, buffers };
        frame += length;
      }
      if (!loop) break;
      from = loop.a;
      boundary += (end - from) * rate / speed;
    } while (true);
  }

  private queueBlocks(): void {
    const horizon = this.context.currentTime + 0.48;
    while (this.blocks && this.queuedUntil < horizon) {
      const block = this.blocks.next();
      if (block.done) { this.blocks = null; return; }
      const { when, buffers } = block.value;
      if (when < this.context.currentTime) throw new Error('Stretch underrun');
      buffers.forEach((buffer, index) => this.startBlock(buffer, index, when));
      this.queuedUntil = when + buffers[0]!.duration;
    }
  }

  private startBlock(buffer: AudioBuffer, index: number, when: number, offset = 0): void {
    const node = this.context.createBufferSource();
    node.buffer = buffer;
    node.connect(this.gains[index]!);
    this.extras.add(node);
    node.onended = () => { this.extras.delete(node); node.disconnect(); };
    node.start(when, offset);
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
