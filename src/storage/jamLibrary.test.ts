import { describe, expect, it } from 'vitest';
import { jamPresets } from '../content/jam';
import { parseJamLibrary, serializeJamLibrary, type SavedJam } from './jamLibrary';

const preset = jamPresets[0]!;
const { id: _id, titleKey: _t, noteKey: _n, ...config } = preset;
const saved: SavedJam = { id: 'a', name: '  Mine  ', savedAt: 1, config: { ...config, bars: ['vi', 'IV', 'ii', 'V'] } };

describe('jam library', () => {
  it('round-trips saved jams and trims names', () => {
    const { items, skipped } = parseJamLibrary(serializeJamLibrary([saved]));
    expect(skipped).toBe(0);
    expect(items).toHaveLength(1);
    expect(items[0]?.name).toBe('Mine');
    expect(items[0]?.config.bars).toEqual(['vi', 'IV', 'ii', 'V']);
  });

  it('skips invalid entries without dropping valid ones', () => {
    const bad = { ...saved, id: 'b', config: { ...saved.config, bpm: 999 } };
    const unknownChord = { ...saved, id: 'c', config: { ...saved.config, bars: ['Xyz'] } };
    const { items, skipped } = parseJamLibrary(JSON.stringify({ version: 1, items: [saved, bad, unknownChord, saved] }));
    expect(items.map(item => item.id)).toEqual(['a']);
    expect(skipped).toBe(3);
  });

  it('treats corrupt or foreign data as unreadable', () => {
    expect(parseJamLibrary('{oops')).toEqual({ items: [], skipped: 1 });
    expect(parseJamLibrary(JSON.stringify({ version: 2, items: [] }))).toEqual({ items: [], skipped: 1 });
    expect(parseJamLibrary(null)).toEqual({ items: [], skipped: 0 });
  });
});
