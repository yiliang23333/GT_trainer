import { describe, expect, it } from 'vitest';
import { buildChord, chordChromas, findVoicings, intervalFrom, type ChordType } from './chords';
import { chroma, midiOn, mod12 } from './neck';

describe('chord building', () => {
  it('spells intervals from a root', () => {
    expect(intervalFrom('C', 'm3')).toEqual({ id: 'm3', semitones: 3, degree: 'b3', note: 'Eb' });
    expect(intervalFrom('A', 'TT')).toMatchObject({ semitones: 6, degree: '#4', note: 'D#' });
    expect(intervalFrom('E', 'P8')).toMatchObject({ semitones: 12, degree: '8', note: 'E' });
  });

  it.each<[string, ChordType, string, string]>([
    ['C', 'major', 'C E G', 'R 3 5'],
    ['A', 'minor', 'A C E', 'R b3 5'],
    ['B', 'dim', 'B D F', 'R b3 b5'],
    ['F', 'aug', 'F A C#', 'R 3 #5'],
    ['D', 'sus2', 'D E A', 'R 2 5'],
    ['G', 'dom7', 'G B D F', 'R 3 5 b7'],
    ['B', 'm7b5', 'B D F A', 'R b3 b5 b7'],
    ['C', 'dim7', 'C Eb Gb Bbb', 'R b3 b5 bb7'],
    ['A', 'dom9', 'A C# E G B', 'R 3 5 b7 9']
  ])('builds %s %s', (root, type, notes, degrees) => {
    const chord = buildChord(root, type);
    expect(chord.notes.join(' ')).toBe(notes);
    expect(chord.degrees.join(' ')).toBe(degrees);
  });

  it('finds familiar open and barre shapes', () => {
    expect(findVoicings('C', 'major').map(v => v.shape)).toContain('x32010');
    expect(findVoicings('A', 'minor').map(v => v.shape)).toEqual(expect.arrayContaining(['577555', 'x02210']));
    expect(findVoicings('E', 'minor')[0]?.shape).toBe('022000');
  });

  it('only produces voicings with chord tones, the root in the bass and every required tone', () => {
    for (const type of ['maj7', 'dom7', 'm7', 'm7b5', 'dim7', 'dom13'] as const) {
      const chord = buildChord('G', type);
      const pcs = new Set(chordChromas(chord));
      const voicings = findVoicings('G', type);
      expect(voicings.length).toBeGreaterThan(0);
      for (const voicing of voicings) {
        const midis = voicing.notes.map(midiOn);
        midis.forEach(midi => expect(pcs.has(mod12(midi))).toBe(true));
        expect(mod12(Math.min(...midis))).toBe(chroma('G'));
        const present = new Set(voicing.notes.map(note => note.degree));
        expect(present.has('R') && [...present].some(d => d.endsWith('7') || d === '13')).toBe(true);
        expect(voicing.notes.length).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
