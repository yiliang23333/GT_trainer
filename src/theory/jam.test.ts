import { describe, expect, it } from 'vitest';
import { diatonicChords } from './keys';
import { applyVoicing, diatonicNumerals, fillBars, jamChords, switchMode, symbolsToNumerals, targetLabels, transposeRoot } from './jam';
import { getScale } from './scales';

describe('jam theory', () => {
  it('diatonic numerals resolve to the same chords as the key tables', () => {
    for (const [tonic, mode] of [['C', 'major'], ['A', 'minor'], ['E', 'minor'], ['Bb', 'major']] as const) {
      const table = diatonicChords(tonic, mode);
      expect(jamChords(tonic, mode, diatonicNumerals(mode, 'triad'), 'asWritten').map(chord => chord.symbol)).toEqual(table.map(chord => chord.triad));
      expect(jamChords(tonic, mode, diatonicNumerals(mode, 'seventh'), 'asWritten').map(chord => chord.symbol)).toEqual(table.map(chord => chord.seventh));
    }
  });

  it('voicing swaps diatonic chords but keeps borrowed/blues chords', () => {
    expect(applyVoicing('major', 'vi', 'seventh')).toBe('vi7');
    expect(applyVoicing('major', 'V7', 'triad')).toBe('V');
    expect(applyVoicing('major', 'I7', 'triad')).toBe('I7');
    expect(applyVoicing('minor', 'V', 'seventh')).toBe('V');
    expect(jamChords('C', 'major', ['vi', 'IV', 'I', 'V'], 'seventh').map(chord => chord.symbol)).toEqual(['Am7', 'Fmaj7', 'Cmaj7', 'G7']);
  });

  it('transposes by re-resolving numerals in a new key', () => {
    expect(jamChords('G', 'major', ['vi', 'IV', 'I', 'V'], 'triad').map(chord => chord.symbol)).toEqual(['Em', 'C', 'G', 'D']);
  });

  it('labels chord tones R/3/5/7', () => {
    const [chord] = jamChords('A', 'major', ['I7'], 'asWritten');
    expect(chord?.tones.map(tone => `${tone.note}:${tone.label}`)).toEqual(['A:R', 'C#:3', 'E:5', 'G:b7']);
  });

  it('round-trips phrase chord symbols through numerals', () => {
    expect(symbolsToNumerals('E', ['E5', 'F5'])).toEqual(['I5', 'bII5']);
    expect(jamChords('E', 'minor', symbolsToNumerals('E', ['E5', 'F5']), 'asWritten').map(chord => chord.symbol)).toEqual(['E5', 'F5']);
    expect(jamChords('A', 'minor', symbolsToNumerals('A', ['Am', 'G']), 'asWritten').map(chord => chord.symbol)).toEqual(['Am', 'G']);
  });

  it('fills a phrase length with its chords', () => {
    expect(fillBars(['A7'], 2)).toEqual(['A7', 'A7']);
    expect(fillBars(['Dm7', 'G7', 'Cmaj7'], 3)).toEqual(['Dm7', 'G7', 'Cmaj7']);
    expect(fillBars(['E', 'B'], 3)).toEqual(['E', 'B']);
  });

  it('marks the chord tones that the jam scale contains', () => {
    const [f] = jamChords('C', 'major', ['IV'], 'triad');
    if (!f) throw new Error('missing chord');
    const labels = targetLabels(getScale('A', 'minorPentatonic').notes, f);
    expect([...labels.values()].sort()).toEqual(['3', '5']);
  });

  it('transposes scale roots with the key and keeps degrees when switching mode', () => {
    expect(transposeRoot('A', 'C', 'G')).toBe('E');
    expect(transposeRoot('E', 'E', 'D')).toBe('D');
    expect(switchMode(['vi', 'IV', 'I', 'V'], 'major', 'minor')).toEqual(['bVI', 'iv', 'i', 'v']);
    expect(switchMode(['ii7', 'V7', 'I7'], 'major', 'minor')).toEqual(['iim7b5', 'v7', 'I7']);
  });
});