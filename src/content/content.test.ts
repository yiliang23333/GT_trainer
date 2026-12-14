import { describe, expect, it } from 'vitest';
import en from '../i18n/en.json';
import enModules from '../i18n/en.modules.json';
import jamEn from '../i18n/jam.en.json';
import jamZh from '../i18n/jam.zh.json';
import studioEn from '../i18n/studio.en.json';
import studioZh from '../i18n/studio.zh.json';
import audioEn from '../i18n/audio.en.json';
import audioZh from '../i18n/audio.zh.json';
import songsEn from '../i18n/songs.en.json';
import songsZh from '../i18n/songs.zh.json';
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
const zhKeys = new Set(flatKeys({ ...zh, ...zhModules, ...studioZh, ...jamZh, ...audioZh, ...songsZh }));
const enKeys = new Set(flatKeys({ ...en, ...enModules, ...studioEn, ...jamEn, ...audioEn, ...songsEn }));

describe('bundled content and translations', () => {
  it('keeps zh and en translation keys in sync', () => {
    expect([...zhKeys].filter(key => !enKeys.has(key))).toEqual([]);
    expect([...enKeys].filter(key => !zhKeys.has(key))).toEqual([]);
  });

  it('has no text corrupted by a lossy encoding (runs of ? or U+FFFD)', () => {
    const strings = (value: unknown): string[] => typeof value === 'string' ? [value]
      : typeof value === 'object' && value !== null ? Object.values(value).flatMap(strings) : [];
    const all = [zh, zhModules, studioZh, jamZh, audioZh, songsZh, en, enModules, studioEn, jamEn, audioEn, songsEn].flatMap(strings);
    expect(all.filter(text => /\?{3}|\uFFFD/.test(text))).toEqual([]);
  });

  it('has translated names for every scale and style', () => {
    for (const id of SCALE_IDS) expect(zhKeys.has(`content.scales.${id}`)).toBe(true);
    for (const guide of styleGuides) {
      expect(zhKeys.has(guide.nameKey)).toBe(true);
      expect(zhKeys.has(guide.noteKey)).toBe(true);
    }
    expect(styleGuides.map(guide => guide.style)).toEqual(['blues', 'rock', 'jazz', 'funk', 'metal', 'pop']);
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
    expect(new Set(phrases.map(item => item.style))).toEqual(new Set(['blues', 'rock', 'pop', 'jazz', 'funk', 'metal']));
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
  });
  it('keeps Part 1 as it was and adds two distinct Part 2 lessons per style with full lesson text', () => {
    expect(phrases.filter(item => item.part === 1).map(item => item.id)).toEqual([
      'blues-a-box-call', 'blues-e-open-turn', 'rock-a-pentatonic-run', 'jazz-ii-v-i-line', 'funk-e-dorian-sixteenths', 'metal-e-phrygian-gallop',
      'blues-a-third-slide', 'blues-e-boogie-riff', 'rock-e-open-riff', 'rock-g-major-pentatonic-hook', 'pop-c-chord-tone-melody', 'pop-g-arpeggio-pattern'
    ]);
    // Everyday vocabulary: at least two beginner-friendly Part 1 phrases each for blues, rock and pop.
    for (const style of ['blues', 'rock', 'pop']) expect(phrases.filter(item => item.part === 1 && item.style === style && item.difficulty <= 2).length, style).toBeGreaterThanOrEqual(2);
    const part2 = phrases.filter(item => item.part === 2);
    for (const style of ['blues', 'rock', 'jazz', 'funk', 'metal']) expect(part2.filter(item => item.style === style)).toHaveLength(2);
    // Distinct material, not one line transposed: no two phrases share the same interval/rhythm shape.
    const shape = (item: typeof phrases[number]) => JSON.stringify(item.events.map(event => event.kind === 'rest' ? ['r', event.beats] : [event.string, event.beats]));
    expect(new Set(phrases.map(shape)).size).toBe(phrases.length);
    for (const item of phrases) {
      for (const text of ['goal', 'why', 'slow', 'variation']) {
        expect(zhKeys.has(`${item.lessonKey}.${text}`) && enKeys.has(`${item.lessonKey}.${text}`), `${item.id} ${text}`).toBe(true);
      }
    }
    const badPart = structuredClone(phrasesJson) as { phrases: { part: number; prerequisite: string | null }[] };
    badPart.phrases[0]!.part = 3;
    expect(() => parsePhrases(badPart)).toThrow(/part/);
    const badPrereq = structuredClone(phrasesJson) as { phrases: { prerequisite: string | null }[] };
    badPrereq.phrases[0]!.prerequisite = 'missing';
    expect(() => parsePhrases(badPrereq)).toThrow(/prerequisite/);
    const uneven = structuredClone(phrasesJson) as { phrases: { chords: string[] }[] };
    uneven.phrases[1]!.chords = ['E7', 'B7', 'E7'];
    expect(() => parsePhrases(uneven)).toThrow(/evenly/);
  });});