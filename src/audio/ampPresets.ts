import type { AmpSettings, AmpTone } from './fx';
import { FX_OFF, parseAmpTone, sameTone, toneOf } from './fx';

export interface AmpPreset { id: string; amp: AmpTone }
export interface CustomPreset extends AmpPreset { name: string }

const off = structuredClone(FX_OFF);
/** The default practice tone: the original "Rock" amp core plus a little EQ and room. */
export const CLASSIC_ROCK: AmpTone = {
  drive: 6, tone: 5, level: -6, ...off,
  eq: { bass: 0, mid: 1, treble: 1 },
  reverb: { on: true, decay: 1.2, mix: 0.12 }
};

/** Original, generic starting points (no brand or model names). Every knob stays adjustable afterwards. */
export const AMP_PRESETS: readonly AmpPreset[] = [
  { id: 'clean', amp: { drive: 1, tone: 6.5, level: 0, ...off, eq: { bass: 1, mid: 0, treble: 2 }, comp: { on: true, sustain: 4, level: 0 }, reverb: { on: true, decay: 1.8, mix: 0.22 } } },
  { id: 'blues', amp: { drive: 3.5, tone: 5, level: -3, ...off, eq: { bass: 1, mid: 2, treble: 0 }, pedal: { on: true, type: 'overdrive', gain: 3, tone: 5, level: 0 }, reverb: { on: true, decay: 1.4, mix: 0.15 } } },
  { id: 'crunch', amp: { drive: 5, tone: 6, level: -5, ...off, eq: { bass: 1, mid: 1, treble: 1 }, reverb: { on: true, decay: 1, mix: 0.1 } } },
  { id: 'classic-rock', amp: CLASSIC_ROCK },
  { id: 'high-gain', amp: { drive: 10, tone: 4, level: -10, ...off, eq: { bass: 2, mid: -4, treble: 2 }, pedal: { on: true, type: 'overdrive', gain: 1.5, tone: 6, level: 0 }, reverb: { on: true, decay: 0.8, mix: 0.08 } } }
];

/** Preset ids saved by earlier versions and their closest current preset (old tones themselves are kept as saved). */
export const LEGACY_PRESET_IDS: Readonly<Record<string, string | null>> = { rock: 'classic-rock', heavy: 'high-gain', lead: null };

export const MAX_CUSTOM_PRESETS = 8;
const CUSTOM_PREFIX = 'custom-';

export const isCustomId = (id: string) => id.startsWith(CUSTOM_PREFIX);

export function duplicateName(custom: readonly CustomPreset[], name: string) {
  const normalized = (s: string) => s.trim().normalize('NFKC').toLowerCase();
  return custom.some(item => normalized(item.name) === normalized(name));
}

export function findPreset(id: string | null, custom: readonly CustomPreset[]): AmpPreset | CustomPreset | null {
  if (!id) return null;
  return AMP_PRESETS.find(preset => preset.id === id) ?? custom.find(preset => preset.id === id) ?? null;
}

/** True when any knob or effect switch differs from the selected preset (the master on/off is not part of a preset). */
export function isModified(amp: AmpSettings, preset: AmpPreset | null): boolean {
  return preset ? !sameTone(toneOf(amp), preset.amp) : false;
}

/** Applies a preset's full chain while keeping the current master on/off switch. */
export function applyPreset(amp: AmpSettings, preset: AmpPreset): AmpSettings {
  return { enabled: amp.enabled, ...structuredClone(preset.amp) };
}

/** Adds a user preset with the whole current chain; the oldest is not dropped silently (returns null when full). */
export function addCustomPreset(custom: readonly CustomPreset[], name: string, amp: AmpSettings, now: number): CustomPreset[] | null {
  const clean = name.trim().slice(0, 40);
  if (!clean || custom.length >= MAX_CUSTOM_PRESETS || duplicateName(custom, clean)) return null;
  let id = `${CUSTOM_PREFIX}${now.toString(36)}`;
  while (custom.some(item => item.id === id)) id = `${CUSTOM_PREFIX}${(++now).toString(36)}`;
  return [...custom, { id, name: clean, amp: toneOf(amp) }];
}

/** Validates a stored user preset; presets saved before effects existed load with every effect off. */
export function parseCustomTone(value: unknown): AmpTone {
  return parseAmpTone(value, { ...CLASSIC_ROCK, ...structuredClone(FX_OFF) });
}