import { describe, expect, it } from 'vitest';
import i18nEn from '../i18n/en.modules.json';
import i18nZh from '../i18n/zh.modules.json';
import { jamChords } from '../theory/jam';
import { easiestVoicing, targetTones } from '../theory/harmony';
import { ContentError } from './index';
import { harmonyDrills, jamChartHash, jamFromDrill, parseHarmonyDrills } from './harmony';
import { jamFromChart } from './jam';
import raw from './harmony.json';

const base = () => JSON.parse(JSON.stringify(raw)) as { drills: Record<string, unknown>[] };

describe('harmony drills content', () => {
  it('has an increasing ladder of change and chord-tone drills', () => {
    for (const level of [1, 2, 3] as const) expect(harmonyDrills.filter(drill => drill.level === level).length).toBeGreaterThanOrEqual(4);
    expect(harmonyDrills.filter(drill => drill.kind === 'tones').every(drill => drill.target !== null)).toBe(true);
  });

  it('gives every change drill a playable shape for each chord and every tones drill real targets', () => {
    for (const drill of harmonyDrills) {
      const chords = jamChords(drill.tonic, drill.mode, drill.bars, 'asWritten');
      if (drill.kind === 'change') for (const chord of chords) expect(easiestVoicing(chord), `${drill.id} ${chord.symbol}`).not.toBeNull();
      else for (const chord of chords) expect(targetTones(chord, drill.target!).length, `${drill.id} ${chord.symbol}`).toBeGreaterThan(0);
    }
  });

  it('has zh and en text for every drill', () => {
    const en = i18nEn.content.harmony as Record<string, Record<string, string>>;
    const zh = i18nZh.content.harmony as Record<string, Record<string, string>>;
    for (const drill of harmonyDrills) {
      for (const field of ['title', 'note', 'how']) {
        expect(en[drill.key]?.[field], `${drill.key}.${field}`).toBeTruthy();
        expect(zh[drill.key]?.[field], `${drill.key}.${field}`).toBeTruthy();
      }
    }
  });

  it('rejects broken drills', () => {
    const missingTarget = base(); delete missingTarget.drills[8]!.target;
    expect(() => parseHarmonyDrills(missingTarget)).toThrow(ContentError);
    const badChord = base(); badChord.drills[0]!.bars = ['I', 'Xyz'];
    expect(() => parseHarmonyDrills(badChord)).toThrow(ContentError);
    const dup = base(); dup.drills[1]!.id = dup.drills[0]!.id;
    expect(() => parseHarmonyDrills(dup)).toThrow(ContentError);
    const wide = base(); wide.drills[8]!.window = [0, 12];
    expect(() => parseHarmonyDrills(wide)).toThrow(ContentError);
  });
});

describe('chart backing for Jam', () => {
  it('builds a jam from a drill with the style groove and a pentatonic', () => {
    const drill = harmonyDrills.find(item => item.id === 'change-twelve-bar-a')!;
    const config = jamFromDrill(drill, 70);
    expect(config).toMatchObject({ tonic: 'A', mode: 'major', groove: 'shuffle', voicing: 'asWritten', bpm: 70, scale: { root: 'A', id: 'majorPentatonic' } });
    expect(config.bars).toHaveLength(12);
  });

  it('round-trips through the hash link', () => {
    const drill = harmonyDrills.find(item => item.id === 'change-am-dm-e')!;
    const query = new URLSearchParams(jamChartHash(drill, 64).split('?')[1]);
    const config = jamFromChart(query.get('tonic')!, query.get('mode')!, query.get('bars')!.split(','), query.get('style')!, Number(query.get('bpm')));
    expect(jamChords(config.tonic, config.mode, config.bars, config.voicing).map(chord => chord.symbol)).toEqual(['Am', 'Dm', 'E', 'Am']);
    expect(config).toMatchObject({ bpm: 64, scale: { id: 'minorPentatonic' } });
  });

  it('rejects unknown styles, keys and chords', () => {
    expect(() => jamFromChart('C', 'major', ['I', 'V'], 'polka', 80)).toThrow(ContentError);
    expect(() => jamFromChart('H', 'major', ['I', 'V'], 'pop', 80)).toThrow(ContentError);
    expect(() => jamFromChart('C', 'lydian', ['I', 'V'], 'pop', 80)).toThrow(ContentError);
    expect(() => jamFromChart('C', 'major', ['I', 'nope'], 'pop', 80)).toThrow(ContentError);
    expect(() => jamFromChart('C', 'major', ['I'], 'pop', Number.NaN)).toThrow(ContentError);
  });
});
