import { describe, expect, it } from 'vitest';
import { STRINGS } from './fretboard';
import { degreeLabel, midiOn } from './neck';
import { cagedShape, cagedWindow, getScale, SCALE_IDS, scaleIdFromTonalName, scaleOnFretboard, threeNpsShape } from './scales';

describe('scales', () => {
  it('spells common scales with degree labels', () => {
    expect(getScale('C', 'major').notes).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(getScale('A', 'naturalMinor').degrees).toEqual(['R', '2', 'b3', '4', '5', 'b6', 'b7']);
    expect(getScale('A', 'minorPentatonic').notes).toEqual(['A', 'C', 'D', 'E', 'G']);
    expect(getScale('A', 'blues').degrees).toEqual(['R', 'b3', '4', 'b5', '5', 'b7']);
    expect(getScale('C', 'lydian').degrees).toContain('#4');
    expect(getScale('A', 'harmonicMinor').notes).toContain('G#');
    expect(getScale('F', 'major').notes).toContain('Bb');
    expect(getScale('Db', 'major').notes).toEqual(['Db', 'Eb', 'F', 'Gb', 'Ab', 'Bb', 'C']);
    for (const id of SCALE_IDS) expect(getScale('E', id).notes.length).toBeGreaterThanOrEqual(5);
  });

  it('maps degree labels for altered and compound intervals', () => {
    expect(['1P', '3m', '3M', '5d', '5A', '7d', '7M', '9M', '11P', '13M'].map(degreeLabel))
      .toEqual(['R', 'b3', '3', 'b5', '#5', 'bb7', '7', '9', '11', '13']);
  });

  it('places only scale tones on the board with the right spelling', () => {
    const notes = scaleOnFretboard(getScale('G', 'major'), 0, 12);
    expect(notes.find(note => note.string === 1 && note.fret === 2)).toMatchObject({ note: 'F#', degree: '7' });
    expect(notes.filter(note => note.isRoot).every(note => note.note === 'G')).toBe(true);
    expect(notes.some(note => note.string === 1 && note.fret === 1)).toBe(false);
  });

  it('builds five-fret CAGED regions around the tonic shape', () => {
    expect(cagedWindow('C', 'E')).toEqual({ start: 7, end: 11 });
    expect(cagedWindow('C', 'C')).toEqual({ start: 0, end: 4 });
    expect(cagedWindow('C', 'A')).toEqual({ start: 2, end: 6 });
    expect(cagedWindow('A', 'G')).toEqual({ start: 1, end: 5 });
    const eShape = cagedShape(getScale('C', 'major'), 'E');
    expect(eShape).toContainEqual(expect.objectContaining({ string: 6, fret: 8, isRoot: true }));
    for (const string of STRINGS) expect(eShape.filter(note => note.string === string).length).toBeGreaterThanOrEqual(2);
    const box = cagedShape(getScale('A', 'minorPentatonic'), 'E');
    expect(box.map(note => `${note.string}:${note.fret}`)).toEqual(expect.arrayContaining(['6:5', '6:8', '1:5', '1:8']));
  });

  it('builds 3NPS patterns with three ascending scale tones per string', () => {
    const scale = getScale('A', 'naturalMinor');
    for (let start = 0; start < 7; start += 1) {
      const shape = threeNpsShape(scale, start);
      expect(shape).toHaveLength(18);
      for (const string of STRINGS) expect(shape.filter(note => note.string === string)).toHaveLength(3);
      const midis = shape.map(midiOn);
      midis.slice(1).forEach((midi, index) => expect(midi).toBeGreaterThan(midis[index] ?? Infinity));
      expect(new Set(shape.map(note => note.note)).size).toBe(7);
    }
    expect(threeNpsShape(scale, 0)[0]).toMatchObject({ string: 6, fret: 5, note: 'A', isRoot: true });
    expect(() => threeNpsShape(getScale('A', 'minorPentatonic'), 0)).toThrow(RangeError);
  });

  it('maps tonal chord-scale names and rejects unknown values', () => {
    expect(scaleIdFromTonalName('major')).toBe('ionian');
    expect(scaleIdFromTonalName('dorian')).toBe('dorian');
    expect(() => scaleIdFromTonalName('bebop')).toThrow(RangeError);
    expect(() => scaleOnFretboard(getScale('C', 'major'), 5, 2)).toThrow(RangeError);
  });
});
