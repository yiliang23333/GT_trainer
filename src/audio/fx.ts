/**
 * Pure description of the amp + effects chain (no Web Audio here): settings shape, ranges, defaults,
 * validation/migration and the parameter mappings used by AmpChain. Everything is unit-testable.
 */

import { parseIR, type CabinetIR } from './cabinetIR';

export type PedalType = 'overdrive' | 'distortion';
export const CABINETS = ['original', 'open', 'closed'] as const;
export type Cabinet = typeof CABINETS[number];
export interface GateSettings { on: boolean; threshold: number }
export interface EqSettings { bass: number; mid: number; treble: number }
export interface CompSettings { on: boolean; sustain: number; level: number }
export interface PedalSettings { on: boolean; type: PedalType; gain: number; tone: number; level: number }
export interface DelaySettings { on: boolean; time: number; feedback: number; mix: number }
export interface ReverbSettings { on: boolean; decay: number; mix: number }

export interface AmpSettings {
  /** Master switch for the whole chain (off = dry signal). */
  enabled: boolean;
  drive: number;
  tone: number;
  level: number;
  cab: Cabinet;
  ir?: CabinetIR;
  gate: GateSettings;
  eq: EqSettings;
  comp: CompSettings;
  pedal: PedalSettings;
  delay: DelaySettings;
  reverb: ReverbSettings;
}
/** Everything a preset stores: the full chain minus the master switch. */
export type AmpTone = Omit<AmpSettings, 'enabled'>;

export const FX_IDS = ['gate', 'comp', 'pedal', 'delay', 'reverb'] as const;
export type FxId = typeof FX_IDS[number];

export const RANGES = {
  drive: [0, 10], tone: [0, 10], level: [-24, 6],
  eq: [-12, 12],
  gateThreshold: [-80, -12],
  compSustain: [0, 10], compLevel: [-12, 12],
  pedalGain: [0, 10], pedalTone: [0, 10], pedalLevel: [-24, 6],
  delayTime: [60, 1000], delayFeedback: [0, 0.85], mix: [0, 1],
  reverbDecay: [0.3, 4]
} as const satisfies Record<string, readonly [number, number]>;

export const FLAT_EQ: EqSettings = { bass: 0, mid: 0, treble: 0 };
/** Effects as they were before this chain existed: off and neutral, so old saved tones sound unchanged. */
export const FX_OFF = {
  cab: 'original',
  gate: { on: false, threshold: -50 },
  eq: FLAT_EQ,
  comp: { on: false, sustain: 4, level: 0 },
  pedal: { on: false, type: 'overdrive', gain: 4, tone: 5, level: 0 },
  delay: { on: false, time: 380, feedback: 0.3, mix: 0.25 },
  reverb: { on: false, decay: 1.5, mix: 0.2 }
} as const satisfies Pick<AmpSettings, 'cab' | 'eq' | FxId>;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown, [min, max]: readonly [number, number], fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
const bool = (value: unknown, fallback: boolean) => typeof value === 'boolean' ? value : fallback;

/** Validates one stored tone field by field. Missing effects (older saves) become "off", never the new defaults. */
export function parseAmpTone(value: unknown, fallback: AmpTone): AmpTone {
  if (!isObject(value)) return fallback;
  const gate = isObject(value.gate) ? value.gate : {};
  const eq = isObject(value.eq) ? value.eq : {};
  const comp = isObject(value.comp) ? value.comp : {};
  const pedal = isObject(value.pedal) ? value.pedal : {};
  const delay = isObject(value.delay) ? value.delay : {};
  const reverb = isObject(value.reverb) ? value.reverb : {};
  const ir = parseIR(value.ir);
  return {
    ...(ir ? { ir } : {}),
    drive: num(value.drive, RANGES.drive, fallback.drive),
    tone: num(value.tone, RANGES.tone, fallback.tone),
    level: num(value.level, RANGES.level, fallback.level),
    cab: CABINETS.find(cab => cab === value.cab) ?? FX_OFF.cab,
    gate: { on: bool(gate.on, false), threshold: num(gate.threshold, RANGES.gateThreshold, FX_OFF.gate.threshold) },
    eq: { bass: num(eq.bass, RANGES.eq, 0), mid: num(eq.mid, RANGES.eq, 0), treble: num(eq.treble, RANGES.eq, 0) },
    comp: { on: bool(comp.on, false), sustain: num(comp.sustain, RANGES.compSustain, FX_OFF.comp.sustain), level: num(comp.level, RANGES.compLevel, 0) },
    pedal: {
      on: bool(pedal.on, false),
      type: pedal.type === 'distortion' ? 'distortion' : 'overdrive',
      gain: num(pedal.gain, RANGES.pedalGain, FX_OFF.pedal.gain),
      tone: num(pedal.tone, RANGES.pedalTone, FX_OFF.pedal.tone),
      level: num(pedal.level, RANGES.pedalLevel, 0)
    },
    delay: {
      on: bool(delay.on, false),
      time: num(delay.time, RANGES.delayTime, FX_OFF.delay.time),
      feedback: num(delay.feedback, RANGES.delayFeedback, FX_OFF.delay.feedback),
      mix: num(delay.mix, RANGES.mix, FX_OFF.delay.mix)
    },
    reverb: { on: bool(reverb.on, false), decay: num(reverb.decay, RANGES.reverbDecay, FX_OFF.reverb.decay), mix: num(reverb.mix, RANGES.mix, FX_OFF.reverb.mix) }
  };
}

export function parseAmpSettings(value: unknown, fallback: AmpSettings): AmpSettings {
  if (!isObject(value)) return fallback;
  const { enabled: _enabled, ...tone } = fallback;
  return { enabled: bool(value.enabled, fallback.enabled), ...parseAmpTone(value, tone) };
}

export function toneOf({ enabled: _enabled, ...tone }: AmpSettings): AmpTone {
  return structuredClone(tone);
}

/** True when two tones sound the same (every knob and switch compared; the master switch is ignored). */
export function sameTone(a: AmpTone, b: AmpTone): boolean {
  const close = (x: number, y: number) => Math.abs(x - y) < 1e-6;
  const flat = (tone: AmpTone): (number | boolean | string)[] => [
    tone.drive, tone.tone, tone.level, tone.eq.bass, tone.eq.mid, tone.eq.treble,
    tone.cab, tone.ir?.on ?? false, tone.ir?.rate ?? 0, tone.ir?.bits ?? 0, tone.ir?.pcm ?? '', tone.gate.on, tone.gate.threshold,
    tone.comp.on, tone.comp.sustain, tone.comp.level,
    tone.pedal.on, tone.pedal.type, tone.pedal.gain, tone.pedal.tone, tone.pedal.level,
    tone.delay.on, tone.delay.time, tone.delay.feedback, tone.delay.mix,
    tone.reverb.on, tone.reverb.decay, tone.reverb.mix
  ];
  const left = flat(a);
  const right = flat(b);
  return left.every((value, index) => {
    const other = right[index];
    return typeof value === 'number' && typeof other === 'number' ? close(value, other) : value === other;
  });
}

// ---- Parameter mappings ----

/** Speaker voicing in dB before the existing tone low-pass. Zero gains restore its original response. */
export const CAB_VOICING = {
  original: { body: 0, presence: 0, highs: 0 },
  open: { body: -2, presence: 2, highs: -2 },
  closed: { body: 3, presence: -1, highs: -5 }
} satisfies Record<Cabinet, Record<'body' | 'presence' | 'highs', number>>;

/** Two soft knees: detect peaks around the threshold, then open on a small fraction of sustained activity. */
export function gateCurve(stage: 'detector' | 'envelope'): Float32Array {
  const [start, end] = stage === 'detector' ? [0.8, 1] : [0.004, 0.04];
  return Float32Array.from({ length: 4097 }, (_, i) => {
    const x = i / 2048 - 1;
    const input = stage === 'detector' ? Math.abs(x) : x;
    const t = Math.max(0, Math.min(1, (input - start) / (end - start)));
    return t * t * (3 - 2 * t);
  });
}

/** Compressor: more sustain = lower threshold and higher ratio, with automatic make-up so the level stays similar. */
export function compParams(sustain: number, levelDb: number): { threshold: number; ratio: number; makeupDb: number } {
  const s = Math.min(10, Math.max(0, sustain));
  const threshold = -10 - 3.5 * s;
  const ratio = 2 + 0.8 * s;
  const makeupDb = -threshold * (1 - 1 / ratio) * 0.5 + levelDb;
  return { threshold, ratio, makeupDb };
}

/** Pedal pre-gain in dB: overdrive is a gentle boost, distortion pushes much harder. */
export function pedalGainDb(type: PedalType, gain: number): number {
  const g = Math.min(10, Math.max(0, gain));
  return type === 'overdrive' ? 2 + g * 2.2 : 8 + g * 3;
}

/** Pedal tone low-pass, 1.5–8 kHz. */
export function pedalToneHz(tone: number): number {
  return 1500 * Math.pow(8000 / 1500, Math.min(10, Math.max(0, tone)) / 10);
}

/**
 * Overdrive: soft, slightly asymmetric clipping (adds even harmonics, stays touch-sensitive).
 * Distortion: harder clipping with a flatter top. Both are odd-length, monotonic and bounded to ±1.
 */
export function pedalCurve(type: PedalType, length = 2049): Float32Array {
  const curve = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const x = (i / (length - 1)) * 2 - 1;
    let y: number;
    if (type === 'overdrive') {
      const bias = 0.1;
      y = Math.tanh(1.5 * (x + bias)) - Math.tanh(1.5 * bias);
      y /= Math.tanh(1.5 * (1 + bias)) - Math.tanh(1.5 * bias);
    } else {
      y = Math.sign(x) * (1 - Math.exp(-4 * Math.abs(x)));
      y /= 1 - Math.exp(-4);
    }
    curve[i] = Math.max(-1, Math.min(1, y));
  }
  return curve;
}

/** Delay feedback is capped below 0.85 so repeats always die away (no runaway self-oscillation). */
export function safeFeedback(feedback: number): number {
  return Number.isFinite(feedback) ? Math.min(RANGES.delayFeedback[1], Math.max(0, feedback)) : 0;
}

export function delaySeconds(ms: number): number {
  return Math.min(RANGES.delayTime[1], Math.max(RANGES.delayTime[0], ms)) / 1000;
}

/**
 * Deterministic stereo impulse for the reverb: decorrelated noise with an exponential decay that falls 60 dB
 * over `decay` seconds and a short fade-in. A seeded generator keeps the sound identical between visits.
 */
export function reverbImpulse(sampleRate: number, decay: number, seed = 1): [Float32Array, Float32Array] {
  const seconds = Math.min(RANGES.reverbDecay[1], Math.max(RANGES.reverbDecay[0], decay));
  const length = Math.max(1, Math.round(sampleRate * seconds));
  let state = seed >>> 0 || 1;
  const random = () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    return state / 0xffffffff * 2 - 1;
  };
  const fadeIn = Math.max(1, Math.round(sampleRate * 0.004));
  const channels: [Float32Array, Float32Array] = [new Float32Array(length), new Float32Array(length)];
  for (let i = 0; i < length; i++) {
    const envelope = Math.pow(10, (-3 * i) / length) * Math.min(1, i / fadeIn);
    channels[0][i] = random() * envelope;
    channels[1][i] = random() * envelope;
  }
  return channels;
}
