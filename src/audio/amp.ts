import { dbToGain, driveCurve, driveGain, toneCutoff } from './studioDsp';
import { CLASSIC_ROCK } from './ampPresets';
import { cabinetKernel, type CabinetIR } from './cabinetIR';
import { CAB_VOICING, compParams, delaySeconds, gateCurve, pedalCurve, pedalGainDb, pedalToneHz, reverbImpulse, safeFeedback, type AmpSettings } from './fx';

export type { AmpSettings, AmpTone, PedalType, FxId } from './fx';
export type ChannelMode = 'mix' | '1' | '2';

/** New installs start on the Classic Rock preset (the original Rock core plus light EQ and room). */
export const DEFAULT_AMP: AmpSettings = { enabled: true, ...structuredClone(CLASSIC_ROCK) };

const RAMP = 0.015;

/**
 * Amp + effects with a master bypass, shared by the Studio and the global practice input (monitor/recording
 * branch only; pitch detection always taps the dry signal before this chain):
 *
 *   in ┬→ gate → comp* → pedal* → HPF 90 Hz → drive → tanh (4x) → EQ → cab + tone → level → delay+ → reverb+ ┬→ out
 *      └→ master bypass ─────────────────────────────────────────────────────────────────────────────────────────┘
 *   * in-line stages cross-fade between the effect and a direct path, so an effect that is off adds no processing delay.
 *   + send stages keep the dry signal and add a wet branch (gain 0 when off).
 */
export class AmpChain {
  readonly input: GainNode;
  readonly output: GainNode;
  private readonly chainGain: GainNode;
  private readonly bypassGain: GainNode;
  private readonly detector: GainNode;
  private readonly gateDepth: GainNode;
  private readonly gated: GainNode;
  // Compressor
  private readonly compOn: GainNode;
  private readonly compOff: GainNode;
  private readonly compressor: DynamicsCompressorNode;
  private readonly compMakeup: GainNode;
  // Pedal
  private readonly pedalOn: GainNode;
  private readonly pedalOff: GainNode;
  private readonly pedalPre: GainNode;
  private readonly pedalOd: GainNode;
  private readonly pedalDist: GainNode;
  private readonly pedalTone: BiquadFilterNode;
  private readonly pedalLevel: GainNode;
  // Amp
  private readonly drive: GainNode;
  private readonly bass: BiquadFilterNode;
  private readonly mid: BiquadFilterNode;
  private readonly treble: BiquadFilterNode;
  private readonly body: BiquadFilterNode;
  private readonly presence: BiquadFilterNode;
  private readonly highs: BiquadFilterNode;
  private readonly cab: BiquadFilterNode;
  private cabinetIR: CabinetIR | undefined;
  private cabinetNode?: ConvolverNode;
  private readonly level: GainNode;
  // Delay
  private readonly delay: DelayNode;
  private readonly delayFeedback: GainNode;
  private readonly delayWet: GainNode;
  // Reverb
  private readonly reverbIn: GainNode;
  private readonly reverbWet: GainNode;
  private convolver: ConvolverNode | null = null;
  private reverbDecay = -1;

  constructor(private readonly context: BaseAudioContext, settings: AmpSettings = DEFAULT_AMP) {
    const gain = (value: number) => { const node = context.createGain(); node.gain.value = value; return node; };
    const filter = (type: BiquadFilterType, frequency: number, q = 0.7) => {
      const node = context.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = q;
      return node;
    };
    const shaper = (curve: Float32Array, oversample: OverSampleType) => {
      const node = context.createWaveShaper();
      node.curve = curve as Float32Array<ArrayBuffer>;
      node.oversample = oversample;
      return node;
    };
    this.input = gain(1);
    this.output = gain(1);
    this.chainGain = gain(0);
    this.bypassGain = gain(1);
    this.input.connect(this.bypassGain).connect(this.output);

    // Only the control signal is filtered; no lookahead or buffering of the guitar.
    // A critically damped 12 Hz detector and low opening knee give fast attack and ~100 ms release.
    // AudioParam adds its input to the base gain: (1 - depth) + depth * envelope.
    this.gated = gain(1);
    this.detector = gain(1);
    this.gateDepth = gain(0);
    this.input.connect(this.gated);
    this.input.connect(this.detector).connect(shaper(gateCurve('detector'), 'none'))
      .connect(filter('lowpass', 12, -6.02)).connect(shaper(gateCurve('envelope'), 'none'))
      .connect(this.gateDepth).connect(this.gated.gain);

    // Compressor (in-line)
    const compOut = gain(1);
    this.compOn = gain(0);
    this.compOff = gain(1);
    this.compressor = context.createDynamicsCompressor();
    this.compressor.knee.value = 6;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.15;
    this.compMakeup = gain(1);
    this.gated.connect(this.compOff).connect(compOut);
    this.gated.connect(this.compressor).connect(this.compMakeup).connect(this.compOn).connect(compOut);

    // Pedal (in-line); two shapers are cross-faded rather than swapping a curve while running.
    const pedalOut = gain(1);
    this.pedalOn = gain(0);
    this.pedalOff = gain(1);
    this.pedalPre = gain(1);
    this.pedalOd = gain(1);
    this.pedalDist = gain(0);
    this.pedalTone = filter('lowpass', 4000);
    this.pedalLevel = gain(1);
    compOut.connect(this.pedalOff).connect(pedalOut);
    const pedalHp = filter('highpass', 120);
    compOut.connect(pedalHp).connect(this.pedalPre);
    this.pedalPre.connect(shaper(pedalCurve('overdrive'), '2x')).connect(this.pedalOd).connect(this.pedalTone);
    this.pedalPre.connect(shaper(pedalCurve('distortion'), '2x')).connect(this.pedalDist).connect(this.pedalTone);
    this.pedalTone.connect(this.pedalLevel).connect(this.pedalOn).connect(pedalOut);

    // Amp core with 3-band EQ after the preamp clipping, like a typical tone stack.
    this.drive = gain(1);
    this.bass = filter('lowshelf', 120);
    this.mid = filter('peaking', 750, 0.8);
    this.treble = filter('highshelf', 3000);
    this.body = filter('peaking', 125, 1.1);
    this.presence = filter('peaking', 2000, 0.9);
    this.highs = filter('highshelf', 3800);
    this.cab = filter('lowpass', 4000, 0.9);
    this.level = gain(1);
    pedalOut.connect(filter('highpass', 90)).connect(this.drive).connect(shaper(driveCurve(), '4x'))
      .connect(this.bass).connect(this.mid).connect(this.treble)
      .connect(this.body).connect(this.presence).connect(this.highs).connect(this.cab).connect(this.level);

    // Delay (send): a low-pass in the feedback loop darkens each repeat.
    const delayOut = gain(1);
    this.delay = context.createDelay(1.2);
    this.delayFeedback = gain(0);
    this.delayWet = gain(0);
    const repeatTone = filter('lowpass', 4500);
    this.level.connect(delayOut);
    this.level.connect(this.delay);
    this.delay.connect(repeatTone).connect(this.delayFeedback).connect(this.delay);
    this.delay.connect(this.delayWet).connect(delayOut);

    // Reverb (send)
    this.reverbIn = gain(1);
    this.reverbWet = gain(0);
    delayOut.connect(this.chainGain);
    delayOut.connect(this.reverbIn);
    this.reverbWet.connect(this.chainGain);
    this.chainGain.connect(this.output);
    this.set(settings);
  }

  private ramp(param: AudioParam, value: number): void {
    const now = this.context.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(value, now, RAMP);
  }

  /** The impulse is only rebuilt when the decay changes, by swapping in a new convolver. */
  private setReverb(decay: number, on: boolean): void {
    if (!on || decay === this.reverbDecay) return;
    const [left, right] = reverbImpulse(this.context.sampleRate, decay);
    const buffer = this.context.createBuffer(2, left.length, this.context.sampleRate);
    buffer.copyToChannel(left as Float32Array<ArrayBuffer>, 0);
    buffer.copyToChannel(right as Float32Array<ArrayBuffer>, 1);
    const next = this.context.createConvolver();
    next.buffer = buffer;
    this.reverbIn.connect(next).connect(this.reverbWet);
    if (this.convolver) {
      this.reverbIn.disconnect(this.convolver);
      this.convolver.disconnect();
    }
    this.convolver = next;
    this.reverbDecay = decay;
  }

  private setCabinet(ir?: CabinetIR) {
    const old = this.cabinetIR;
    if (old?.pcm === ir?.pcm && old?.rate === ir?.rate && old?.bits === ir?.bits) return;
    if (ir) {
      const kernel = cabinetKernel(ir, this.context.sampleRate);
      const buffer = this.context.createBuffer(1, kernel.length, this.context.sampleRate);
      buffer.copyToChannel(kernel, 0);
      const next = this.context.createConvolver();
      next.normalize = false;
      next.buffer = buffer;
      this.treble.disconnect();
      this.cabinetNode?.disconnect();
      this.treble.connect(next).connect(this.cab);
      this.cabinetNode = next;
    } else {
      this.treble.disconnect();
      this.cabinetNode?.disconnect();
      this.cabinetNode = undefined;
      this.treble.connect(this.body);
    }
    this.cabinetIR = ir;
  }

  set(settings: AmpSettings): void {
    const { gate, comp, pedal, eq, delay, reverb } = settings;
    this.ramp(this.chainGain.gain, settings.enabled ? 1 : 0);
    this.ramp(this.bypassGain.gain, settings.enabled ? 0 : 1);

    this.ramp(this.detector.gain, 0.8 * dbToGain(-gate.threshold));
    this.ramp(this.gateDepth.gain, gate.on ? 1 : 0);
    this.ramp(this.gated.gain, gate.on ? 0 : 1);

    const compression = compParams(comp.sustain, comp.level);
    this.ramp(this.compressor.threshold, compression.threshold);
    this.ramp(this.compressor.ratio, compression.ratio);
    this.ramp(this.compMakeup.gain, dbToGain(compression.makeupDb));
    this.ramp(this.compOn.gain, comp.on ? 1 : 0);
    this.ramp(this.compOff.gain, comp.on ? 0 : 1);

    this.ramp(this.pedalPre.gain, dbToGain(pedalGainDb(pedal.type, pedal.gain)));
    this.ramp(this.pedalOd.gain, pedal.type === 'overdrive' ? 1 : 0);
    this.ramp(this.pedalDist.gain, pedal.type === 'distortion' ? 1 : 0);
    this.ramp(this.pedalTone.frequency, pedalToneHz(pedal.tone));
    this.ramp(this.pedalLevel.gain, dbToGain(pedal.level));
    this.ramp(this.pedalOn.gain, pedal.on ? 1 : 0);
    this.ramp(this.pedalOff.gain, pedal.on ? 0 : 1);

    this.ramp(this.drive.gain, driveGain(settings.drive));
    this.ramp(this.bass.gain, eq.bass);
    this.ramp(this.mid.gain, eq.mid);
    this.ramp(this.treble.gain, eq.treble);
    const voicing = CAB_VOICING[settings.cab];
    this.setCabinet(settings.enabled && settings.ir?.on ? settings.ir : undefined);
    this.ramp(this.body.gain, voicing.body);
    this.ramp(this.presence.gain, voicing.presence);
    this.ramp(this.highs.gain, voicing.highs);
    this.ramp(this.cab.frequency, toneCutoff(settings.tone));
    this.ramp(this.level.gain, dbToGain(settings.level));

    this.ramp(this.delay.delayTime, delaySeconds(delay.time));
    this.ramp(this.delayFeedback.gain, delay.on ? safeFeedback(delay.feedback) : 0);
    this.ramp(this.delayWet.gain, delay.on ? delay.mix : 0);

    this.setReverb(reverb.decay, reverb.on);
    this.ramp(this.reverbWet.gain, reverb.on ? reverb.mix : 0);
  }
}
