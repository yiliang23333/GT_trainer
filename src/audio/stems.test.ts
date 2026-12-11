import { describe, expect, it } from 'vitest';
import {
  barAt, barStart, chartAt, classifyStem, currentAndNext, drumHits, guitarAndBass, isAudioEntry,
  memoryVerdict, normalizeLoop, songSegments, songTimeAt, stemGains, tapTempo
} from './stems';

describe('stem import', () => {
  it('keeps audio entries and drops macOS resource forks, folders and text files', () => {
    const entries = ['/bass.mp3', '/lead guitar.mp3', '__MACOSX/._bass.mp3', '/__MACOSX/._drums.mp3', '._organ.mp3', 'readme.txt', 'stems/', 'Vox.MP3', 'a/b/Drums.wav', '.DS_Store'];
    expect(entries.filter(isAudioEntry)).toEqual(['/bass.mp3', '/lead guitar.mp3', 'Vox.MP3', 'a/b/Drums.wav']);
  });

  it('classifies ccMixter-style names, checking bass before guitar', () => {
    const roles = Object.fromEntries(['bass.mp3', 'drums.mp3', 'lead guitar.mp3', 'rhythm guitar.mp3', 'organ.mp3', 'rhodes.mp3',
      'Bass.mp3', 'Drums.mp3', 'GuitarLead.mp3', 'GuitarRhythm.mp3', 'Vox.mp3', 'VoxBg.mp3', 'Bass Guitar.wav', 'Gtr DI.wav', 'Shaker.wav'].map(name => [name, classifyStem(name)]));
    expect(roles).toEqual({
      'bass.mp3': 'bass', 'drums.mp3': 'drums', 'lead guitar.mp3': 'guitar', 'rhythm guitar.mp3': 'guitar', 'organ.mp3': 'keys', 'rhodes.mp3': 'keys',
      'Bass.mp3': 'bass', 'Drums.mp3': 'drums', 'GuitarLead.mp3': 'guitar', 'GuitarRhythm.mp3': 'guitar', 'Vox.mp3': 'vocals', 'VoxBg.mp3': 'vocals',
      'Bass Guitar.wav': 'bass', 'Gtr DI.wav': 'guitar', 'Shaker.wav': 'other'
    });
  });
});

describe('stem mixer', () => {
  const mix = (volume: number, muted = false, solo = false) => ({ volume, muted, solo });
  it('solo silences the others, mute always wins', () => {
    expect(stemGains([mix(0.5), mix(1), mix(0.8)])).toEqual([0.5, 1, 0.8]);
    expect(stemGains([mix(0.5, false, true), mix(1), mix(0.8, true, true)])).toEqual([0.5, 0, 0]);
  });
  it('finds guitar and bass for one-tap muting', () => {
    expect(guitarAndBass(['bass', 'drums', 'guitar', 'keys', 'guitar'])).toEqual([0, 2, 4]);
  });
});

describe('song timing and chart', () => {
  const timing = { bpm: 120, beatsPerBar: 4, offset: 0.5 };
  it('maps time to bar/beat after the offset', () => {
    expect(barAt(0.2, timing)).toEqual({ bar: -1, beat: 0 });
    expect(barAt(0.5, timing)).toEqual({ bar: 0, beat: 0 });
    expect(barAt(3.2, timing)).toEqual({ bar: 1, beat: 1 });
    expect(barStart(3, timing)).toBeCloseTo(6.5);
  });

  it('tap tempo uses the median and restarts after a long pause', () => {
    expect(tapTempo([0])).toBeNull();
    expect(tapTempo([0, 500, 1000, 1520, 2000])).toBe(120);
    expect(tapTempo([0, 300, 5000, 5750, 6500])).toBe(80);
  });

  it('shows the current and the next different chord, repeating or not', () => {
    const chart = ['vi', 'vi', 'IV', null];
    expect(chartAt(chart, 5, true)).toBe('vi');
    expect(chartAt(chart, 5, false)).toBeNull();
    expect(currentAndNext(chart, 0, true)).toEqual({ current: 'vi', next: 'IV', nextBar: 2 });
    expect(currentAndNext(chart, 2, true)).toEqual({ current: 'IV', next: null, nextBar: 3 });
  });

  it('generates drums only on chord bars, with the kick on each bar downbeat', () => {
    const hits = drumHits(['I', null, 'IV'], false, timing, 0, 20);
    const kicks = hits.filter(hit => hit.sound === 'kick').map(hit => hit.time);
    // Bars start at 0.5, 2.5, 4.5; bar 2 has no chord, and the chart does not repeat past bar 3.
    expect(kicks).toEqual([0.5, 1.5, 4.5, 5.5]);
    expect(hits.filter(hit => hit.sound === 'snare').map(hit => hit.time)).toEqual([1, 2, 5, 6]);
    expect(hits.every(hit => hit.time < 6.5)).toBe(true);
    expect(hits.filter(hit => hit.sound === 'kick')[0]?.velocity).toBe(1);
  });

  it('follows the meter in 3/4', () => {
    const hits = drumHits(['i'], true, { bpm: 60, beatsPerBar: 3, offset: 0 }, 0, 6);
    expect(hits.filter(hit => hit.sound === 'kick').map(hit => hit.time)).toEqual([0, 3]);
    expect(hits.filter(hit => hit.sound === 'snare').map(hit => hit.time)).toEqual([1, 2, 4, 5]);
  });
});

describe('A–B loop', () => {
  it('normalizes the range and wraps song time', () => {
    expect(normalizeLoop(9, 5, 100)).toEqual({ a: 5, b: 9 });
    expect(normalizeLoop(5, 5.2, 100)).toBeNull();
    const loop = { a: 10, b: 14 };
    expect(songTimeAt(1, 12, loop)).toBe(13);
    expect(songTimeAt(3, 12, loop)).toBe(11);
    expect(songTimeAt(3, 12, null)).toBe(15);
  });

  it('splits scheduling windows at the loop end so drums stay on the looped bars', () => {
    expect(songSegments(1, 3, 12, { a: 10, b: 14 })).toEqual([
      { songFrom: 13, songTo: 14, elapsedAt: 1 },
      { songFrom: 10, songTo: 11, elapsedAt: 2 }
    ]);
  });
});

describe('memory budget', () => {
  it('warns on phones before computers', () => {
    // 6 stems × 221 s at 22.05 kHz mono ≈ 117 MB.
    expect(memoryVerdict(117e6, true)).toBe('ok');
    expect(memoryVerdict(255e6, true)).toBe('tooLarge');
    expect(memoryVerdict(255e6, false)).toBe('ok');
  });
});
