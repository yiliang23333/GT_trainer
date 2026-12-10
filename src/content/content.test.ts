import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import enModules from '../i18n/en.modules.json';
import jamEn from '../i18n/jam.en.json';
import jamZh from '../i18n/jam.zh.json';
import studioEn from '../i18n/studio.en.json';
import studioZh from '../i18n/studio.zh.json';
import zh from '../i18n/zh.json';
import zhModules from '../i18n/zh.modules.json';
import { SCALE_IDS } from '../theory/scales';
import { ContentError, parsePhrases, parseProgressions, parseStyleGuides, phrases, progressions, styleGuides } from './index';
import phrasesJson from './phrases.json';
import progressionsJson from './progressions.json';
import stylesJson from './styles.json';

function flatKeys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) => flatKeys(child, prefix ? `${prefix}.${key}` : key));
}
const zhKeys = new Set(flatKeys({ ...zh, ...zhModules, ...studioZh, ...jamZh }));
const enKeys = new Set(flatKeys({ ...en, ...enModules, ...studioEn, ...jamEn }));

describe('bundled content and translations', () => {
  it('keeps zh and en translation keys in sync', () => {
    expect([...zhKeys].filter(key => !enKeys.has(key))).toEqual([]);
    expect([...enKeys].filter(key => !zhKeys.has(key))).toEqual([]);
  });

  it('has translated names for every scale and style', () => {
    for (const id of SCALE_IDS) expect(zhKeys.has(`content.scales.${id}`)).toBe(true);
    for (const guide of styleGuides) {
      expect(zhKeys.has(guide.nameKey)).toBe(true);
      expect(zhKeys.has(guide.noteKey)).toBe(true);
    }
    expect(styleGuides.map(guide => guide.style)).toEqual(['blues', 'rock', 'jazz', 'funk', 'metal']);
  });

  it('rejects invalid style content instead of defaulting', () => {
    const broken = structuredClone(stylesJson) as { styles: { scaleIds: string[] }[] };
    broken.styles[0]!.scaleIds = ['bebop'];
    expect(() => parseStyleGuides(broken)).toThrow(ContentError);
    expect(() => parseStyleGuides({ ...stylesJson, provenance: { type: 'licensed' } })).toThrow(ContentError);
  });
  it('validates progressions, including the non-diatonic flag', () => {
    expect(progressions.map(item => item.id)).toContain('twelve-bar-blues');
    for (const item of progressions) {
      expect(zhKeys.has(item.nameKey) && zhKeys.has(item.noteKey)).toBe(true);
    }
    const unflagged = structuredClone(progressionsJson) as { progressions: { nonDiatonic?: boolean; bars: string[] }[] };
    delete unflagged.progressions[3]!.nonDiatonic;
    expect(() => parseProgressions(unflagged)).toThrow(/nonDiatonic/);
    const bad = structuredClone(progressionsJson) as { progressions: { bars: string[] }[] };
    bad.progressions[0]!.bars = ['IX'];
    expect(() => parseProgressions(bad)).toThrow(ContentError);
  });
  it('validates original phrases: every style covered, notes in scale, full bars', () => {
    expect(new Set(phrases.map(item => item.style))).toEqual(new Set(['blues', 'rock', 'jazz', 'funk', 'metal']));
    for (const item of phrases) expect(zhKeys.has(item.titleKey) && zhKeys.has(item.noteKey)).toBe(true);
    type Raw = { events: { fret?: number; beats: number; outside?: boolean }[] };
    const outside = structuredClone(phrasesJson) as { phrases: Raw[] };
    outside.phrases[0]!.events[0]!.fret = 9;
    expect(() => parsePhrases(outside)).toThrow(/outside flag/);
    outside.phrases[0]!.events[0]!.outside = true;
    expect(() => parsePhrases(outside)).not.toThrow();
    const short = structuredClone(phrasesJson) as { phrases: Raw[] };
    short.phrases[0]!.events.pop();
    expect(() => parsePhrases(short)).toThrow(/incomplete/);
    expect(() => parsePhrases({ ...phrasesJson, provenance: { type: 'transcribed' } })).toThrow(ContentError);
  });});