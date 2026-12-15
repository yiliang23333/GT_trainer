/**
 * Streaming WSOLA for one contiguous source region. One alignment decision per hop for the
 * entire band, including muted tracks. The absolute output frame (not the previous match)
 * anchors each search, so local corrections never accumulate into tempo drift.
 */
export class StemStretch {
  private readonly hop: number;
  private readonly radius: number;
  private readonly guide: Float32Array;
  private readonly tail: Float32Array;
  private readonly fade: Float32Array;
  private previous = 0;
  private frame = 0;

  constructor(
    private readonly tracks: readonly Float32Array[],
    rate: number,
    private readonly speed: number,
    private readonly start: number,
    private readonly end: number
  ) {
    this.hop = Math.round(rate * 0.02);
    this.radius = Math.round(rate * 0.012);
    this.guide = new Float32Array(this.hop + 2 * this.radius);
    this.tail = new Float32Array(this.hop);
    this.fade = Float32Array.from({ length: this.hop }, (_, i) => 0.5 - 0.5 * Math.cos(Math.PI * i / this.hop));
  }

  get blockSize(): number { return 8 * this.hop; }

  /** Render whole hops except for the last block at EOF or B. Short stems are zero-padded. */
  render(outputs: readonly Float32Array[]): void {
    const length = outputs[0]!.length;
    for (let offset = 0; offset < length; offset += this.hop) {
      const take = Math.min(this.hop, length - offset);
      const next = this.frame === 0 ? this.start : this.match(take);
      for (let track = 0; track < this.tracks.length; track++) {
        const input = this.tracks[track]!;
        const out = outputs[track]!;
        for (let i = 0; i < take; i++) {
          const sample = next + i < this.end ? input[next + i] ?? 0 : 0;
          const past = this.previous + i;
          const weight = this.frame === 0 || past >= this.end ? 1 : this.fade[i]!;
          out[offset + i] = sample * weight + (input[past] ?? 0) * (1 - weight);
        }
      }
      this.previous = next + this.hop;
      this.frame += take;
    }
  }

  private match(take: number): number {
    const target = this.start + Math.round((this.frame + take) * this.speed) - take;
    const lo = Math.max(this.start, target - this.radius);
    const hi = Math.min(this.end - take, target + this.radius);
    if (hi <= lo || this.previous >= this.end) return Math.max(this.start, Math.min(this.end - take, target));

    // Downsample the correlation search, not the output. Summing the guide once keeps the
    // expensive search independent of stem count. Refine around the best coarse lag.
    const guide = this.guide;
    const count = Math.min(take, this.end - this.previous);
    const stride = Math.max(1, Math.floor(this.hop / 150));
    const step = Math.max(1, Math.floor(this.hop / 80));
    let energy = 0;
    const tail = this.tail;
    tail.fill(0);
    let strongest: Float32Array | undefined;
    let strongestPower = 0;
    for (const track of this.tracks) {
      let power = 0;
      for (let i = 0; i < count; i += step) {
        const value = track[this.previous + i] ?? 0;
        tail[i]! += value;
        power += value * value;
      }
      if (power > strongestPower) { strongest = track; strongestPower = power; }
    }
    for (let i = 0; i < count; i += step) energy += tail[i]! ** 2;
    let best = Math.min(hi, Math.max(lo, target));
    // Opposite-polarity tracks can cancel in the guide even when soloed audio is loud.
    if (strongest && energy < strongestPower * 0.01) {
      for (let i = 0; i < count; i += step) tail[i] = strongest[this.previous + i] ?? 0;
      energy = strongestPower;
      guide.fill(0);
      guide.set(strongest.subarray(lo, hi + count));
    } else {
      guide.fill(0);
      for (const track of this.tracks) {
        const limit = Math.min(hi + count, track.length);
        for (let i = lo; i < limit; i++) guide[i - lo]! += track[i]!;
      }
    }
    if (energy < 1e-10) return best;
    let score = -Infinity;
    const compare = (lag: number) => {
      let cross = 0, power = 0;
      for (let i = 0; i < count; i += step) {
        const v = guide[lag - lo + i]!;
        cross += v * tail[i]!;
        power += v * v;
      }
      const quality = 2 * cross / (energy + power) - 0.08 * Math.abs(lag - target) / this.radius;
      if (quality > score) { score = quality; best = lag; }
    };
    for (let lag = lo; lag <= hi; lag += stride) compare(lag);
    const center = best;
    for (let lag = Math.max(lo, center - stride); lag <= Math.min(hi, center + stride); lag++) compare(lag);
    return best;
  }
}
