import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import data from './builtinStems.json';
import { BUILTIN_SONGS, licenceFamily, parseBuiltinSongs } from './builtinStems';

const clone = () => JSON.parse(JSON.stringify(data)) as { songs: Record<string, unknown>[] };

describe('built-in stems', () => {
  it('only accepts Creative Commons licences that allow copying and adapting', () => {
    expect(licenceFamily('CC BY 3.0')).toBe('CC BY');
    expect(licenceFamily('CC BY-NC-SA 4.0')).toBe('CC BY-NC-SA');
    for (const name of ['CC BY-ND 3.0', 'CC BY-NC-ND 3.0', 'CC0 1.0', 'MIT', 'Educational use only']) expect(licenceFamily(name)).toBeNull();
    const nd = clone();
    nd.songs[0]!.license = { name: 'CC BY-ND 3.0', url: 'https://creativecommons.org/licenses/by-nd/3.0/' };
    expect(() => parseBuiltinSongs(nd)).toThrow(/licence/);
    const mismatch = clone();
    mismatch.songs[0]!.license = { name: 'CC BY 3.0', url: 'https://creativecommons.org/licenses/by-nc/3.0/' };
    expect(() => parseBuiltinSongs(mismatch)).toThrow(/licence/);
  });

  it('requires full attribution for every entry', () => {
    for (const field of ['title', 'author']) {
      const broken = clone();
      broken.songs[1]![field] = ' ';
      expect(() => parseBuiltinSongs(broken)).toThrow(field);
    }
    const offsite = clone();
    offsite.songs[0]!.url = 'https://example.com/song';
    expect(() => parseBuiltinSongs(offsite)).toThrow(/url/);
  });

  it('ships every listed file with its stated size and an attribution text', () => {
    for (const song of BUILTIN_SONGS) {
      const folder = join('public', 'stems', song.id);
      const notice = readFileSync(join(folder, 'ATTRIBUTION.txt'), 'utf8');
      for (const text of [song.title, song.author, song.url, song.license.name, song.license.url]) expect(notice).toContain(text);
      if (song.featuring) expect(notice).toContain(song.featuring);
      for (const stem of song.stems) {
        const path = join(folder, stem.file);
        expect(existsSync(path), path).toBe(true);
        expect(statSync(path).size).toBe(stem.bytes);
      }
    }
  });

  it('only uses chords the editor can show', () => {
    const bad = clone();
    (bad.songs[0]!.estimate as { chart: string[] }).chart = ['i', 'V7'];
    expect(() => parseBuiltinSongs(bad)).toThrow(/chart/);
  });
});
