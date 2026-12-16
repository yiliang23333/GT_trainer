export interface CabinetIR {
  on: boolean;
  rate: number;
  bits: 16 | 24;
  pcm: string;
}

export const MAX_IR_BYTES = 65536;
const rates = [44100, 48000, 88200, 96000];

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError('Invalid cabinet IR');
}

/** Read only the mono PCM payload. Never carry RIFF tags or the source path into a preset. */
export function readIR(wav: ArrayBuffer): CabinetIR {
  check(wav.byteLength >= 44 && wav.byteLength <= MAX_IR_BYTES);
  const view = new DataView(wav);
  const tag = (at: number) => String.fromCharCode(...new Uint8Array(wav, at, 4));
  check(tag(0) === 'RIFF' && tag(8) === 'WAVE' && view.getUint32(4, true) === wav.byteLength - 8);
  let rate = 0;
  let bits: 16 | 24 | undefined;
  let pcm = '';
  for (let at = 12; at < wav.byteLength;) {
    check(at + 8 <= wav.byteLength);
    const size = view.getUint32(at + 4, true);
    const start = at + 8;
    check(start + size <= wav.byteLength);
    if (tag(at) === 'fmt ') {
      check(!bits && size >= 16 && view.getUint16(start, true) === 1 && view.getUint16(start + 2, true) === 1);
      rate = view.getUint32(start + 4, true);
      const depth = view.getUint16(start + 14, true);
      check((depth === 16 || depth === 24) && view.getUint16(start + 12, true) === depth / 8 &&
        view.getUint32(start + 8, true) === rate * depth / 8);
      bits = depth;
    } else if (tag(at) === 'data') {
      check(!pcm && size > 0);
      let raw = '';
      for (let i = 0; i < size; i++) raw += String.fromCharCode(view.getUint8(start + i));
      pcm = btoa(raw);
    }
    at = start + size + (size % 2);
  }
  check(bits);
  const ir = { rate, bits, pcm, on: true };
  decodeIR(ir);
  return ir;
}

function decodeIR(ir: CabinetIR) {
  check(rates.includes(ir.rate) && (ir.bits === 16 || ir.bits === 24) && typeof ir.on === 'boolean' &&
    typeof ir.pcm === 'string' && ir.pcm.length <= 87384);
  const raw = atob(ir.pcm);
  const stride = ir.bits / 8;
  check(raw.length > 0 && raw.length <= MAX_IR_BYTES && raw.length % stride === 0 &&
    raw.length / stride <= ir.rate / 5 && btoa(raw) === ir.pcm);
  const samples = new Float32Array(raw.length / stride);
  for (let i = 0; i < samples.length; i++) {
    const p = i * stride;
    const low = raw.charCodeAt(p) | (raw.charCodeAt(p + 1) << 8);
    const value = stride === 2 ? low << 16 : (low << 8) | (raw.charCodeAt(p + 2) << 24);
    samples[i] = value / 2147483648;
  }
  check(samples.some(x => x !== 0));
  return samples;
}

export function parseIR(value: unknown): CabinetIR | null {
  if (!value || typeof value !== 'object' || !('rate' in value) || !('bits' in value) ||
      !('pcm' in value) || !('on' in value) || typeof value.rate !== 'number' ||
      (value.bits !== 16 && value.bits !== 24) || typeof value.pcm !== 'string' || typeof value.on !== 'boolean') return null;
  const ir: CabinetIR = { rate: value.rate, bits: value.bits, pcm: value.pcm, on: value.on };
  try { decodeIR(ir); } catch (error) {
    if (error instanceof RangeError || error instanceof DOMException) return null;
    throw error;
  }
  return ir;
}

/** Resample to the live context. L1 <= 1 bounds convolution peak by the input peak. */
export function cabinetKernel(ir: CabinetIR, rate: number) {
  const source = decodeIR(ir);
  const ratio = rate / ir.rate;
  const kernel = new Float32Array(Math.max(1, Math.ceil(source.length * ratio)));
  // Distribute each tap between adjacent destination frames, including when downsampling.
  for (let i = 0; i < source.length; i++) {
    const at = i * ratio;
    const index = Math.floor(at);
    const fraction = at - index;
    kernel[index]! += source[i]! * (1 - fraction);
    kernel[Math.min(index + 1, kernel.length - 1)]! += source[i]! * fraction;
  }
  const norm = kernel.reduce((sum, x) => sum + Math.abs(x), 0);
  if (norm > 1) for (let i = 0; i < kernel.length; i++) kernel[i]! /= norm;
  return kernel;
}
