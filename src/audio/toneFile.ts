import { parseCustomTone } from './ampPresets';
import type { AmpTone } from './fx';

export const MAX_TONE_BYTES = 128 * 1024;
const order = ['gate', 'comp', 'pedal', 'drive', 'eq', 'cab+tone', 'level', 'delay', 'reverb'];
export interface ToneFile { name: string; amp: AmpTone }

export function toneFile(name: string, amp: AmpTone) {
  return { format: 'GT-Trainer-Tone', version: 1, order, name, amp };
}

function exact(input: unknown, parsed: unknown): boolean {
  if (input === parsed) return true;
  if (!input || !parsed || typeof input !== 'object' || typeof parsed !== 'object' ||
      Array.isArray(input) !== Array.isArray(parsed)) return false;
  return Object.keys(input).length === Object.keys(parsed).length && Object.entries(input)
    .every(([key, value]) => Object.hasOwn(parsed, key) && exact(value, Reflect.get(parsed, key)));
}

export function readTone(json: string): ToneFile {
  if (new TextEncoder().encode(json).length > MAX_TONE_BYTES) throw new RangeError('Tone size');
  const raw: unknown = JSON.parse(json);
  if (!raw || typeof raw !== 'object' || !('name' in raw) || typeof raw.name !== 'string' ||
      !raw.name.trim() || raw.name.length > 40 || !('amp' in raw)) throw new Error('Tone format');
  const amp = parseCustomTone(raw.amp);
  if (!exact(raw, toneFile(raw.name, amp))) throw new Error('Invalid version, chain or parameters');
  return { name: raw.name, amp };
}

/** Clipboard values are normalized knob positions, not ms or physical feedback percentages. */
export function readValhalla(xml: string, base: AmpTone) {
  if (xml.length > 16384 || /<!|<\?(?!xml\s)/i.test(xml)) throw new Error('Unsupported XML');
  const root = new DOMParser().parseFromString(xml.trim(), 'application/xml').documentElement;
  if (root.tagName !== 'ValhallaDelay' || root.namespaceURI || root.childNodes.length ||
      !/^\d+\.\d+(?:\.\d+)?$/.test(root.getAttribute('pluginVersion') ?? '')) throw new Error('Not ValhallaDelay');
  const position = (key: string) => {
    const text = root.getAttribute(key);
    if (!text || !/^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(text) || !(Number(text) <= 1)) throw new Error(key);
    return Number(text);
  };
  const mix = position('Mix');
  const feedback = position('Feedback');
  const ignored = root.getAttributeNames().filter(key => !['pluginVersion', 'presetName', 'Mix', 'Feedback'].includes(key));
  return {
    name: root.getAttribute('presetName')?.trim().slice(0, 40) || 'ValhallaDelay',
    amp: { ...base, delay: { on: true, time: base.delay.time, mix, feedback: Math.min(0.85, feedback) } },
    ignored, mix, feedback
  };
}
