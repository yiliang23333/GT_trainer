import type { InputInfo } from './studio';

export type SideHint = 'left' | 'right' | null;

/** Signal counts as present above -50 dBFS peak; a side counts as silent below -70 dBFS. */
const PRESENT_DB = -50;
const SILENT_DB = -70;

/**
 * Tracks recent left/right peaks and reports a side only after it has carried signal while the
 * other stayed silent for a while (a guitar plugged into Input 1 of a stereo interface).
 */
export class SideDetector {
  private left = 0;
  private right = 0;

  constructor(private readonly needed = 8) {}

  update(leftDb: number, rightDb: number): SideHint {
    if (leftDb > PRESENT_DB && rightDb < SILENT_DB) { this.left++; this.right = 0; }
    else if (rightDb > PRESENT_DB && leftDb < SILENT_DB) { this.right++; this.left = 0; }
    else if (leftDb > PRESENT_DB || rightDb > PRESENT_DB) { this.left = 0; this.right = 0; }
    return this.hint();
  }

  hint(): SideHint {
    if (this.left >= this.needed) return 'left';
    if (this.right >= this.needed) return 'right';
    return null;
  }

  reset(): void { this.left = 0; this.right = 0; }
}

/** Replaces possessive owner names in device labels ("Anna’s AirPods" → "[name]’s AirPods"). */
export function redactLabel(label: string): string {
  return label.replace(/[\p{L}\p{N}_-]+(['’]s)\b/gu, '[name]$1');
}

export interface DiagnosticsInput {
  info: InputInfo;
  latency: { baseMs: number; outputMs: number; inputMs: number };
  channel: 'mix' | '1' | '2';
  hint: SideHint;
  userAgent: string;
  secure: boolean;
}

const yesNo = (value: boolean | null) => value === null ? 'unknown' : value ? 'on' : 'off';

/**
 * Plain-text report for support or the hardware checklist. Device labels and ids are never included:
 * users can rename inputs (e.g. after themselves), so redaction cannot guarantee privacy.
 */
export function diagnosticsText({ info, latency, channel, hint, userAgent, secure }: DiagnosticsInput): string {
  return [
    'GT Trainer device check',
    'Device: Audio input (name omitted for privacy)',
    `Channels: ${info.channels}  Channel used: ${channel}`,
    `Context sample rate: ${info.sampleRate} Hz  Device sample rate: ${info.trackSampleRate ?? 'unknown'}${info.trackSampleRate ? ' Hz' : ''}`,
    `Latency estimate (browser-reported, not measured): base ${latency.baseMs} ms, output ${latency.outputMs} ms, input ${latency.inputMs} ms`,
    `Echo cancellation: ${yesNo(info.processing.echoCancellation)}  Noise suppression: ${yesNo(info.processing.noiseSuppression)}  Auto gain: ${yesNo(info.processing.autoGainControl)}`,
    `One-sided signal: ${hint ?? 'none detected'}`,
    `Secure context: ${secure ? 'yes' : 'no'}`,
    `Browser: ${userAgent}`
  ].join('\n');
}

/** Processing flags that are still on (they colour or gate a guitar signal). Unknown counts as not confirmed. */
export function processingProblems(info: InputInfo): (keyof InputInfo['processing'])[] {
  return (Object.keys(info.processing) as (keyof InputInfo['processing'])[]).filter(key => info.processing[key] === true);
}
