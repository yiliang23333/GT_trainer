import type { AmpSettings } from './amp';

export interface AmpPreset { id: string; amp: Omit<AmpSettings, 'enabled'> }
export interface CustomPreset extends AmpPreset { name: string }

/** Original, generic starting points (no brand or model names). Users tweak from here. */
export const AMP_PRESETS: readonly AmpPreset[] = [
  { id: 'clean', amp: { drive: 1, tone: 6, level: 0 } },
  { id: 'blues', amp: { drive: 4, tone: 5, level: -3 } },
  { id: 'rock', amp: { drive: 6, tone: 5, level: -6 } },
  { id: 'lead', amp: { drive: 8, tone: 6.5, level: -8 } },
  { id: 'heavy', amp: { drive: 10, tone: 4, level: -10 } }
];

export const MAX_CUSTOM_PRESETS = 8;
const CUSTOM_PREFIX = 'custom-';

export const isCustomId = (id: string) => id.startsWith(CUSTOM_PREFIX);

export function findPreset(id: string | null, custom: readonly CustomPreset[]): AmpPreset | CustomPreset | null {
  if (!id) return null;
  return AMP_PRESETS.find(preset => preset.id === id) ?? custom.find(preset => preset.id === id) ?? null;
}

/** True when any tone control differs from the selected preset (the on/off switch is not part of a preset). */
export function isModified(amp: AmpSettings, preset: AmpPreset | null): boolean {
  if (!preset) return false;
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  return !close(amp.drive, preset.amp.drive) || !close(amp.tone, preset.amp.tone) || !close(amp.level, preset.amp.level);
}

/** Applies a preset's tone while keeping the current on/off switch. */
export function applyPreset(amp: AmpSettings, preset: AmpPreset): AmpSettings {
  return { enabled: amp.enabled, ...preset.amp };
}

/** Adds a user preset from the current settings; the oldest is not dropped silently (returns null when full). */
export function addCustomPreset(custom: readonly CustomPreset[], name: string, amp: AmpSettings, now: number): CustomPreset[] | null {
  const clean = name.trim().slice(0, 40);
  if (!clean || custom.length >= MAX_CUSTOM_PRESETS) return null;
  const { drive, tone, level } = amp;
  return [...custom, { id: `${CUSTOM_PREFIX}${now.toString(36)}`, name: clean, amp: { drive, tone, level } }];
}
