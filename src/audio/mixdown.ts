import { wavHeader, writePcm } from './studioDsp';
import { StemStretch } from './stemPlayerStretch';
import { memoryVerdict } from './stems';

/** Keep only the optional PCM16 mix, not another full float take. */
export class JamMix {
  private parts: ArrayBuffer[] = [];
  private frames = 0;
  private next?: number;
  private audible = false;
  private failure?: 'limit' | 'missing';
  padded = false;

  /** A skipped render quantum has known timestamps. Preserve its duration in both WAVs. */
  padGap(frame: number, rate: number) {
    if (this.failure || this.next === undefined) return;
    const missing = frame - this.next;
    if (missing <= 0 || missing > rate / 4) return;
    const silence = new Float32Array(missing);
    this.append(silence, this.next, silence);
    this.padded = true;
    return silence;
  }

  append(solo: Float32Array, frame: number, band?: Float32Array) {
    if (this.failure) return;
    if (!band || band.length !== solo.length || (this.next !== undefined && frame !== this.next)) {
      this.failure = 'missing';
    } else if ((this.frames + solo.length) * 2 > 20e6) {
      this.failure = 'limit';
    } else {
      const mixed = new Float32Array(solo.length);
      for (let i = 0; i < solo.length; i++) {
        if (Math.abs(band[i]!) > 0.0001) this.audible = true;
        mixed[i] = (solo[i]! + band[i]!) * 0.5;
      }
      const pcm = new ArrayBuffer(mixed.length * 2);
      writePcm(new DataView(pcm), mixed);
      this.parts.push(pcm);
      this.next = frame + solo.length;
      this.frames += solo.length;
      return;
    }
    this.parts = [];
  }

  finish(frames: number, rate: number): Blob | 'limit' | 'missing' {
    if (this.failure) return this.failure;
    if (!this.audible || frames !== this.frames) return 'missing';
    return new Blob([wavHeader(frames, rate), ...this.parts], { type: 'audio/wav' });
  }
}

export interface MixRange { from: number; end: number; speed: number; phone: boolean }
type Track = Pick<AudioBuffer, 'sampleRate' | 'length' | 'getChannelData'>;

/** One pass through the selected region, before monitor volume. Never allocate a full float mix. */
export async function mixStems(buffers: readonly Track[], gains: readonly number[],
  { from, end, speed, phone }: MixRange, signal: AbortSignal, progress: (percent: number) => void) {
  const rate = buffers[0]?.sampleRate;
  if (!rate || buffers.length !== gains.length || buffers.some(b => b.sampleRate !== rate) ||
      !gains.every(g => Number.isFinite(g) && g >= 0 && g <= 1.5) || !gains.some(g => g > 0) ||
      !(from >= 0 && end > from && end <= Math.max(...buffers.map(b => b.length / rate))) ||
      !(speed >= 0.5 && speed <= 1)) throw new RangeError('Invalid stem mix');
  const frames = Math.round((end - from) * rate / speed);
  const bytes = frames * 2 + 44;
  const decoded = buffers.reduce((sum, b) => sum + b.length * 4, 0);
  const working = (buffers.length + 1) * Math.max(8192, Math.round(rate * 0.02) * 8) * 4;
  if (frames < 1 || buffers.length > 24 || working > 8e6 || bytes > (phone ? 32e6 : 96e6) ||
      memoryVerdict(decoded + 2 * bytes + working, phone) === 'tooLarge') throw new RangeError('Mix exceeds budget');
  const start = Math.round(from * rate);
  const inputs = buffers.map(b => b.getChannelData(0));
  const stretch = speed === 1 ? null : new StemStretch(inputs, rate, speed, start, Math.round(end * rate));
  const size = stretch?.blockSize ?? 8192;
  const scratch = stretch ? inputs.map(() => new Float32Array(size)) : [];
  const mixed = new Float32Array(size);
  const parts = [wavHeader(frames, rate)];
  let clipped = false;
  let last = performance.now();
  for (let offset = 0; offset < frames; offset += size) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const length = Math.min(frames - offset, size);
    if (stretch) stretch.render(scratch.map(s => s.subarray(0, length)));
    mixed.fill(0);
    for (let i = 0; i < inputs.length; i++) {
      const gain = gains[i]!;
      if (!gain) continue;
      const source = stretch ? scratch[i]! : inputs[i]!.subarray(start + offset, start + offset + length);
      for (let j = 0; j < length && j < source.length; j++) mixed[j]! += source[j]! * gain;
    }
    const pcm = new ArrayBuffer(length * 2);
    const block = mixed.subarray(0, length);
    if (!clipped && block.some(s => Math.abs(s) > 1)) clipped = true;
    writePcm(new DataView(pcm), block);
    parts.push(pcm);
    if (performance.now() - last >= 12) {
      progress(Math.floor((offset + length) * 100 / frames));
      await new Promise(resolve => setTimeout(resolve, 0));
      last = performance.now();
    }
  }
  return { blob: new Blob(parts, { type: 'audio/wav' }), clipped };
}
