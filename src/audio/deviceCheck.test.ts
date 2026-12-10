import { describe, expect, it } from 'vitest';
import { diagnosticsText, processingProblems, redactLabel, SideDetector } from './deviceCheck';
import type { InputInfo } from './studio';

const info: InputInfo = {
  label: 'Anna’s PreSonus interface', deviceId: 'secret-device-id', channels: 2, sampleRate: 48000, trackSampleRate: 48000,
  inputLatencyMs: 5, processing: { echoCancellation: false, noiseSuppression: true, autoGainControl: null }
};

describe('device check', () => {
  it('reports a side only after steady one-sided signal', () => {
    const detector = new SideDetector(3);
    expect(detector.update(-20, -90)).toBeNull();
    expect(detector.update(-20, -90)).toBeNull();
    expect(detector.update(-20, -90)).toBe('left');
    expect(detector.update(-20, -20)).toBeNull();
    for (let i = 0; i < 3; i++) detector.update(-95, -30);
    expect(detector.hint()).toBe('right');
    // Silence on both sides keeps the last verdict instead of flickering.
    expect(detector.update(-95, -95)).toBe('right');
  });

  it('builds a diagnostics text without device ids or any device label', () => {
    const text = diagnosticsText({ info, latency: { baseMs: 3, outputMs: 10, inputMs: 5 }, channel: '1', hint: 'left', userAgent: 'UA', secure: true });
    expect(text).not.toContain('secret-device-id');
    expect(text).not.toContain('Anna');
    expect(text).not.toContain('PreSonus');
    expect(text).toContain('Device: Audio input');
    expect(text).toContain('Channels: 2');
    const custom = diagnosticsText({ info: { ...info, label: 'Yizu Mic' }, latency: { baseMs: 3, outputMs: 10, inputMs: 5 }, channel: 'mix', hint: null, userAgent: 'UA', secure: true });
    expect(custom).not.toContain('Yizu');
    expect(redactLabel('Anna’s PreSonus interface')).toBe('[name]’s PreSonus interface');
    expect(text).toContain('Noise suppression: on');
    expect(text).toContain('Auto gain: unknown');
    expect(text).toContain('not measured');
    expect(redactLabel('USB Audio CODEC')).toBe('USB Audio CODEC');
  });

  it('lists processing that is still on', () => {
    expect(processingProblems(info)).toEqual(['noiseSuppression']);
  });
});
