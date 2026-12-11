import { describe, expect, it } from 'vitest';
import { DEFAULT_AMP } from './amp';
import { addCustomPreset, AMP_PRESETS, applyPreset, findPreset, isModified, MAX_CUSTOM_PRESETS } from './ampPresets';
import { masterGain } from './output';
import { DEFAULT_AUDIO, parseAudioSettings } from '../storage/audioSettings';

describe('amp presets', () => {
  it('include blues and rock, and the default amp is the rock preset unmodified', () => {
    expect(AMP_PRESETS.map(preset => preset.id)).toEqual(expect.arrayContaining(['blues', 'rock']));
    expect(AMP_PRESETS.length).toBeGreaterThanOrEqual(4);
    expect(isModified(DEFAULT_AMP, findPreset('rock', []))).toBe(false);
  });

  it('marks a tweak as modified and restores the preset tone while keeping the on/off switch', () => {
    const blues = findPreset('blues', [])!;
    const chosen = applyPreset({ ...DEFAULT_AMP, enabled: false }, blues);
    expect(chosen).toEqual({ enabled: false, ...blues.amp });
    const tweaked = { ...chosen, drive: chosen.drive + 1.5 };
    expect(isModified(tweaked, blues)).toBe(true);
    expect(isModified({ ...tweaked, enabled: true }, blues)).toBe(true);
    expect(isModified(applyPreset(tweaked, blues), blues)).toBe(false);
  });

  it('saves custom presets up to the limit without dropping old ones', () => {
    let list = addCustomPreset([], '  My crunch  ', { ...DEFAULT_AMP, drive: 7 }, 1000)!;
    expect(list).toEqual([{ id: 'custom-rs', name: 'My crunch', amp: { drive: 7, tone: DEFAULT_AMP.tone, level: DEFAULT_AMP.level } }]);
    expect(findPreset('custom-rs', list)?.amp.drive).toBe(7);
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
      amp: { enabled: false, drive: 3, tone: 'x', level: -3 },
      ampPreset: 'does-not-exist',
      customPresets: [{ id: 'custom-1', name: 'Mine', amp: { drive: 2, tone: 3, level: -4 } }, { id: 'evil', name: 'x', amp: {} }]
    }));
    expect(parsed.master).toEqual({ volume: 0.4, muted: true });
    expect(masterGain(parsed.master)).toBe(0);
    expect(parsed.input).toEqual({ deviceId: 'abc', label: 'USB Interface', channel: '1', trim: 0 });
    expect(parsed.amp).toEqual({ enabled: false, drive: 3, tone: DEFAULT_AMP.tone, level: -3 });
    expect(parsed.ampPreset).toBeNull();
    expect(parsed.customPresets.map(item => item.id)).toEqual(['custom-1']);
    expect(parseAudioSettings('{not json')).toEqual(DEFAULT_AUDIO);
  });
});
