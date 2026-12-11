import { describe, expect, it } from 'vitest';
import { matchStemSource, parseStemSources, STEM_SOURCES } from './stemSources';
import zh from '../i18n/songs.zh.json';
import en from '../i18n/songs.en.json';

describe('public stem source catalog', () => {
  it('only links https pages on known hosts and every stems entry has a licence', () => {
    expect(STEM_SOURCES.length).toBeGreaterThanOrEqual(5);
    for (const source of STEM_SOURCES) {
      expect(source.url.startsWith('https://')).toBe(true);
      if (source.kind === 'stems') expect(source.license?.url).toMatch(/^https:\/\/creativecommons\.org\//);
    }
    expect(() => parseStemSources({ sources: [{ ...STEM_SOURCES[0], url: 'http://ccmixter.org/x' }] })).toThrow(/https/);
    expect(() => parseStemSources({ sources: [{ ...STEM_SOURCES[0], url: 'https://example.com/x' }] })).toThrow(/allowed host/);
  });

  it('has a zh and en note for every entry', () => {
    for (const source of STEM_SOURCES) {
      expect(zh.songs.source[source.id as keyof typeof zh.songs.source], source.id).toBeTruthy();
      expect(en.songs.source[source.id as keyof typeof en.songs.source], source.id).toBeTruthy();
    }
  });

  it('recognises an import by its file names (ignoring case and folders) and nothing else', () => {
    const all = ['bass.mp3', 'drums.mp3', 'lead guitar.mp3', 'organ.mp3', 'rhodes.mp3', 'rhythm guitar.mp3'];
    expect(matchStemSource(all.map(name => `Vocalist Sting Operation/${name.toUpperCase()}`))?.id).toBe('admiralbob-vocalist-sting-operation');
    expect(matchStemSource(['stems/bass.mp3', 'Drums.mp3', 'GuitarLead.mp3', 'GuitarRhythm.mp3', 'vox.mp3', 'VoxBg.mp3'])?.id).toBe('bradsucks-total-breakdown');
    // Generic names that merely overlap a catalog entry must never credit someone else's work.
    expect(matchStemSource(['bass.mp3', 'drums.mp3'])).toBeNull();
    expect(matchStemSource(['/bass.mp3', '/lead guitar.mp3', '/drums.mp3'])).toBeNull();
    expect(matchStemSource([...all, 'my take.wav'])).toBeNull();
    expect(matchStemSource(['bass.mp3', 'my take.wav'])).toBeNull();
    expect(matchStemSource([])).toBeNull();
  });
});
