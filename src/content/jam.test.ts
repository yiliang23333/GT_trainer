import { describe, expect, it } from 'vitest';
import jamEn from '../i18n/jam.en.json';
import jamZh from '../i18n/jam.zh.json';
import { jamChords, symbolsToNumerals } from '../theory/jam';
import { chroma } from '../theory/neck';
import { splitBars } from '../theory/tab';
import { PHRASE_BEATS_PER_BAR, phrases } from './index';
import { ContentError } from './index';
import {
  isAllowedLink, jamFromPhrase, jamPresets, listenLinks, parseJamPresets, parseReferenceSongs, referenceSongs, validateJamConfig
} from './jam';
import jamJson from './jam.json';
import songsJson from './jamSongs.json';

const lookup = (data: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined), data);

describe('jam content', () => {
  it('resolves every preset into playable chords and has both languages', () => {
    expect(jamPresets.length).toBeGreaterThanOrEqual(7);
    for (const preset of jamPresets) {
      expect(jamChords(preset.tonic, preset.mode, preset.bars, preset.voicing).length).toBe(preset.bars.length);
      for (const key of [preset.titleKey, preset.noteKey]) {
        expect(String(lookup(jamEn, key) ?? '').trim(), `${key} en`).not.toBe('');
        expect(String(lookup(jamZh, key) ?? '').trim(), `${key} zh`).not.toBe('');
      }
    }
  });

  it('keeps the user’s C-major-chords / A-minor-jam example', () => {
    const preset = jamPresets.find(item => item.id === 'c-major-a-minor');
    expect(preset).toMatchObject({ tonic: 'C', mode: 'major', scale: { root: 'A' } });
    expect(jamChords(preset!.tonic, preset!.mode, preset!.bars, 'triad').map(chord => chord.symbol)).toEqual(['Am', 'F', 'C', 'G']);
  });

  it('rejects invalid presets', () => {
    const base = structuredClone(jamJson) as { presets: Record<string, unknown>[] };
    const bad = (patch: Record<string, unknown>) => ({ ...base, presets: [{ ...base.presets[0], ...patch }] });
    expect(() => parseJamPresets(bad({ bars: ['IX'] }))).toThrow(ContentError);
    expect(() => parseJamPresets(bad({ bpm: 999 }))).toThrow(ContentError);
    expect(() => parseJamPresets(bad({ groove: 'polka' }))).toThrow(ContentError);
    expect(() => parseJamPresets({ ...base, presets: [base.presets[0], base.presets[0]] })).toThrow(ContentError);
    expect(() => validateJamConfig({ ...base.presets[0], tonic: 'H' }, 'x', ['I'])).toThrow(ContentError);
  });

  it('builds a backing for every bundled phrase', () => {
    for (const phrase of phrases) {
      const config = jamFromPhrase(phrase);
      expect(config.tonic).toBe(phrase.root);
      expect(config.bars.length).toBeGreaterThan(0);
      expect(() => jamChords(config.tonic, config.mode, config.bars, config.voicing)).not.toThrow();
    }
  });

  it('puts each phrase chord under its own bars, so tab, audio and backing stay in step', () => {
    for (const phrase of phrases) {
      const config = jamFromPhrase(phrase);
      const bars = splitBars(phrase.events, PHRASE_BEATS_PER_BAR).length;
      expect(config.bars, phrase.id).toHaveLength(bars);
      const each = bars / phrase.chords.length;
      const symbols = jamChords(config.tonic, config.mode, config.bars, config.voicing).map(chord => chroma(chord.root) + ':' + chord.semitones.join());
      const expected = phrase.chords.flatMap(symbol => Array.from({ length: each }, () => symbol))
        .map(symbol => { const chord = jamChords(phrase.root, 'major', symbolsToNumerals(phrase.root, [symbol]), 'asWritten')[0]!; return chroma(chord.root) + ':' + chord.semitones.join(); });
      expect(symbols, phrase.id).toEqual(expected);
    }
  });
});

describe('reference songs', () => {
  it('are metadata only, with allow-listed https sources and translated notes', () => {
    expect(referenceSongs.length).toBeGreaterThanOrEqual(12);
    const presetIds = new Set(jamPresets.map(preset => preset.id));
    for (const song of referenceSongs) {
      expect(presetIds.has(song.presetId)).toBe(true);
      expect(song.title.trim()).not.toBe('');
      expect(song.artist.trim()).not.toBe('');
      expect(song.sources.length).toBeGreaterThan(0);
      for (const url of song.sources) expect(isAllowedLink(url), url).toBe(true);
      for (const key of [song.factKey, song.listenKey]) {
        expect(String(lookup(jamEn, key) ?? '').trim(), `${key} en`).not.toBe('');
        expect(String(lookup(jamZh, key) ?? '').trim(), `${key} zh`).not.toBe('');
      }
      for (const link of listenLinks(song)) expect(isAllowedLink(link.url)).toBe(true);
    }
  });

  it('describe the song itself, not its relation to whichever preset happens to be loaded', () => {
    // The current match is explained only by the dynamic reason; static notes that compare to “this preset” contradict it after edits.
    const presetRelative = /本预设|与预设|this preset|the preset|over the preset/i;
    for (const song of referenceSongs) {
      for (const key of [song.factKey, song.listenKey]) {
        expect(String(lookup(jamEn, key)), `${key} en`).not.toMatch(presetRelative);
        expect(String(lookup(jamZh, key)), `${key} zh`).not.toMatch(presetRelative);
      }
    }
  });

  it('keeps form-only evidence to the twelve-bar blues it was verified for', () => {
    const formOnly = referenceSongs.flatMap(song => song.harmony.filter(section => section.formOnly).map(section => ({ song, section })));
    expect(formOnly.length).toBeGreaterThan(0);
    for (const { song, section } of formOnly) {
      expect(section.bars, song.id).toHaveLength(12);
      expect(song.styles, song.id).toContain('blues');
    }
  });

  it('rejects non-allow-listed hosts, extra fields and non-metadata provenance', () => {
    const ids = new Set(jamPresets.map(preset => preset.id));
    const base = structuredClone(songsJson) as { provenance: unknown; songs: Record<string, unknown>[] };
    const with0 = (patch: Record<string, unknown>) => ({ ...base, songs: [{ ...base.songs[0], ...patch }] });
    expect(() => parseReferenceSongs(with0({ sources: ['http://en.wikipedia.org/wiki/X'] }), ids)).toThrow(ContentError);
    expect(() => parseReferenceSongs(with0({ sources: ['https://example.com/tab'] }), ids)).toThrow(ContentError);
    expect(() => parseReferenceSongs(with0({ tab: 'e|--0--' }), ids)).toThrow(ContentError);
    expect(() => parseReferenceSongs({ ...base, provenance: { type: 'transcribed' } }, ids)).toThrow(ContentError);
    expect(isAllowedLink('javascript:alert(1)')).toBe(false);
  });
});
