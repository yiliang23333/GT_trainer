import { DEFAULT_AMP, type AmpSettings, type ChannelMode } from '../audio/amp';
import { AMP_PRESETS, MAX_CUSTOM_PRESETS, type CustomPreset } from '../audio/ampPresets';

/**
 * Audio preferences shared by every module: master output, the chosen input device and its gain/amp.
 * Whether the input or monitoring is on is never stored, so a reload never opens the microphone or makes sound.
 */
export interface AudioSettings {
  master: { volume: number; muted: boolean };
  input: { deviceId: string; label: string; channel: ChannelMode; trim: number };
  amp: AmpSettings;
  /** Selected preset id (built-in or custom-…); null when none applies. */
  ampPreset: string | null;
  customPresets: CustomPreset[];
}

export const DEFAULT_AUDIO: AudioSettings = {
  master: { volume: 1, muted: false },
  input: { deviceId: '', label: '', channel: 'mix', trim: 0 },
  amp: DEFAULT_AMP,
  ampPreset: 'rock',
  customPresets: []
};
const KEY = 'gt-trainer.audio.v1';

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
const text = (value: unknown, max: number) => typeof value === 'string' ? value.slice(0, max) : '';

function parseAmp(value: unknown, fallback: AmpSettings): AmpSettings {
  const amp = isObject(value) ? value : {};
  return {
    enabled: typeof amp.enabled === 'boolean' ? amp.enabled : fallback.enabled,
    drive: num(amp.drive, 0, 10, fallback.drive),
    tone: num(amp.tone, 0, 10, fallback.tone),
    level: num(amp.level, -24, 6, fallback.level)
  };
}

/** Every field is validated on its own; anything invalid falls back to its default. */
export function parseAudioSettings(raw: string | null): AudioSettings {
  let data: unknown;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = null; }
  if (!isObject(data)) return DEFAULT_AUDIO;
  const master = isObject(data.master) ? data.master : {};
  const input = isObject(data.input) ? data.input : {};
  const customPresets: CustomPreset[] = [];
  if (Array.isArray(data.customPresets)) {
    for (const item of data.customPresets.slice(0, MAX_CUSTOM_PRESETS)) {
      if (!isObject(item) || typeof item.id !== 'string' || !item.id.startsWith('custom-') || !text(item.name, 40).trim()) continue;
      const { drive, tone, level } = parseAmp(item.amp, DEFAULT_AMP);
      customPresets.push({ id: item.id.slice(0, 40), name: text(item.name, 40), amp: { drive, tone, level } });
    }
  }
  const presetIds = new Set([...AMP_PRESETS.map(preset => preset.id), ...customPresets.map(preset => preset.id)]);
  return {
    master: {
      volume: num(master.volume, 0, 1, DEFAULT_AUDIO.master.volume),
      muted: typeof master.muted === 'boolean' ? master.muted : false
    },
    input: {
      deviceId: text(input.deviceId, 200),
      label: text(input.label, 120),
      channel: input.channel === '1' || input.channel === '2' ? input.channel : 'mix',
      trim: num(input.trim, -12, 24, 0)
    },
    amp: parseAmp(data.amp, DEFAULT_AMP),
    ampPreset: typeof data.ampPreset === 'string' && presetIds.has(data.ampPreset) ? data.ampPreset : null,
    customPresets
  };
}

type Listener = () => void;
let current: AudioSettings | null = null;
let failed = false;
const listeners = new Set<Listener>();

function load(): AudioSettings {
  if (current) return current;
  try {
    current = parseAudioSettings(window.localStorage.getItem(KEY));
  } catch (error) {
    console.error('Loading audio settings failed', error);
    failed = true;
    current = DEFAULT_AUDIO;
  }
  return current;
}

export const getAudioSettings = (): AudioSettings => load();
/** True when the browser refused to read or store audio settings; they still apply for this visit. */
export const audioSettingsFailed = (): boolean => failed;

export function subscribeAudioSettings(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function updateAudioSettings(change: (settings: AudioSettings) => AudioSettings): void {
  const next = change(load());
  if (next === current) return;
  current = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    failed = false;
  } catch (error) {
    console.error('Saving audio settings failed', error);
    failed = true;
  }
  for (const listener of listeners) listener();
}

/** Test hook: forget the cached copy so the next read parses storage again. */
export function resetAudioSettingsCache(): void { current = null; failed = false; }
