import { describe, expect, it } from 'vitest';
import { DEFAULT_AMP } from './amp';
import { addCustomPreset, AMP_PRESETS, applyPreset, findPreset, isModified, MAX_CUSTOM_PRESETS } from './ampPresets';
import { FX_OFF } from './fx';
import { masterGain } from './output';
import { DEFAULT_AUDIO, parseAudioSettings } from '../storage/audioSettings';

describe('amp presets', () => {
  it('are exactly the five practice tones, and the default amp is Classic Rock unmodified', () => {
    expect(AMP_PRESETS.map(preset => preset.id)).toEqual(['clean', 'blues', 'crunch', 'classic-rock', 'high-gain']);
    expect(isModified(DEFAULT_AMP, findPreset('classic-rock', []))).toBe(false);
    expect(DEFAULT_AUDIO.ampPreset).toBe('classic-rock');
    // The core drive/tone/level of the default is unchanged from the original Rock amp.
    expect([DEFAULT_AMP.drive, DEFAULT_AMP.tone, DEFAULT_AMP.level]).toEqual([6, 5, -6]);
  });

  it('marks any knob or effect tweak as modified and restores the whole chain while keeping the master switch', () => {
    const blues = findPreset('blues', [])!;
    const chosen = applyPreset({ ...DEFAULT_AMP, enabled: false }, blues);
    expect(chosen).toEqual({ enabled: false, ...blues.amp });
    for (const tweaked of [
      { ...chosen, drive: chosen.drive + 1.5 },
      { ...chosen, cab: 'closed' as const },
      { ...chosen, gate: { ...chosen.gate, on: true } },
      { ...chosen, gate: { ...chosen.gate, threshold: -30 } },
      { ...chosen, eq: { ...chosen.eq, mid: 5 } },
      { ...chosen, delay: { ...chosen.delay, on: true } },
      { ...chosen, pedal: { ...chosen.pedal, type: 'distortion' as const } }
    ]) {
      expect(isModified(tweaked, blues)).toBe(true);
      expect(isModified(applyPreset(tweaked, blues), blues)).toBe(false);
    }
    expect(isModified({ ...chosen, enabled: true }, blues)).toBe(false);
    // Applying a preset must not share nested objects with it, or a later tweak would edit the preset.
    expect(chosen.eq).not.toBe(blues.amp.eq);
  });

  it('preserves pre-gate preset sounds and validates new settings independently', () => {
    for (const preset of AMP_PRESETS) {
      const { gate, cab, ...old } = preset.amp;
      expect(gate.on).toBe(false);
      expect(cab).toBe('original');
      const migrated = parseAudioSettings(JSON.stringify({ amp: old })).amp;
      expect(isModified(migrated, preset)).toBe(false);
    }
    const amp = { ...DEFAULT_AMP, cab: 'open', gate: { on: true, threshold: -36 } };
    const bad = { ...amp, cab: 'unknown', gate: { on: 'yes', threshold: -999 } };
    const parsed = parseAudioSettings(JSON.stringify({ amp, customPresets: [{ id: 'custom-x', name: 'x', amp: bad }] }));
    expect(parsed.amp).toEqual(amp);
    expect(parsed.customPresets[0]?.amp).toMatchObject({ cab: 'original', gate: FX_OFF.gate, eq: amp.eq });
  });

  it('saves the full chain in custom presets up to the limit without dropping old ones', () => {
    const tone = { ...DEFAULT_AMP, drive: 7, delay: { on: true, time: 420, feedback: 0.4, mix: 0.3 } };
    let list = addCustomPreset([], '  My lead  ', tone, 1000)!;
    const { enabled: _enabled, ...expected } = tone;
    expect(list).toEqual([{ id: 'custom-rs', name: 'My lead', amp: expected }]);
    expect(isModified(applyPreset(DEFAULT_AMP, list[0]!), list[0]!)).toBe(false);
    expect(addCustomPreset(list, '   ', DEFAULT_AMP, 2000)).toBeNull();
    for (let index = 1; index < MAX_CUSTOM_PRESETS; index++) list = addCustomPreset(list, `p${index}`, DEFAULT_AMP, 2000 + index)!;
    expect(list).toHaveLength(MAX_CUSTOM_PRESETS);
    expect(addCustomPreset(list, 'one more', DEFAULT_AMP, 9999)).toBeNull();
  });
});

describe('audio settings', () => {
  it('defaults keep the original loudness and never store input/monitor on', () => {
    expect(masterGain(DEFAULT_AUDIO.master)).toBe(1);
    expect(parseAudioSettings(null)).toEqual(DEFAULT_AUDIO);
    expect(Object.keys(DEFAULT_AUDIO.input).sort()).toEqual(['channel', 'deviceId', 'label', 'trim']);
  });

  it('validates each field on its own', () => {
    const parsed = parseAudioSettings(JSON.stringify({
      master: { volume: 0.4, muted: true },
      input: { deviceId: 'abc', label: 'USB Interface', channel: '1', trim: 99 },
      amp: { enabled: false, drive: 3, tone: 'x', level: -3, delay: { on: true, time: 5000, feedback: 2, mix: 0.5 } },
      ampPreset: 'does-not-exist',
      customPresets: [{ id: 'custom-1', name: 'Mine', amp: { drive: 2, tone: 3, level: -4 } }, { id: 'evil', name: 'x', amp: {} }]
    }));
    expect(parsed.master).toEqual({ volume: 0.4, muted: true });
    expect(masterGain(parsed.master)).toBe(0);
    expect(parsed.input).toEqual({ deviceId: 'abc', label: 'USB Interface', channel: '1', trim: 0 });
    expect(parsed.amp).toMatchObject({ enabled: false, drive: 3, tone: DEFAULT_AMP.tone, level: -3 });
    expect(parsed.amp.delay).toEqual({ on: true, time: FX_OFF.delay.time, feedback: FX_OFF.delay.feedback, mix: 0.5 });
    expect(parsed.ampPreset).toBeNull();
    expect(parsed.customPresets.map(item => item.id)).toEqual(['custom-1']);
    expect(parseAudioSettings('{not json')).toEqual(DEFAULT_AUDIO);
  });

  it('migrates a save from before the effects chain without changing its sound', () => {
    const parsed = parseAudioSettings(JSON.stringify({
      master: { volume: 0.7, muted: false },
      amp: { enabled: true, drive: 8, tone: 6.5, level: -8 },
      ampPreset: 'rock',
      customPresets: [{ id: 'custom-a', name: 'Old', amp: { drive: 2, tone: 3, level: -4 } }]
    }));
    const { enabled: _enabled, drive: _drive, tone: _tone, level: _level, ...effects } = parsed.amp;
    expect(parsed.amp).toMatchObject({ enabled: true, drive: 8, tone: 6.5, level: -8 });
    expect(effects).toEqual(FX_OFF);
    expect(parsed.customPresets[0]!.amp).toEqual({ drive: 2, tone: 3, level: -4, ...FX_OFF });
    expect(parsed.ampPreset).toBe('classic-rock');
    expect(parseAudioSettings(JSON.stringify({ ampPreset: 'heavy' })).ampPreset).toBe('high-gain');
    expect(parseAudioSettings(JSON.stringify({ ampPreset: 'lead' })).ampPreset).toBeNull();
    expect(parseAudioSettings(JSON.stringify({ ampPreset: 'blues' })).ampPreset).toBe('blues');
  });
});