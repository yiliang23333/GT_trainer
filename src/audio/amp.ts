import { dbToGain, driveCurve, driveGain, toneCutoff } from './studioDsp';

export type ChannelMode = 'mix' | '1' | '2';
export interface AmpSettings { enabled: boolean; drive: number; tone: number; level: number }

export const DEFAULT_AMP: AmpSettings = { enabled: true, drive: 6, tone: 5, level: -6 };

/**
 * Basic amp with bypass, shared by the Studio and the global practice input:
 *   in ├→ HPF 90 Hz → drive → tanh shaper (4x) → cab low-pass → level ┐
 *      └→ bypass ─────────────────────────────────────────────────────┴→ out
 */
export class AmpChain {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly ampGain: GainNode;
  private readonly bypassGain: GainNode;
  private readonly drive: GainNode;
  private readonly cab: BiquadFilterNode;
  private readonly level: GainNode;

  constructor(private readonly context: BaseAudioContext, settings: AmpSettings = DEFAULT_AMP) {
    const gain = (value: number) => { const node = context.createGain(); node.gain.value = value; return node; };
    this.input = gain(1);
    this.output = gain(1);
    this.ampGain = gain(0);
    this.bypassGain = gain(1);
    const highpass = context.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 90;
    this.drive = gain(1);
    const shaper = context.createWaveShaper();
    shaper.curve = driveCurve() as Float32Array<ArrayBuffer>;
    shaper.oversample = '4x';
    this.cab = context.createBiquadFilter();
    this.cab.type = 'lowpass';
    this.cab.Q.value = 0.9;
    this.level = gain(1);
    this.input.connect(this.bypassGain).connect(this.output);
    this.input.connect(highpass).connect(this.drive).connect(shaper).connect(this.cab).connect(this.level).connect(this.ampGain).connect(this.output);
    this.set(settings);
  }

  private ramp(param: AudioParam, value: number): void {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, 0.015);
  }

  set(settings: AmpSettings): void {
    this.ramp(this.ampGain.gain, settings.enabled ? 1 : 0);
    this.ramp(this.bypassGain.gain, settings.enabled ? 0 : 1);
    this.ramp(this.drive.gain, driveGain(settings.drive));
    this.ramp(this.cab.frequency, toneCutoff(settings.tone));
    this.ramp(this.level.gain, dbToGain(settings.level));
  }
}
