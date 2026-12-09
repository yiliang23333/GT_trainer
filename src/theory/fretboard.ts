export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
export type NoteName = typeof NOTE_NAMES[number];
export type StringNumber = 1 | 2 | 3 | 4 | 5 | 6;
export interface Position { string: StringNumber; fret: number }
export const STRINGS: readonly StringNumber[] = [1, 2, 3, 4, 5, 6];
const OPEN_MIDI: Record<StringNumber, number> = { 1: 64, 2: 59, 3: 55, 4: 50, 5: 45, 6: 40 };
const FLATS: Record<string, NoteName> = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C' };

export function normalizeNote(name: string): NoteName {
  const spelling = name.replace('♯', '#').replace('♭', 'b');
  const alias = FLATS[spelling];
  if (alias) return alias;
  const note = NOTE_NAMES.find(value => value === spelling);
  if (!note) throw new RangeError(`Unsupported note: ${name}`);
  return note;
}

export function midiAt(position: Position): number {
  if (!STRINGS.includes(position.string) || !Number.isInteger(position.fret) || position.fret < 0 || position.fret > 12) {
    throw new RangeError('Position must be on strings 1–6, frets 0–12');
  }
  return OPEN_MIDI[position.string] + position.fret;
}

export function noteAt(position: Position): NoteName {
  const note = NOTE_NAMES[midiAt(position) % 12];
  if (!note) throw new RangeError('Invalid pitch class');
  return note;
}

export function isCorrect(position: Position, target: string): boolean {
  return noteAt(position) === normalizeNote(target);
}

export function positionsFor(target: string): Position[] {
  const note = normalizeNote(target);
  return STRINGS.flatMap(string =>
    Array.from({ length: 13 }, (_, fret) => ({ string, fret })).filter(position => noteAt(position) === note)
  );
}
