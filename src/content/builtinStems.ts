import data from './builtinStems.json';
import { isStemRole, type StemRole } from '../audio/stems';
import { diatonicNumerals } from '../theory/jam';
import { ROOTS } from '../theory/neck';

export interface BuiltinStem { file: string; name: string; role: StemRole; muted: boolean; bytes: number; mergedFrom: string[] }
export interface BuiltinSong {
  id: string;
  title: string;
  author: string;
  featuring?: string;
  year: number;
  url: string;
  license: { name: string; url: string };
  style: string;
  tonic: string;
  mode: 'major' | 'minor';
  /** The source page gives no key: the tonic is our estimate from the bass. */
  keyEstimated?: boolean;
  /** The source page names only the tonic; `mode` is just the chord editor's starting setting, not a verified mode. */
  modeUnstated?: boolean;
  bpm: number;
  beatsPerBar: number;
  duration: number;
  stems: BuiltinStem[];
  /** Estimated from the stems themselves; the UI labels it as editable and possibly wrong. */
  estimate: { offset: number; chart: string[] | null; repeat: boolean };
}

/**
 * Only Creative Commons licences that allow copying and adapting may be bundled (BY, BY-SA, BY-NC, BY-NC-SA).
 * ND licences forbid the transcoding we do; anything else (custom terms, "free for education") stays link-only.
 */
const LICENCES: Record<string, RegExp> = {
  'CC BY': /^https:\/\/creativecommons\.org\/licenses\/by\/\d\.\d\/$/,
  'CC BY-SA': /^https:\/\/creativecommons\.org\/licenses\/by-sa\/\d\.\d\/$/,
  'CC BY-NC': /^https:\/\/creativecommons\.org\/licenses\/by-nc\/\d\.\d\/$/,
  'CC BY-NC-SA': /^https:\/\/creativecommons\.org\/licenses\/by-nc-sa\/\d\.\d\/$/
};

export function licenceFamily(name: string): string | null {
  const match = /^(CC BY(?:-NC)?(?:-SA)?) \d\.\d$/.exec(name);
  return match && match[1]! in LICENCES ? match[1]! : null;
}

export const isNonCommercial = (song: BuiltinSong) => /-NC/.test(song.license.name);

/** Validates the bundled catalog: reusable CC licence, full attribution, ccMixter page, safe file names. */
export function parseBuiltinSongs(raw: unknown): BuiltinSong[] {
  const list = (raw as { songs?: unknown }).songs;
  if (!Array.isArray(list) || list.length === 0) throw new Error('builtinStems: missing songs');
  const ids = new Set<string>();
  return list.map((song: BuiltinSong) => {
    const fail = (why: string) => { throw new Error(`builtinStems ${song?.id ?? '?'}: ${why}`); };
    if (!/^[a-z0-9-]+$/.test(song.id ?? '') || ids.has(song.id)) fail('bad or duplicate id');
    ids.add(song.id);
    for (const field of ['title', 'author', 'style'] as const) if (!song[field]?.trim()) fail(`empty ${field}`);
    if (!/^https:\/\/ccmixter\.org\/files\/[^/]+\/\d+$/.test(song.url)) fail('url must be the ccMixter page');
    const family = licenceFamily(song.license?.name ?? '');
    if (!family || !LICENCES[family]!.test(song.license.url) || !song.license.url.includes(song.license.name.split(' ')[2]!)) fail('licence must be a reusable CC licence with its URL');
    if (!(song.year > 1990)) fail('bad year');
    if (!(ROOTS as readonly string[]).includes(song.tonic) || !['major', 'minor'].includes(song.mode)) fail('bad key');
    if (!(song.bpm > 0) || !(song.beatsPerBar > 0) || !(song.duration > 0)) fail('bad timing');
    if (!Array.isArray(song.stems) || song.stems.length === 0) fail('no stems');
    const files = new Set<string>();
    for (const stem of song.stems) {
      if (!/^[a-z0-9-]+\.mp3$/.test(stem.file) || files.has(stem.file)) fail(`bad file ${stem.file}`);
      files.add(stem.file);
      if (!stem.name.trim() || !isStemRole(stem.role) || !(stem.bytes > 0) || stem.mergedFrom.length === 0) fail(`bad stem ${stem.file}`);
    }
    const { offset, chart } = song.estimate ?? {};
    if (!(typeof offset === 'number' && offset >= 0 && offset < song.duration)) fail('bad offset');
    const numerals = diatonicNumerals(song.mode, 'triad');
    if (chart !== null && (!Array.isArray(chart) || chart.length === 0 || chart.some(bar => !numerals.includes(bar)))) fail('bad chart');
    return song;
  });
}

export const BUILTIN_SONGS: readonly BuiltinSong[] = parseBuiltinSongs(data);

export const builtinBytes = (song: BuiltinSong) => song.stems.reduce((sum, stem) => sum + stem.bytes, 0);
export const findBuiltin = (id: string | undefined) => BUILTIN_SONGS.find(song => song.id === id);
