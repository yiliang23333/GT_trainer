import data from './stemSources.json';

export type StemSourceKind = 'stems' | 'library' | 'paid' | 'tool';
export interface StemSource {
  id: string;
  kind: StemSourceKind;
  title: string;
  author: string;
  year?: number;
  url: string;
  license: { name: string; url: string } | null;
  style: string;
  bpm?: number;
  key?: string;
  /** File names inside the source's download, used to recognise an import. */
  files?: string[];
}

const KINDS: readonly StemSourceKind[] = ['stems', 'library', 'paid', 'tool'];
const HOSTS = ['ccmixter.org', 'archive.org', 'cambridge-mt.com', 'www.karaoke-version.com', 'github.com', 'creativecommons.org'];

function httpsOn(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && HOSTS.includes(parsed.hostname);
  } catch { return false; }
}

/** Validates the catalog: https links on known hosts, no empty fields, unique ids. */
export function parseStemSources(raw: unknown): StemSource[] {
  const list = (raw as { sources?: unknown }).sources;
  if (!Array.isArray(list)) throw new Error('stemSources: missing sources');
  const ids = new Set<string>();
  return list.map((item: StemSource) => {
    const fail = (why: string) => { throw new Error(`stemSources ${item?.id ?? '?'}: ${why}`); };
    if (!item.id || ids.has(item.id)) fail('missing or duplicate id');
    ids.add(item.id);
    if (!KINDS.includes(item.kind)) fail('bad kind');
    for (const field of ['title', 'author', 'style'] as const) if (!item[field]?.trim()) fail(`empty ${field}`);
    if (!httpsOn(item.url)) fail('url must be https on an allowed host');
    if (item.license && (!item.license.name.trim() || !httpsOn(item.license.url))) fail('bad licence');
    if (item.kind === 'stems' && !item.license) fail('stems need a licence');
    if (item.bpm !== undefined && !(item.bpm > 0)) fail('bad bpm');
    return item;
  });
}

export const STEM_SOURCES: readonly StemSource[] = parseStemSources(data);

const base = (name: string) => (name.split(/[\\/]/).pop() ?? name).toLowerCase();

/** The catalog entry whose download contains all of the imported audio file names, if any. */
export function matchStemSource(names: readonly string[], sources: readonly StemSource[] = STEM_SOURCES): StemSource | null {
  if (names.length === 0) return null;
  const imported = names.map(base);
  return sources.find(source => source.files && imported.every(name => source.files!.some(file => file.toLowerCase() === name))) ?? null;
}
